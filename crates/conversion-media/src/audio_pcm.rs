use conversion_core::{CancellationToken, ConversionError, ConversionResult};
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::Path;
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::{DecoderOptions, CODEC_TYPE_NULL};
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

/// Safety cap for in-memory PCM editing (20 minutes at 48 kHz stereo ~= 230 MB f32).
const MAX_EDIT_FRAMES: usize = 48_000 * 60 * 20;

pub(crate) struct DecodedAudio {
    pub sample_rate: u32,
    pub channels: u16,
    /// Interleaved normalized `[-1.0..=1.0]` samples.
    pub samples: Vec<f32>,
}

pub(crate) fn decode_audio_pcm(
    path: &Path,
    cancel: &CancellationToken,
) -> ConversionResult<DecodedAudio> {
    if !path.is_file() {
        return Err(ConversionError::FileNotFound(path.display().to_string()));
    }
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
            reason: format!("Unsupported or invalid audio file: {e}"),
        })?;

    let mut format = probed.format;
    let track = format
        .tracks()
        .iter()
        .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
        .ok_or_else(|| ConversionError::MalformedFile {
            file_name: file_name.clone(),
            reason: "No supported audio stream found.".to_string(),
        })?;

    let track_id = track.id;
    let params = track.codec_params.clone();
    let sample_rate = params.sample_rate.unwrap_or(44_100);
    let channels = params
        .channels
        .map(|c| c.count() as u16)
        .unwrap_or(1)
        .max(1);

    let mut decoder = symphonia::default::get_codecs()
        .make(&params, &DecoderOptions::default())
        .map_err(|e| ConversionError::EngineError(format!("Unsupported audio codec: {e}")))?;

    let mut samples: Vec<f32> = Vec::new();
    let mut sample_buf: Option<SampleBuffer<f32>> = None;

    loop {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymphoniaError::IoError(err))
                if err.kind() == std::io::ErrorKind::UnexpectedEof =>
            {
                break;
            }
            Err(_) => break,
        };
        if packet.track_id() != track_id {
            continue;
        }
        let decoded = match decoder.decode(&packet) {
            Ok(d) => d,
            Err(_) => continue,
        };
        if sample_buf.is_none() {
            let spec = *decoded.spec();
            sample_buf = Some(SampleBuffer::<f32>::new(decoded.capacity() as u64, spec));
        }
        if let Some(buf) = sample_buf.as_mut() {
            buf.copy_interleaved_ref(decoded);
            samples.extend_from_slice(buf.samples());
            if samples.len() / channels as usize > MAX_EDIT_FRAMES {
                return Err(ConversionError::LimitExceeded(
                    "Audio exceeds the 20-minute in-memory editing safety limit.".to_string(),
                ));
            }
        }
    }

    if samples.is_empty() {
        return Err(ConversionError::MalformedFile {
            file_name,
            reason: "Audio stream contained 0 decodable samples.".to_string(),
        });
    }

    Ok(DecodedAudio {
        sample_rate,
        channels,
        samples,
    })
}

/// Linear-interpolation resampler for interleaved PCM buffers.
pub(crate) fn resample_linear(
    samples: &[f32],
    channels: u16,
    src_rate: u32,
    dst_rate: u32,
) -> Vec<f32> {
    if src_rate == dst_rate || samples.is_empty() {
        return samples.to_vec();
    }
    let ch = channels.max(1) as usize;
    let src_frames = samples.len() / ch;
    let ratio = src_rate as f64 / dst_rate as f64;
    let dst_frames = ((src_frames as f64 / ratio).round() as usize).max(1);
    let mut out = Vec::with_capacity(dst_frames * ch);

    for i in 0..dst_frames {
        let pos = i as f64 * ratio;
        let idx0 = (pos.floor() as usize).min(src_frames.saturating_sub(1));
        let idx1 = (idx0 + 1).min(src_frames.saturating_sub(1));
        let frac = (pos - idx0 as f64) as f32;
        for c in 0..ch {
            let s0 = samples[idx0 * ch + c];
            let s1 = samples[idx1 * ch + c];
            out.push(s0 + (s1 - s0) * frac);
        }
    }
    out
}

pub(crate) fn convert_channels(samples: &[f32], channels: u16, mode: &str) -> (u16, Vec<f32>) {
    let ch = channels.max(1) as usize;
    let frames = samples.len() / ch;
    match mode {
        "mono" => {
            if ch == 1 {
                return (1, samples.to_vec());
            }
            let mut out = Vec::with_capacity(frames);
            for f in 0..frames {
                let mut sum = 0.0f32;
                for c in 0..ch {
                    sum += samples[f * ch + c];
                }
                out.push(sum / ch as f32);
            }
            (1, out)
        }
        "stereo" => {
            if ch == 2 {
                return (2, samples.to_vec());
            }
            let mut out = Vec::with_capacity(frames * 2);
            for f in 0..frames {
                let s = samples[f * ch];
                out.push(s);
                out.push(if ch > 1 { samples[f * ch + 1] } else { s });
            }
            (2, out)
        }
        "swap" if ch >= 2 => {
            let mut out = Vec::with_capacity(frames * 2);
            for f in 0..frames {
                out.push(samples[f * ch + 1]);
                out.push(samples[f * ch]);
            }
            (2, out)
        }
        "left" => {
            let mut out = Vec::with_capacity(frames);
            for f in 0..frames {
                out.push(samples[f * ch]);
            }
            (1, out)
        }
        "right" if ch >= 2 => {
            let mut out = Vec::with_capacity(frames);
            for f in 0..frames {
                out.push(samples[f * ch + 1]);
            }
            (1, out)
        }
        _ => (channels, samples.to_vec()),
    }
}

pub(crate) fn write_wav_f32_as_pcm16(
    path: &Path,
    sample_rate: u32,
    channels: u16,
    samples: &[f32],
) -> ConversionResult<()> {
    let data_bytes = (samples.len() * 2) as u32;
    let byte_rate = sample_rate * channels as u32 * 2;
    let block_align = channels * 2;
    let riff_size = 36u32.saturating_add(data_bytes);

    let mut w = BufWriter::new(File::create(path)?);
    w.write_all(b"RIFF")?;
    w.write_all(&riff_size.to_le_bytes())?;
    w.write_all(b"WAVE")?;
    w.write_all(b"fmt ")?;
    w.write_all(&16u32.to_le_bytes())?;
    w.write_all(&1u16.to_le_bytes())?;
    w.write_all(&channels.to_le_bytes())?;
    w.write_all(&sample_rate.to_le_bytes())?;
    w.write_all(&byte_rate.to_le_bytes())?;
    w.write_all(&block_align.to_le_bytes())?;
    w.write_all(&16u16.to_le_bytes())?;
    w.write_all(b"data")?;
    w.write_all(&data_bytes.to_le_bytes())?;
    for &s in samples {
        let q = (s.clamp(-1.0, 1.0) * 32_767.0).round() as i16;
        w.write_all(&q.to_le_bytes())?;
    }
    w.flush()?;
    Ok(())
}
