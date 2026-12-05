use conversion_core::{
    finalize_output, unique_output_path, CancellationToken, ConversionError, ConversionResult,
    JobOptions, JobState, MediaOptions, OutputArtifact, ProgressReporter, TempWorkspace,
};
use std::f32::consts::PI;
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::Path;

fn write_wav_pcm16(
    path: &Path,
    sample_rate: u32,
    channels: u16,
    interleaved: &[i16],
) -> ConversionResult<()> {
    let data_bytes = (interleaved.len() * 2) as u32;
    let byte_rate = sample_rate * channels as u32 * 2;
    let block_align = channels * 2;
    let riff_size = 36u32.saturating_add(data_bytes);

    let mut w = BufWriter::new(File::create(path)?);
    w.write_all(b"RIFF")?;
    w.write_all(&riff_size.to_le_bytes())?;
    w.write_all(b"WAVE")?;
    w.write_all(b"fmt ")?;
    w.write_all(&16u32.to_le_bytes())?; // PCM fmt chunk size
    w.write_all(&1u16.to_le_bytes())?; // PCM format = 1
    w.write_all(&channels.to_le_bytes())?;
    w.write_all(&sample_rate.to_le_bytes())?;
    w.write_all(&byte_rate.to_le_bytes())?;
    w.write_all(&block_align.to_le_bytes())?;
    w.write_all(&16u16.to_le_bytes())?; // 16-bit
    w.write_all(b"data")?;
    w.write_all(&data_bytes.to_le_bytes())?;
    for &sample in interleaved {
        w.write_all(&sample.to_le_bytes())?;
    }
    w.flush()?;
    Ok(())
}

fn to_i16(v: f32) -> i16 {
    (v.clamp(-1.0, 1.0) * 32_767.0).round() as i16
}

fn dtmf_pair(ch: char) -> Option<(f32, f32)> {
    match ch.to_ascii_uppercase() {
        '1' => Some((697.0, 1209.0)),
        '2' => Some((697.0, 1336.0)),
        '3' => Some((697.0, 1477.0)),
        'A' => Some((697.0, 1633.0)),
        '4' => Some((770.0, 1209.0)),
        '5' => Some((770.0, 1336.0)),
        '6' => Some((770.0, 1477.0)),
        'B' => Some((770.0, 1633.0)),
        '7' => Some((852.0, 1209.0)),
        '8' => Some((852.0, 1336.0)),
        '9' => Some((852.0, 1477.0)),
        'C' => Some((852.0, 1633.0)),
        '*' => Some((941.0, 1209.0)),
        '0' => Some((941.0, 1336.0)),
        '#' => Some((941.0, 1477.0)),
        'D' => Some((941.0, 1633.0)),
        _ => None,
    }
}

fn synthesize_samples(
    media: &MediaOptions,
    sample_rate: u32,
    cancel: &CancellationToken,
) -> ConversionResult<(u16, Vec<i16>, String)> {
    let mode = media.gen_mode.as_deref().unwrap_or("tone");
    let duration = media.duration_secs.unwrap_or(3.0).clamp(0.1, 300.0);
    let total_frames = ((duration * sample_rate as f32).round() as usize).max(1);
    let sr = sample_rate as f32;

    match mode {
        "tone" => {
            let freq = media.frequency_hz.unwrap_or(440.0).clamp(20.0, 20_000.0);
            let wave = media.waveform.as_deref().unwrap_or("sine");
            let mut out = Vec::with_capacity(total_frames);
            for i in 0..total_frames {
                if i % 8192 == 0 && cancel.is_cancelled() {
                    return Err(ConversionError::Cancelled);
                }
                let phase = (i as f32 * freq / sr).fract();
                let raw = match wave {
                    "square" => {
                        if phase < 0.5 {
                            1.0
                        } else {
                            -1.0
                        }
                    }
                    "sawtooth" => 2.0 * phase - 1.0,
                    "triangle" => 4.0 * (phase - 0.5).abs() - 1.0,
                    _ => (2.0 * PI * phase).sin(),
                };
                out.push(to_i16(raw * 0.7));
            }
            Ok((1, out, format!("tone_{wave}_{}hz", freq.round() as u32)))
        }
        "noise" => {
            let kind = media.noise_type.as_deref().unwrap_or("white");
            let mut out = Vec::with_capacity(total_frames);
            let mut state: u64 = 0x9E37_79B9_7F4A_7C15;
            let (mut b0, mut b1, mut b2, mut brown) = (0.0f32, 0.0f32, 0.0f32, 0.0f32);
            for i in 0..total_frames {
                if i % 8192 == 0 && cancel.is_cancelled() {
                    return Err(ConversionError::Cancelled);
                }
                state ^= state << 13;
                state ^= state >> 7;
                state ^= state << 17;
                let white = ((state as u32) as f32 / u32::MAX as f32) * 2.0 - 1.0;
                let sample = match kind {
                    "pink" => {
                        b0 = 0.99765 * b0 + white * 0.0990460;
                        b1 = 0.96300 * b1 + white * 0.2965164;
                        b2 = 0.57000 * b2 + white * 1.0526913;
                        (b0 + b1 + b2 + white * 0.1848) * 0.16
                    }
                    "brown" => {
                        brown = (brown + 0.02 * white) / 1.02;
                        (brown * 3.5).clamp(-1.0, 1.0)
                    }
                    _ => white * 0.5,
                };
                out.push(to_i16(sample));
            }
            Ok((1, out, format!("noise_{kind}")))
        }
        "sweep" => {
            let f0 = media.frequency_hz.unwrap_or(200.0).clamp(20.0, 20_000.0);
            let f1 = media
                .end_frequency_hz
                .unwrap_or(2000.0)
                .clamp(20.0, 20_000.0);
            let mut out = Vec::with_capacity(total_frames);
            let mut phase = 0.0f32;
            for i in 0..total_frames {
                if i % 8192 == 0 && cancel.is_cancelled() {
                    return Err(ConversionError::Cancelled);
                }
                let t = i as f32 / total_frames.max(1) as f32;
                let freq = f0 + (f1 - f0) * t;
                phase += 2.0 * PI * freq / sr;
                out.push(to_i16(phase.sin() * 0.7));
            }
            Ok((1, out, format!("sweep_{}to{}hz", f0 as u32, f1 as u32)))
        }
        "binaural" => {
            let base = media.frequency_hz.unwrap_or(220.0).clamp(40.0, 1000.0);
            let beat = media.beat_hz.unwrap_or(10.0).clamp(0.5, 40.0);
            let mut out = Vec::with_capacity(total_frames * 2);
            for i in 0..total_frames {
                if i % 8192 == 0 && cancel.is_cancelled() {
                    return Err(ConversionError::Cancelled);
                }
                let t = i as f32 / sr;
                let left = (2.0 * PI * base * t).sin() * 0.65;
                let right = (2.0 * PI * (base + beat) * t).sin() * 0.65;
                out.push(to_i16(left));
                out.push(to_i16(right));
            }
            Ok((
                2,
                out,
                format!("binaural_{}hz_{}hz", base as u32, beat as u32),
            ))
        }
        "dtmf" => {
            let raw = media.dtmf_digits.as_deref().unwrap_or("1234").trim();
            if raw.is_empty() || raw.len() > 64 {
                return Err(ConversionError::InvalidOptions(
                    "Enter 1 to 64 DTMF keypad characters (0-9, *, #, A-D).".to_string(),
                ));
            }
            let tone_samples = (sr * 0.16) as usize;
            let gap_samples = (sr * 0.08) as usize;
            let mut out = Vec::new();
            for ch in raw.chars() {
                if cancel.is_cancelled() {
                    return Err(ConversionError::Cancelled);
                }
                if ch.is_whitespace() || ch == '-' {
                    out.extend(std::iter::repeat_n(0i16, gap_samples * 2));
                    continue;
                }
                let Some((f1, f2)) = dtmf_pair(ch) else {
                    return Err(ConversionError::InvalidOptions(format!(
                        "Invalid DTMF character '{ch}'. Allowed: 0-9, *, #, A-D."
                    )));
                };
                for i in 0..tone_samples {
                    let t = i as f32 / sr;
                    let s = ((2.0 * PI * f1 * t).sin() + (2.0 * PI * f2 * t).sin()) * 0.38;
                    out.push(to_i16(s));
                }
                out.extend(std::iter::repeat_n(0i16, gap_samples));
            }
            Ok((1, out, "dtmf_tones".to_string()))
        }
        "metronome" => {
            let bpm = media.bpm.unwrap_or(120).clamp(30, 260);
            let beats_per_bar = media.beats_per_bar.unwrap_or(4).clamp(2, 12) as usize;
            let beat_interval = ((60.0 / bpm as f32) * sr).round() as usize;
            let click_len = (sr * 0.025) as usize;
            let mut out = vec![0i16; total_frames];
            let mut beat_idx = 0usize;
            let mut pos = 0usize;
            while pos < total_frames {
                if cancel.is_cancelled() {
                    return Err(ConversionError::Cancelled);
                }
                let accent = beat_idx.is_multiple_of(beats_per_bar);
                let click_hz = if accent { 1200.0f32 } else { 800.0f32 };
                let amp = if accent { 0.85 } else { 0.55 };
                for j in 0..click_len.min(total_frames - pos) {
                    let env = 1.0 - (j as f32 / click_len as f32);
                    let t = j as f32 / sr;
                    out[pos + j] = to_i16((2.0 * PI * click_hz * t).sin() * env * amp);
                }
                pos += beat_interval.max(1);
                beat_idx += 1;
            }
            Ok((1, out, format!("metronome_{bpm}bpm")))
        }
        other => Err(ConversionError::InvalidOptions(format!(
            "Unsupported audio generator mode '{other}'."
        ))),
    }
}

/// Pure-Rust WAV audio generator (Tone, Noise, Frequency Sweep, Binaural Beats, DTMF, Metronome).
pub fn generate_audio_wav(
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    let media = options.media.clone().unwrap_or_default();
    let sample_rate = media.sample_rate.unwrap_or(44_100).clamp(8_000, 96_000);

    report(
        JobState::Processing,
        25,
        "Synthesizing PCM audio waveform...".to_string(),
    );
    let (channels, samples, default_stem) = synthesize_samples(&media, sample_rate, cancel)?;

    let workspace = TempWorkspace::new()?;
    let temp_out = workspace.file_path("generated.wav");
    report(
        JobState::Finalizing,
        85,
        "Writing 16-bit WAV file...".to_string(),
    );
    write_wav_pcm16(&temp_out, sample_rate, channels, &samples)?;

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .unwrap_or_else(|| std::env::temp_dir().join("forma-exports"));
    let stem = options
        .output_name
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(&default_stem);
    let dest_path = unique_output_path(&dest_dir, stem, "wav");
    let size_bytes = finalize_output(&temp_out, &dest_path)?;

    let artifact = OutputArtifact {
        name: dest_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
        path: dest_path.to_string_lossy().to_string(),
        size_bytes,
    };
    Ok((vec![artifact], Vec::new()))
}
