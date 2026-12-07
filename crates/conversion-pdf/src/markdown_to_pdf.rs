use crate::common::{pdf_escape_text, validate_pdf_output};
use conversion_core::{
    finalize_output, inspect_file, unique_output_path, CancellationToken, ConversionError,
    ConversionResult, DetectedFormat, JobOptions, JobState, OutputArtifact, PdfPageSize,
    ProgressReporter, TempWorkspace,
};
use lopdf::{dictionary, Document, Object, Stream};
use std::fs;
use std::path::{Path, PathBuf};

/// Strip common inline Markdown syntax (`**bold**`, `*italic*`, `` `code` ``, `[text](url)`)
/// so prose renders cleanly with standard PDF Type1 fonts.
fn clean_inline_markdown(input: &str) -> String {
    let mut s = input.to_string();
    // Convert [label](url) -> label (url)
    while let Some(open_b) = s.find('[') {
        let Some(close_b) = s[open_b..].find("](").map(|i| open_b + i) else {
            break;
        };
        let Some(close_p) = s[close_b + 2..].find(')').map(|i| close_b + 2 + i) else {
            break;
        };
        let label = s[open_b + 1..close_b].to_string();
        let url = s[close_b + 2..close_p].to_string();
        let replacement = if url.is_empty() {
            label
        } else {
            format!("{label} ({url})")
        };
        s.replace_range(open_b..=close_p, &replacement);
    }
    s.replace("**", "")
        .replace("__", "")
        .replace('`', "")
        .replace("~~", "")
}

/// Wrap text into lines fitting within `max_chars`.
fn wrap_text(text: &str, max_chars: usize) -> Vec<String> {
    let cap = max_chars.max(12);
    if text.trim().is_empty() {
        return vec![String::new()];
    }
    let mut lines = Vec::new();
    let mut current = String::new();
    let push_long_word = |word: &str, lines: &mut Vec<String>, current: &mut String| {
        let mut rest = word;
        while rest.chars().count() > cap {
            let split_at = rest
                .char_indices()
                .nth(cap)
                .map(|(i, _)| i)
                .unwrap_or(rest.len());
            lines.push(rest[..split_at].to_string());
            rest = &rest[split_at..];
        }
        current.push_str(rest);
    };
    for word in text.split_whitespace() {
        let wlen = word.chars().count();
        if current.is_empty() {
            if wlen > cap {
                push_long_word(word, &mut lines, &mut current);
            } else {
                current.push_str(word);
            }
        } else if current.chars().count() + 1 + wlen <= cap {
            current.push(' ');
            current.push_str(word);
        } else {
            lines.push(std::mem::take(&mut current));
            if wlen > cap {
                push_long_word(word, &mut lines, &mut current);
            } else {
                current.push_str(word);
            }
        }
    }
    if !current.is_empty() {
        lines.push(current);
    }
    lines
}

struct PageBuilder {
    width: f32,
    height: f32,
    margin: f32,
    cursor_y: f32,
    pages: Vec<Vec<u8>>,
    current: Vec<u8>,
}

impl PageBuilder {
    fn new(width: f32, height: f32, margin: f32) -> Self {
        Self {
            width,
            height,
            margin,
            cursor_y: height - margin,
            pages: Vec::new(),
            current: Vec::new(),
        }
    }

    fn content_width(&self) -> f32 {
        self.width - self.margin * 2.0
    }

    fn ensure_space(&mut self, needed: f32) {
        if self.cursor_y - needed < self.margin {
            let finished = std::mem::take(&mut self.current);
            self.pages.push(finished);
            self.cursor_y = self.height - self.margin;
        }
    }

    fn write_text_line(
        &mut self,
        font: &str,
        size: f32,
        x: f32,
        color_rgb: (f32, f32, f32),
        text: &str,
        leading: f32,
    ) {
        self.ensure_space(leading);
        let y = self.cursor_y - size;
        let escaped = pdf_escape_text(text);
        let cmd = format!(
            "BT {r:.3} {g:.3} {b:.3} rg /{font} {size:.2} Tf 1 0 0 1 {x:.2} {y:.2} Tm ({escaped}) Tj ET\n",
            r = color_rgb.0,
            g = color_rgb.1,
            b = color_rgb.2
        );
        self.current.extend_from_slice(cmd.as_bytes());
        self.cursor_y -= leading;
    }

    fn write_rule(&mut self, gray: f32, thickness: f32, space_after: f32) {
        self.ensure_space(space_after + 6.0);
        let y = self.cursor_y - 3.0;
        let x1 = self.margin;
        let x2 = self.width - self.margin;
        let cmd = format!(
            "q {gray:.3} {gray:.3} {gray:.3} RG {thickness:.2} w {x1:.2} {y:.2} m {x2:.2} {y:.2} l S Q\n"
        );
        self.current.extend_from_slice(cmd.as_bytes());
        self.cursor_y -= space_after;
    }

    fn write_code_line(&mut self, line: &str) {
        let size = 9.5f32;
        let leading = 13.5f32;
        self.ensure_space(leading);
        let rect_x = self.margin;
        let rect_y = self.cursor_y - leading + 1.5;
        let rect_w = self.content_width();
        let bg = format!(
            "q 0.96 0.96 0.97 rg {rect_x:.2} {rect_y:.2} {rect_w:.2} {leading:.2} re f Q\n"
        );
        self.current.extend_from_slice(bg.as_bytes());

        let text_x = self.margin + 8.0;
        let text_y = self.cursor_y - size - 1.0;
        let escaped = pdf_escape_text(line);
        let cmd = format!(
            "BT 0.15 0.15 0.18 rg /F3 {size:.2} Tf 1 0 0 1 {text_x:.2} {text_y:.2} Tm ({escaped}) Tj ET\n"
        );
        self.current.extend_from_slice(cmd.as_bytes());
        self.cursor_y -= leading;
    }

    fn write_blockquote_line(&mut self, line: &str) {
        let size = 10.5f32;
        let leading = 15.0f32;
        self.ensure_space(leading);
        let bar_x = self.margin + 2.0;
        let bar_y = self.cursor_y - leading + 2.0;
        let bar = format!("q 0.31 0.27 0.90 rg {bar_x:.2} {bar_y:.2} 2.5 {leading:.2} re f Q\n");
        self.current.extend_from_slice(bar.as_bytes());

        let text_x = self.margin + 12.0;
        let text_y = self.cursor_y - size;
        let escaped = pdf_escape_text(line);
        let cmd = format!(
            "BT 0.32 0.32 0.36 rg /F1 {size:.2} Tf 1 0 0 1 {text_x:.2} {text_y:.2} Tm ({escaped}) Tj ET\n"
        );
        self.current.extend_from_slice(cmd.as_bytes());
        self.cursor_y -= leading;
    }

    fn finish(mut self) -> Vec<Vec<u8>> {
        if !self.current.is_empty() || self.pages.is_empty() {
            self.pages.push(self.current);
        }
        self.pages
    }
}

fn render_markdown_pages(markdown: &str, page_w: f32, page_h: f32) -> Vec<Vec<u8>> {
    let margin = 54.0f32;
    let mut pb = PageBuilder::new(page_w, page_h, margin);
    let body_chars = ((pb.content_width()) / (10.5 * 0.52)).floor() as usize;
    let code_chars = ((pb.content_width() - 16.0) / (9.5 * 0.60)).floor() as usize;

    let mut in_code_block = false;
    for raw_line in markdown.lines() {
        let trimmed = raw_line.trim();
        if trimmed.starts_with("```") {
            in_code_block = !in_code_block;
            pb.cursor_y -= 4.0;
            continue;
        }
        if in_code_block {
            if raw_line.is_empty() {
                pb.write_code_line(" ");
            } else {
                for chunk in wrap_text(raw_line, code_chars) {
                    pb.write_code_line(&chunk);
                }
            }
            continue;
        }
        if trimmed.is_empty() {
            pb.cursor_y = (pb.cursor_y - 8.0).max(margin);
            continue;
        }
        if trimmed == "---" || trimmed == "***" || trimmed == "___" {
            pb.write_rule(0.82, 0.75, 12.0);
            continue;
        }
        if let Some(h) = trimmed.strip_prefix("### ") {
            pb.cursor_y -= 4.0;
            for line in wrap_text(&clean_inline_markdown(h), (body_chars * 85) / 100) {
                pb.write_text_line("F2", 12.5, margin, (0.12, 0.12, 0.15), &line, 18.0);
            }
            continue;
        }
        if let Some(h) = trimmed.strip_prefix("## ") {
            pb.cursor_y -= 6.0;
            for line in wrap_text(&clean_inline_markdown(h), (body_chars * 72) / 100) {
                pb.write_text_line("F2", 15.0, margin, (0.10, 0.10, 0.12), &line, 21.0);
            }
            continue;
        }
        if let Some(h) = trimmed.strip_prefix("# ") {
            pb.cursor_y -= 6.0;
            for line in wrap_text(&clean_inline_markdown(h), (body_chars * 56) / 100) {
                pb.write_text_line("F2", 20.0, margin, (0.09, 0.09, 0.11), &line, 26.0);
            }
            pb.write_rule(0.86, 0.75, 10.0);
            continue;
        }
        if let Some(quote) = trimmed.strip_prefix("> ") {
            for line in wrap_text(&clean_inline_markdown(quote), body_chars.saturating_sub(4)) {
                pb.write_blockquote_line(&line);
            }
            continue;
        }
        if let Some(item) = trimmed
            .strip_prefix("- ")
            .or_else(|| trimmed.strip_prefix("* "))
        {
            let wrapped = wrap_text(&clean_inline_markdown(item), body_chars.saturating_sub(4));
            for (idx, line) in wrapped.iter().enumerate() {
                let text = if idx == 0 {
                    format!("-  {line}")
                } else {
                    format!("   {line}")
                };
                pb.write_text_line("F1", 10.5, margin + 10.0, (0.16, 0.16, 0.19), &text, 15.0);
            }
            continue;
        }
        // Standard paragraph line
        for line in wrap_text(&clean_inline_markdown(trimmed), body_chars) {
            pb.write_text_line("F1", 10.5, margin, (0.16, 0.16, 0.19), &line, 15.5);
        }
    }

    pb.finish()
}

fn build_pdf_from_streams(streams: Vec<Vec<u8>>, page_w: f32, page_h: f32) -> Document {
    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let f1 = doc.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica",
    });
    let f2 = doc.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica-Bold",
    });
    let f3 = doc.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Courier",
    });
    let resources_id = doc.add_object(dictionary! {
        "Font" => dictionary! { "F1" => f1, "F2" => f2, "F3" => f3 },
    });

    let mut kids = Vec::with_capacity(streams.len());
    for bytes in streams {
        let content_id = doc.add_object(Stream::new(dictionary! {}, bytes));
        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "MediaBox" => vec![0.into(), 0.into(), page_w.into(), page_h.into()],
            "Resources" => resources_id,
            "Contents" => content_id,
        });
        kids.push(Object::Reference(page_id));
    }

    let count = kids.len() as i64;
    doc.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Kids" => kids,
            "Count" => count,
        }),
    );
    let catalog_id = doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    doc.trailer.set("Root", catalog_id);
    doc
}

/// Convert Markdown (.md, .markdown) and plain text (.txt) files into clean PDFs offline.
pub fn markdown_to_pdf(
    input_paths: &[PathBuf],
    output_dir: Option<&Path>,
    options: &JobOptions,
    cancel: &CancellationToken,
    report: &ProgressReporter,
) -> ConversionResult<(Vec<OutputArtifact>, Vec<String>)> {
    if input_paths.is_empty() {
        return Err(ConversionError::InvalidOptions(
            "Select at least 1 Markdown or text file to convert to PDF.".to_string(),
        ));
    }

    let (page_w, page_h) = match options.page_size.unwrap_or(PdfPageSize::A4) {
        PdfPageSize::Letter => (612.0f32, 792.0f32),
        _ => (595.28f32, 841.89f32),
    };

    let workspace = TempWorkspace::new()?;
    let mut outputs = Vec::with_capacity(input_paths.len());
    let total = input_paths.len();

    for (idx, src_path) in input_paths.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(ConversionError::Cancelled);
        }
        let info = inspect_file(src_path)?;
        if info.format != DetectedFormat::Markdown {
            return Err(ConversionError::UnsupportedFormat {
                file_name: info.name,
                detected: info.format.as_str().to_string(),
            });
        }

        report(
            JobState::Processing,
            20 + ((idx * 65) / total) as u8,
            format!("Typesetting {}...", info.name),
        );

        let text = fs::read_to_string(src_path).map_err(|e| ConversionError::MalformedFile {
            file_name: info.name.clone(),
            reason: format!("File is not valid UTF-8 text: {e}"),
        })?;

        let streams = render_markdown_pages(&text, page_w, page_h);
        let mut doc = build_pdf_from_streams(streams, page_w, page_h);
        let temp_out = workspace.file_path(&format!("md-{idx}.pdf"));
        doc.save(&temp_out).map_err(|e| {
            ConversionError::EngineError(format!("Failed writing Markdown PDF: {e}"))
        })?;

        report(
            JobState::Finalizing,
            90,
            "Validating generated PDF...".to_string(),
        );
        validate_pdf_output(&temp_out)?;

        let dest_dir = output_dir
            .map(Path::to_path_buf)
            .or_else(|| src_path.parent().map(Path::to_path_buf))
            .unwrap_or_else(|| PathBuf::from("."));
        let stem = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "document".to_string());
        let dest_path = unique_output_path(&dest_dir, &stem, "pdf");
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
