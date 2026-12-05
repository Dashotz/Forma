use crate::{
    audio_to_wav, edit_audio, ffmpeg_status, generate_audio_wav, gif_extract_frames, images_to_gif,
    inspect_audio_file, inspect_video_file, join_audio, video_edit, video_extract_audio,
    video_extract_frames,
};
use conversion_core::{
    CancellationToken, ConversionError, ImageTargetFormat, JobOptions, MediaOptions,
    ProgressReporter, TempWorkspace,
};
use image::{Rgb, RgbImage};
use std::path::{Path, PathBuf};
use std::sync::Arc;

fn noop_reporter() -> ProgressReporter {
    Arc::new(|_, _, _| {})
}

#[test]
fn images_to_gif_and_gif_extract_frames_roundtrip() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    let mut frames = Vec::new();
    for (idx, col) in [Rgb([220, 40, 40]), Rgb([40, 200, 80]), Rgb([40, 90, 220])]
        .iter()
        .enumerate()
    {
        let p = ws.file_path(&format!("f{idx}.png"));
        RgbImage::from_pixel(64, 48, *col).save(&p).unwrap();
        frames.push(p);
    }

    let (gif_out, _) = images_to_gif(
        &frames,
        Some(ws.path()),
        &JobOptions {
            output_name: Some("demo_anim".to_string()),
            media: Some(MediaOptions {
                gif_fps: Some(6),
                gif_max_width: Some(128),
                gif_loop_count: Some(0),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(gif_out.len(), 1);
    assert!(gif_out[0].name.ends_with(".gif"));

    let gif_path = PathBuf::from(&gif_out[0].path);
    let (extracted, _) = gif_extract_frames(
        &[gif_path],
        Some(ws.path()),
        &JobOptions {
            target_format: Some(ImageTargetFormat::Png),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    assert_eq!(extracted.len(), 3);
    assert!(extracted.iter().all(|a| a.name.ends_with(".png")));
}

#[test]
fn audio_generator_and_inspector_roundtrip_and_dtmf_validation() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    // Test all 6 generator modes produce valid inspectable WAVs
    for mode in ["tone", "noise", "sweep", "binaural", "dtmf", "metronome"] {
        let (out, _) = generate_audio_wav(
            Some(ws.path()),
            &JobOptions {
                media: Some(MediaOptions {
                    gen_mode: Some(mode.to_string()),
                    duration_secs: Some(0.4),
                    dtmf_digits: Some("12*#".to_string()),
                    bpm: Some(120),
                    ..Default::default()
                }),
                ..Default::default()
            },
            &cancel,
            &rep,
        )
        .unwrap();
        assert_eq!(out.len(), 1);
        let summary = inspect_audio_file(Path::new(&out[0].path), 48).unwrap();
        assert_eq!(summary.sample_rate, 44_100);
        assert_eq!(summary.waveform_peaks.len(), 48);
        assert!(summary.duration_secs > 0.2);
        if mode == "binaural" {
            assert_eq!(summary.channels, 2);
        }
    }

    // Reject invalid DTMF characters safely
    let bad = generate_audio_wav(
        Some(ws.path()),
        &JobOptions {
            media: Some(MediaOptions {
                gen_mode: Some("dtmf".to_string()),
                dtmf_digits: Some("12Z!".to_string()),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &rep,
    );
    assert!(matches!(bad, Err(ConversionError::InvalidOptions(_))));
}

#[test]
fn audio_edit_wav_convert_and_join_roundtrip() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    // Generate two 1.0s stereo clips
    let (a, _) = generate_audio_wav(
        Some(ws.path()),
        &JobOptions {
            output_name: Some("clip_a".to_string()),
            media: Some(MediaOptions {
                gen_mode: Some("binaural".to_string()),
                duration_secs: Some(1.0),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let (b, _) = generate_audio_wav(
        Some(ws.path()),
        &JobOptions {
            output_name: Some("clip_b".to_string()),
            media: Some(MediaOptions {
                gen_mode: Some("tone".to_string()),
                duration_secs: Some(0.6),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let clip_a = PathBuf::from(&a[0].path);
    let clip_b = PathBuf::from(&b[0].path);

    // Edit: trim to 0.5s, convert stereo -> mono, normalize, reverse, fade in/out
    let (edited, _) = edit_audio(
        std::slice::from_ref(&clip_a),
        Some(ws.path()),
        &JobOptions {
            media: Some(MediaOptions {
                trim_start_secs: Some(0.1),
                trim_end_secs: Some(0.6),
                channel_mode: Some("mono".to_string()),
                normalize_peak: Some(true),
                reverse_audio: Some(true),
                fade_in_secs: Some(0.05),
                fade_out_secs: Some(0.05),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let ed_info = inspect_audio_file(Path::new(&edited[0].path), 32).unwrap();
    assert_eq!(ed_info.channels, 1);
    assert!((ed_info.duration_secs - 0.5).abs() < 0.08);

    // Audio to WAV with resampling (44100 -> 22050 Hz)
    let (resampled, _) = audio_to_wav(
        std::slice::from_ref(&clip_b),
        Some(ws.path()),
        &JobOptions {
            media: Some(MediaOptions {
                sample_rate: Some(22_050),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let rs_info = inspect_audio_file(Path::new(&resampled[0].path), 32).unwrap();
    assert_eq!(rs_info.sample_rate, 22_050);

    // Join stereo clip_a (1.0s) + mono clip_b (0.6s) with 0.2s gap -> ~1.8s stereo
    let (joined, _) = join_audio(
        &[clip_a, clip_b],
        Some(ws.path()),
        &JobOptions {
            output_name: Some("combined_track".to_string()),
            media: Some(MediaOptions {
                join_gap_secs: Some(0.2),
                ..Default::default()
            }),
            ..Default::default()
        },
        &cancel,
        &rep,
    )
    .unwrap();
    let j_info = inspect_audio_file(Path::new(&joined[0].path), 32).unwrap();
    assert_eq!(j_info.channels, 2);
    assert!((j_info.duration_secs - 1.8).abs() < 0.1);
}

#[test]
fn video_tools_validate_inputs_and_ffmpeg_status() {
    let ws = TempWorkspace::new().unwrap();
    let cancel = CancellationToken::new();
    let rep = noop_reporter();

    // ffmpeg_status must always succeed without panicking whether installed or not
    let status = ffmpeg_status();
    assert!(!status.note.is_empty());

    // Empty input slices must fail cleanly with InvalidOptions
    let empty: [PathBuf; 0] = [];
    assert!(matches!(
        video_edit(
            &empty,
            Some(ws.path()),
            &JobOptions::default(),
            &cancel,
            &rep
        ),
        Err(ConversionError::InvalidOptions(_))
    ));
    assert!(matches!(
        video_extract_frames(
            &empty,
            Some(ws.path()),
            &JobOptions::default(),
            &cancel,
            &rep
        ),
        Err(ConversionError::InvalidOptions(_))
    ));
    assert!(matches!(
        video_extract_audio(
            &empty,
            Some(ws.path()),
            &JobOptions::default(),
            &cancel,
            &rep
        ),
        Err(ConversionError::InvalidOptions(_))
    ));

    // Missing file must return a clean error (never panic)
    let missing = ws.file_path("does_not_exist.mp4");
    assert!(inspect_video_file(&missing).is_err());
    assert!(video_edit(
        &[missing],
        Some(ws.path()),
        &JobOptions::default(),
        &cancel,
        &rep
    )
    .is_err());
}
