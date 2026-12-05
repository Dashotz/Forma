use conversion_core::{
    validate_output_dir, CancellationToken, ConversionError, JobEvent, JobRequest, JobResult,
    JobState, ProgressReporter, ToolId, MAX_BATCH_FOLDER_FILES,
};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tauri::{AppHandle, Emitter};
use tokio::sync::Semaphore;
use uuid::Uuid;

pub const JOB_EVENT_NAME: &str = "forma://job-event";
const MAX_CONCURRENT_JOBS: usize = 2;

pub struct JobManager {
    tokens: Arc<Mutex<HashMap<String, CancellationToken>>>,
    semaphore: Arc<Semaphore>,
}

impl Default for JobManager {
    fn default() -> Self {
        Self {
            tokens: Arc::new(Mutex::new(HashMap::new())),
            semaphore: Arc::new(Semaphore::new(MAX_CONCURRENT_JOBS)),
        }
    }
}

impl JobManager {
    pub fn start_job(&self, app: AppHandle, request: JobRequest) -> String {
        let job_id = Uuid::new_v4().to_string();
        let token = CancellationToken::new();

        if let Ok(mut map) = self.tokens.lock() {
            map.insert(job_id.clone(), token.clone());
        }

        let _ = app.emit(
            JOB_EVENT_NAME,
            JobEvent {
                job_id: job_id.clone(),
                state: JobState::Queued,
                progress: 0,
                message: "Queued...".to_string(),
                result: None,
            },
        );

        let tokens = self.tokens.clone();
        let semaphore = self.semaphore.clone();
        let job_id_clone = job_id.clone();

        tauri::async_runtime::spawn(async move {
            let _permit = match semaphore.acquire_owned().await {
                Ok(p) => p,
                Err(_) => return,
            };

            let app_for_progress = app.clone();
            let jid_for_progress = job_id_clone.clone();
            let reporter: ProgressReporter = Arc::new(move |state, progress, message| {
                let _ = app_for_progress.emit(
                    JOB_EVENT_NAME,
                    JobEvent {
                        job_id: jid_for_progress.clone(),
                        state,
                        progress,
                        message,
                        result: None,
                    },
                );
            });

            let started = Instant::now();
            let tool = request.tool;
            let token_for_worker = token.clone();
            let req_clone = request.clone();

            let outcome = tokio::task::spawn_blocking(move || {
                let inputs: Vec<PathBuf> =
                    req_clone.input_paths.iter().map(PathBuf::from).collect();
                if inputs.len() > MAX_BATCH_FOLDER_FILES {
                    return Err(ConversionError::LimitExceeded(format!(
                        "Batch size of {} files exceeds the {MAX_BATCH_FOLDER_FILES}-file safety limit.",
                        inputs.len()
                    )));
                }
                let out_dir = match req_clone.output_dir.as_deref() {
                    Some(raw) => Some(validate_output_dir(std::path::Path::new(raw))?),
                    None => None,
                };
                let out_ref = out_dir.as_deref();

                match req_clone.tool {
                    ToolId::ImageConvert => conversion_images::convert_images(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::ImagesToPdf => conversion_pdf::images_to_pdf(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfToImages => conversion_pdf::pdf_to_images(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfMerge => conversion_pdf::merge_pdfs(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfSplit => conversion_pdf::split_pdf(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfRotate => conversion_pdf::rotate_pdf(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfOrganize => conversion_pdf::organize_pdf(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfCompress => conversion_pdf::compress_pdf(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfWatermark => conversion_pdf::watermark_pdf(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfPageNumbers => conversion_pdf::add_page_numbers(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::OfficeToPdf => conversion_office::office_to_pdf(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfToWord => conversion_office::pdf_to_word(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfToExcel => conversion_office::pdf_to_excel(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfToPptx => conversion_office::pdf_to_pptx(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfOcr => conversion_pdf::ocr_pdf(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::ImageResize => conversion_images::resize_images(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::ImageEdit => conversion_images::edit_images(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfProtect => conversion_pdf::protect_pdf(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::PdfUnlock => conversion_pdf::unlock_pdf(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::CsvToExcel => conversion_office::csv_to_excel(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::MarkdownToPdf => conversion_pdf::markdown_to_pdf(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::GifExtract => conversion_media::gif_extract_frames(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::ImagesToGif => conversion_media::images_to_gif(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::AudioInspect => Err(ConversionError::InvalidOptions(
                        "Audio Inspector previews metadata and waveforms live above.".to_string(),
                    )),
                    ToolId::AudioGenerate => conversion_media::generate_audio_wav(
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::AudioEdit => conversion_media::edit_audio(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::AudioToWav => conversion_media::audio_to_wav(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::AudioJoin => conversion_media::join_audio(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::VideoFrames => conversion_media::video_extract_frames(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::VideoEdit => conversion_media::video_edit(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::VideoExtractAudio => conversion_media::video_extract_audio(
                        &inputs,
                        out_ref,
                        &req_clone.options,
                        &token_for_worker,
                        &reporter,
                    ),
                    ToolId::MediaCapture => Err(ConversionError::InvalidOptions(
                        "Use the capture controls above to record and save media.".to_string(),
                    )),
                    ToolId::ZipStudio => {
                        let mode = req_clone
                            .options
                            .file_tools
                            .as_ref()
                            .and_then(|f| f.zip_mode.as_deref())
                            .unwrap_or("create");
                        if mode == "extract" {
                            conversion_files::extract_zip_archive(
                                &inputs,
                                out_ref,
                                &token_for_worker,
                                &reporter,
                            )
                        } else {
                            conversion_files::create_zip_archive(
                                &inputs,
                                out_ref,
                                &req_clone.options,
                                &token_for_worker,
                                &reporter,
                            )
                        }
                    }
                    ToolId::FileHasher => Err(ConversionError::InvalidOptions(
                        "File Hasher computes checksums live above as soon as you select a file."
                            .to_string(),
                    )),
                    ToolId::FileInspector => Err(ConversionError::InvalidOptions(
                        "File Inspector displays magic bytes and hex preview live above."
                            .to_string(),
                    )),
                    ToolId::FileCrypto => {
                        let mode = req_clone
                            .options
                            .file_tools
                            .as_ref()
                            .and_then(|f| f.crypto_mode.as_deref())
                            .unwrap_or("encrypt");
                        if mode == "decrypt" {
                            conversion_files::decrypt_file_aes256(
                                &inputs,
                                out_ref,
                                &req_clone.options,
                                &token_for_worker,
                                &reporter,
                            )
                        } else {
                            conversion_files::encrypt_file_aes256(
                                &inputs,
                                out_ref,
                                &req_clone.options,
                                &token_for_worker,
                                &reporter,
                            )
                        }
                    }
                }
            })
            .await;

            let duration_ms = started.elapsed().as_millis() as u64;

            if let Ok(mut map) = tokens.lock() {
                map.remove(&job_id_clone);
            }

            let final_event = match outcome {
                Ok(Ok((outputs, warnings))) => JobEvent {
                    job_id: job_id_clone.clone(),
                    state: JobState::Completed,
                    progress: 100,
                    message: format!("Completed — {} file(s) saved.", outputs.len()),
                    result: Some(JobResult {
                        job_id: job_id_clone,
                        tool,
                        state: JobState::Completed,
                        outputs,
                        warnings,
                        duration_ms,
                        error: None,
                    }),
                },
                Ok(Err(ConversionError::Cancelled)) => JobEvent {
                    job_id: job_id_clone.clone(),
                    state: JobState::Cancelled,
                    progress: 0,
                    message: "Conversion cancelled.".to_string(),
                    result: Some(JobResult {
                        job_id: job_id_clone,
                        tool,
                        state: JobState::Cancelled,
                        outputs: Vec::new(),
                        warnings: Vec::new(),
                        duration_ms,
                        error: Some(ConversionError::Cancelled),
                    }),
                },
                Ok(Err(err)) => JobEvent {
                    job_id: job_id_clone.clone(),
                    state: JobState::Failed,
                    progress: 0,
                    message: err.to_string(),
                    result: Some(JobResult {
                        job_id: job_id_clone,
                        tool,
                        state: JobState::Failed,
                        outputs: Vec::new(),
                        warnings: Vec::new(),
                        duration_ms,
                        error: Some(err),
                    }),
                },
                Err(join_err) => {
                    let err = ConversionError::EngineError(format!(
                        "Background worker interrupted: {join_err}"
                    ));
                    JobEvent {
                        job_id: job_id_clone.clone(),
                        state: JobState::Failed,
                        progress: 0,
                        message: err.to_string(),
                        result: Some(JobResult {
                            job_id: job_id_clone,
                            tool,
                            state: JobState::Failed,
                            outputs: Vec::new(),
                            warnings: Vec::new(),
                            duration_ms,
                            error: Some(err),
                        }),
                    }
                }
            };

            let _ = app.emit(JOB_EVENT_NAME, final_event);
        });

        job_id
    }

    pub fn cancel_job(&self, job_id: &str) -> bool {
        if let Ok(map) = self.tokens.lock() {
            if let Some(token) = map.get(job_id) {
                token.cancel();
                return true;
            }
        }
        false
    }
}
