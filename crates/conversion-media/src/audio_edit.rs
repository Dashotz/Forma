use crate::audio_pcm::{
    convert_channels, decode_audio_pcm, resample_linear, write_wav_f32_as_pcm16,
};
use crate::ffmpeg::{find_ffmpeg, run_ffmpeg_with_timeout};
use conversion_core::{
    finalize_output, unique_output_path, CancellationToken, ConversionError, ConversionResult,
    JobOptions, JobState, MediaOptions, OutputArtifact, ProgressReporter, TempWorkspace,
};
use std::path::{Path, PathBuf};

/// Finalizes a rendered temp WAV into WAV (pure Rust) or MP3/FLAC/OGG/M4A (via local FFmpeg).
fn transcode_wav_if_needed(
    temp_wav: &Path,
    workspace: &TempWorkspace,
    target_fmt: &str,
    cancel: &CancellationToken,
) -> ConversionResult<(PathBuf, &'static str)> {
    let ext = match target_fmt {
        "mp3" => "mp3",
        "flac" => "flac",
        "ogg" => "ogg",
        "m4a" => "m4a",
        _ => return Ok((temp_wav.to_path_buf(), "wav")),
    };
    let ffmpeg = find_ffmpeg().ok_or_else(|| {
        #[cfg(target_os = "android")]
        let msg = format!(
            "Saving as {} is only available on Desktop. Select WAV for 100% offline export on Android.",
            ext.to_uppercase()
        );
        #[cfg(not(target_os = "android"))]
        let msg = format!(
            "Saving as {} requires local FFmpeg (or Forma Full Edition). Select WAV for zero-dependency offline export.",
            ext.to_uppercase()
        );
        ConversionError::EngineError(msg)
    })?;
    let out = workspace.file_path(&format!("out.{ext}"));
    let mut args = vec![
        "-y".to_string(),
        "-i".to_string(),
        temp_wav.to_string_lossy().to_string(),
    ];
    match ext {
        "mp3" => args.extend([
            "-c:a".into(),
            "libmp3lame".into(),
            "-q:a".into(),
            "2".into(),
        ]),
        "flac" => args.extend(["-c:a".into(), "flac".into()]),
        "ogg" => args.extend(["-c:a".into(), "libvorbis".into(), "-q:a".into(), "5".into()]),
        "m4a" => args.extend(["-c:a".into(), "aac".into(), "-b:a".into(), "192k".into()]),
        _ => {}
    }
    args.push(out.to_string_lossy().to_string());
    run_ffmpeg_with_timeout(&ffmpeg, &args, workspace.path(), 180, cancel)?;
    Ok((out, ext))
}

fn remove_silent_sections(
    samples: &[f32],
    channels: u16,
    sample_rate: u32,
    threshold_db: f32,
    min_silence_secs: f32,
) -> Vec<f32> {
    let ch = channels.max(1) as usize;
    let frames = samples.len() / ch;
    let thresh_lin = 10.0f32.powf(threshold_db.clamp(-60.0, -5.0) / 20.0);
    let min_frames =
        ((min_silence_secs.clamp(0.1, 5.0) * sample_rate as f32).round() as usize).max(1);
    let pad_frames = (sample_rate as usize) / 20; // 50 ms retained padding

    let mut is_silent = vec![false; frames];
    for (f, flag) in is_silent.iter_mut().enumerate() {
        let mut peak = 0.0f32;
        for c in 0..ch {
            peak = peak.max(samples[f * ch + c].abs());
        }
        *flag = peak < thresh_lin;
    }

    let mut keep = vec![true; frames];
    let mut i = 0;
    while i < frames {
        if !is_silent[i] {
            i += 1;
            continue;
        }
        let start = i;
        while i < frames && is_silent[i] {
            i += 1;
        }
        let run_len = i - start;
        if run_len >= min_frames {
            let cut_start = (start + pad_frames).min(i);
            let cut_end = i.saturating_sub(pad_frames).max(cut_start);
            for k in keep.iter_mut().take(cut_end).skip(cut_start) {
                *k = false;
            }
        }
    }

    let mut out = Vec::with_capacity(samples.len());
    for (f, &k) in keep.iter().enumerate() {
        if k {
            out.extend_from_slice(&samples[f * ch..(f + 1) * ch]);
        }
    }
    if out.is_empty() {
        samples.to_vec()
    } else {
        out
    }
}

fn apply_audio_pipeline(
    mut samples: Vec<f32>,
    mut channels: u16,
    sample_rate: u32,
    media: &MediaOptions,
) -> ConversionResult<(u16, Vec<f32>)> {
    // 1. Trim start / end
    let c0 = channels.max(1) as usize;
    let total_frames = samples.len() / c0;
    let start_f = ((media.trim_start_secs.unwrap_or(0.0).max(0.0) * sample_rate as f32).round()
        as usize)
        .min(total_frames);
    let end_f = match media.trim_end_secs {
        Some(end_s) if end_s > 0.0 => {
            ((end_s * sample_rate as f32).round() as usize).min(total_frames)
        }
        _ => total_frames,
    };
    if end_f <= start_f {
        return Err(ConversionError::InvalidOptions(
            "Trim end time must be greater than trim start time.".to_string(),
        ));
    }
    if start_f > 0 || end_f < total_frames {
        samples = samples[start_f * c0..end_f * c0].to_vec();
    }

    // 2. Remove silence
    if media.remove_silence.unwrap_or(false) {
        let thresh = media.silence_threshold_db.unwrap_or(-38.0);
        let min_dur = media.silence_min_secs.unwrap_or(0.5);
        samples = remove_silent_sections(&samples, channels, sample_rate, thresh, min_dur);
        if samples.is_empty() {
            return Err(ConversionError::InvalidOptions(
                "All audio fell below the silence threshold. Lower the threshold (dB) and try again."
                    .to_string(),
            ));
        }
    }

    // 3. Reverse playback order (frame-by-frame so stereo L/R stays intact)
    if media.reverse_audio.unwrap_or(false) {
        let c = channels.max(1) as usize;
        let frames = samples.len() / c;
        let mut rev = Vec::with_capacity(samples.len());
        for f in (0..frames).rev() {
            rev.extend_from_slice(&samples[f * c..(f + 1) * c]);
        }
        samples = rev;
    }

    // 4. Speed change (changes duration & pitch proportionally via resampling)
    let speed = media.speed_factor.unwrap_or(1.0).clamp(0.5, 2.0);
    if (speed - 1.0).abs() > 0.01 {
        let scaled_dst = ((sample_rate as f64) / speed as f64).round().max(8000.0) as u32;
        samples = resample_linear(&samples, channels, sample_rate, scaled_dst);
    }

    // 5. Channel routing (Stereo <-> Mono / Swap / Extract L or R)
    if let Some(mode) = media.channel_mode.as_deref() {
        if mode != "keep" {
            let (next_ch, routed) = convert_channels(&samples, channels, mode);
            channels = next_ch;
            samples = routed;
        }
    }

    // 6. Volume gain (dB)
    let gain_db = media.volume_db.unwrap_or(0.0).clamp(-24.0, 24.0);
    if gain_db.abs() > 0.05 {
        let mult = 10.0f32.powf(gain_db / 20.0);
        for s in &mut samples {
            *s = (*s * mult).clamp(-1.0, 1.0);
        }
    }

    // 7. Normalize peak to -1.0 dBFS (~0.891) with clipping safeguard
    if media.normalize_peak.unwrap_or(false) {
        let peak = samples.iter().fold(0.0f32, |acc, &s| acc.max(s.abs()));
        if peak > 1e-5 {
            let target = 0.891f32;
            let mult = target / peak;
            for s in &mut samples {
                *s = (*s * mult).clamp(-1.0, 1.0);
            }
        }
    }

    // 8. Fade In / Fade Out
    let c = channels.max(1) as usize;
    let frames = samples.len() / c;
    let fade_in_f = ((media.fade_in_secs.unwrap_or(0.0).max(0.0) * sample_rate as f32).round()
        as usize)
        .min(frames);
    let fade_out_f = ((media.fade_out_secs.unwrap_or(0.0).max(0.0) * sample_rate as f32).round()
        as usize)
        .min(frames);
    for f in 0..fade_in_f {
        let env = f as f32 / fade_in_f.max(1) as f32;
        for ch_i in 0..c {
            samples[f * c + ch_i] *= env;
        }
    }
    for f in 0..fade_out_f {
        let frame_idx = frames - fade_out_f + f;
        let env = 1.0 - (f as f32 / fade_out_f.max(1) as f32);
        for ch_i in 0..c {
            samples[frame_idx * c + ch_i] *= env;
        }
    }

    Ok((channels, samples))
}

/// Edit audio files locally (Trim, Volume, Normalize, Fade In/Out, Speed, Reverse, Remove Silence, Stereo/Mono).
pub fn edit_audio(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 audio file to edit.".to_string(),
        ));
    }

    let media = options.media.clone().unwrap_or_default();
    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let total = input_paths.len();

    for (idx, src_path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        report(
            JobState::Inspecting,
            10 + ((idx * 25) / total) as u8,
            format!(
                "Decoding {}...",
                src_path.file_name().unwrap_or_default().to_string_lossy()
            ),
        );
        let decoded = decode_audio_pcm(src_path, cancel)?;

        report(
            JobState::Processing,
            40 + ((idx * 40) / total) as u8,
            "Applying audio DSP edits...".to_string(),
        );
        let (out_ch, out_samples) = apply_audio_pipeline(
            decoded.samples,
            decoded.channels,
            decoded.sample_rate,
            &media,
        )?;

        let temp_wav = workspace.file_path(&format!("edited-{idx}.wav"));
        let out_fmt = media.audio_output_format.as_deref().unwrap_or("wav");
        report(
            JobState::Finalizing,
            88,
            format!("Encoding {}...", out_fmt.to_uppercase()),
        );
        write_wav_f32_as_pcm16(&temp_wav, decoded.sample_rate, out_ch, &out_samples)?;
        let (final_tmp, ext) = transcode_wav_if_needed(&temp_wav, &workspace, out_fmt, cancel)?;

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| src_path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "audio".to_string());
        let dest_path = unique_output_path(&dest_dir, &format!("{stem}_edited"), ext);
        let size_bytes = finalize_output(&final_tmp, &dest_path)?;

        outputs.push(OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes,
        });
    }

    Ok((outputs, Vec::new()))
}

/// Convert supported audio files (MP3, FLAC, OGG, M4A, AIFF, WAV) into 16-bit PCM WAV locally.
pub fn audio_to_wav(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 audio file to convert to WAV.".to_string(),
        ));
    }

    let target_sr = options
        .media
        .as_ref()
        .and_then(|m| m.sample_rate)
        .filter(|&sr| (8_000..=96_000).contains(&sr));
    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let total = input_paths.len();

    for (idx, src_path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        report(
            JobState::Processing,
            15 + ((idx * 70) / total) as u8,
            format!(
                "Converting {} to WAV...",
                src_path.file_name().unwrap_or_default().to_string_lossy()
            ),
        );
        let decoded = decode_audio_pcm(src_path, cancel)?;
        let out_sr = target_sr.unwrap_or(decoded.sample_rate);
        let out_samples = if out_sr != decoded.sample_rate {
            resample_linear(
                &decoded.samples,
                decoded.channels,
                decoded.sample_rate,
                out_sr,
            )
        } else {
            decoded.samples
        };

        let temp_out = workspace.file_path(&format!("conv-{idx}.wav"));
        write_wav_f32_as_pcm16(&temp_out, out_sr, decoded.channels, &out_samples)?;

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| src_path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "audio".to_string());
        let dest_path = unique_output_path(&dest_dir, &stem, "wav");
        let size_bytes = finalize_output(&temp_out, &dest_path)?;

        outputs.push(OutputArtifact {
            name: dest_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: dest_path.to_string_lossy().to_string(),
            size_bytes,
        });
    }

    Ok((outputs, Vec::new()))
}

/// Join 2 or more audio files in order with optional silence gap or linear crossfade into a single WAV.
pub fn join_audio(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.len() < 2 {
        return Err(ConversionError::InvalidOptions(
            "Select at least 2 audio files to join.".to_string(),
        ));
    }

    let media = options.media.clone().unwrap_or_default();
    let gap_secs = media.join_gap_secs.unwrap_or(0.0).clamp(0.0, 5.0);
    let xfade_secs = media.join_crossfade_secs.unwrap_or(0.0).clamp(0.0, 3.0);

    report(
        JobState::Inspecting,
        10,
        format!("Decoding {} audio track(s)...", input_paths.len()),
    );
    let first = decode_audio_pcm(&input_paths[0], cancel)?;
    let target_sr = first.sample_rate;
    let target_ch = first.channels;
    let ch_mode = if target_ch == 1 { "mono" } else { "stereo" };

    let mut combined = first.samples;
    let gap_frames = (gap_secs * target_sr as f32).round() as usize;
    let xfade_frames = (xfade_secs * target_sr as f32).round() as usize;
    let ch = target_ch as usize;

    for (idx, path) in input_paths.iter().enumerate().skip(1) {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let pct = 20 + ((idx * 65) / input_paths.len()) as u8;
        report(
            JobState::Processing,
            pct,
            format!("Joining track {}/{}...", idx + 1, input_paths.len()),
        );
        let next = decode_audio_pcm(path, cancel)?;
        let (_, matched_ch) = if next.channels != target_ch {
            convert_channels(&next.samples, next.channels, ch_mode)
        } else {
            (next.channels, next.samples)
        };
        let aligned = if next.sample_rate != target_sr {
            resample_linear(&matched_ch, target_ch, next.sample_rate, target_sr)
        } else {
            matched_ch
        };

        if xfade_frames > 0 && gap_frames == 0 {
            let cur_frames = combined.len() / ch;
            let next_frames = aligned.len() / ch;
            let overlap = xfade_frames.min(cur_frames).min(next_frames);
            if overlap > 0 {
                let start_idx = (cur_frames - overlap) * ch;
                for f in 0..overlap {
                    let t = f as f32 / overlap as f32;
                    for c in 0..ch {
                        let a = combined[start_idx + f * ch + c];
                        let b = aligned[f * ch + c];
                        combined[start_idx + f * ch + c] = a * (1.0 - t) + b * t;
                    }
                }
                combined.extend_from_slice(&aligned[overlap * ch..]);
                continue;
            }
        }

        if gap_frames > 0 {
            combined.extend(std::iter::repeat_n(0.0f32, gap_frames * ch));
        }
        combined.extend_from_slice(&aligned);
    }

    let workspace = TempWorkspace::new()?;
    let temp_wav = workspace.file_path("joined.wav");
    let out_fmt = media.audio_output_format.as_deref().unwrap_or("wav");
    report(
        JobState::Finalizing,
        90,
        format!("Encoding joined {}...", out_fmt.to_uppercase()),
    );
    write_wav_f32_as_pcm16(&temp_wav, target_sr, target_ch, &combined)?;
    let (final_tmp, ext) = transcode_wav_if_needed(&temp_wav, &workspace, out_fmt, cancel)?;

    let dest_dir = output_dir
        .map(Path::to_path_buf)
        .or_else(|| input_paths[0].parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = options
        .output_name
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("joined_audio");
    let dest_path = unique_output_path(&dest_dir, stem, ext);
    let size_bytes = finalize_output(&final_tmp, &dest_path)?;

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
