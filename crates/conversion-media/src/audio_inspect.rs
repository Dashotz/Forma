use conversion_core::{ConversionError, ConversionResult};
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::path::Path;
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::{DecoderOptions, CODEC_TYPE_NULL};
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

/// Bounded streaming cap so huge audio files never exhaust memory during waveform preview.
const MAX_WAVEFORM_FRAMES: u64 = 44_100 * 60 * 15; // 15 minutes at 44.1 kHz

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioSummary {
    pub file_name: String,
    pub size_bytes: u64,
    pub codec: String,
    pub sample_rate: u32,
    pub channels: u16,
    pub bits_per_sample: Option<u32>,
    pub duration_secs: f64,
    pub waveform_peaks: Vec<f32>,
    pub warnings: Vec<String>,
}

/// Probes an audio file using pure-Rust `symphonia` and streams samples into `peak_buckets`
/// normalized `[0.0..=1.0]` amplitude buckets without loading the full decoded PCM into memory.
pub fn inspect_audio_file(path: &Path, peak_buckets: usize) -> ConversionResult<AudioSummary> {
    if !path.is_file() {
        return Err(ConversionError::FileNotFound(path.display().to_string()));
    }
    let meta = std::fs::metadata(path)?;
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.display().to_string());

    let file = File::open(path)?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());

    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }

    let probed = symphonia::default::get_probe()
        .format(
            &hint,
            mss,
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .map_err(|e| ConversionError::MalformedFile {
            file_name: file_name.clone(),
            reason: format!("Unsupported or invalid audio container: {e}"),
        })?;

    let mut format = probed.format;
    let track = format
        .tracks()
        .iter()
        .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
        .ok_or_else(|| ConversionError::MalformedFile {
            file_name: file_name.clone(),
            reason: "No supported audio stream found in file.".to_string(),
        })?;

    let track_id = track.id;
    let params = track.codec_params.clone();
    let sample_rate = params.sample_rate.unwrap_or(44_100);
    let channels = params.channels.map(|c| c.count() as u16).unwrap_or(1);
    let bits_per_sample = params.bits_per_sample;
    let codec = format!("{:?}", params.codec);

    let est_frames = params.n_frames.unwrap_or(0);
    let buckets = peak_buckets.clamp(24, 240);
    let mut peaks = vec![0.0f32; buckets];
    let mut warnings = Vec::new();

    let mut decoder = symphonia::default::get_codecs()
        .make(&params, &DecoderOptions::default())
        .map_err(|e| ConversionError::EngineError(format!("Audio codec unsupported: {e}")))?;

    let mut total_frames_decoded: u64 = 0;
    let mut sample_buf: Option<SampleBuffer<f32>> = None;
    let mut chunk_peaks: Vec<f32> = Vec::new();

    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymphoniaError::IoError(err))
                if err.kind() == std::io::ErrorKind::UnexpectedEof =>
            {
                break;
            }
            Err(SymphoniaError::ResetRequired) => break,
            Err(_) => break,
        };
        if packet.track_id() != track_id {
            continue;
        }
        let decoded = match decoder.decode(&packet) {
            Ok(d) => d,
            Err(_) => continue,
        };
        let frames_in_pkt = decoded.frames() as u64;
        if sample_buf.is_none() {
            let spec = *decoded.spec();
            sample_buf = Some(SampleBuffer::<f32>::new(decoded.capacity() as u64, spec));
        }
        if let Some(buf) = sample_buf.as_mut() {
            buf.copy_interleaved_ref(decoded);
            let samples = buf.samples();
            let ch = channels.max(1) as usize;
            let mut pkt_peak = 0.0f32;
            for frame_slice in samples.chunks(ch) {
                let mut sum = 0.0f32;
                for &s in frame_slice {
                    sum += s.abs();
                }
                let avg = sum / ch as f32;
                if avg > pkt_peak {
                    pkt_peak = avg;
                }
            }
            if est_frames > 0 {
                let bucket_idx = ((total_frames_decoded * buckets as u64) / est_frames.max(1))
                    .min((buckets - 1) as u64) as usize;
                if pkt_peak > peaks[bucket_idx] {
                    peaks[bucket_idx] = pkt_peak.min(1.0);
                }
            } else {
                chunk_peaks.push(pkt_peak.min(1.0));
            }
        }

        total_frames_decoded += frames_in_pkt;
        if total_frames_decoded >= MAX_WAVEFORM_FRAMES {
            warnings.push("Waveform preview truncated at 15 minutes to bound memory.".to_string());
            break;
        }
    }

    if est_frames == 0 && !chunk_peaks.is_empty() {
        for (i, &p) in chunk_peaks.iter().enumerate() {
            let b = ((i * buckets) / chunk_peaks.len()).min(buckets - 1);
            if p > peaks[b] {
                peaks[b] = p;
            }
        }
    }

    let final_frames = est_frames.max(total_frames_decoded);
    let duration_secs = if sample_rate > 0 {
        final_frames as f64 / sample_rate as f64
    } else {
        0.0
    };

    Ok(AudioSummary {
        file_name,
        size_bytes: meta.len(),
        codec,
        sample_rate,
        channels,
        bits_per_sample,
        duration_secs,
        waveform_peaks: peaks,
        warnings,
    })
}
