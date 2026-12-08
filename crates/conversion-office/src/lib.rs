mod csv_to_excel;
mod docx_visual;
mod engine;
mod metadata;
mod office_to_pdf;
mod ooxml;
mod ooxml_fallback;
mod pdf_to_excel;
mod pdf_to_pptx;
mod pdf_to_word;
mod pptx_templates;
mod spatial_grid;

#[cfg(test)]
mod tests;

pub use csv_to_excel::csv_to_excel;
pub use engine::{detect_office_engine, find_libreoffice, office_engine_summary, OfficeEngine};
pub use metadata::strip_office_metadata;
pub use office_to_pdf::office_to_pdf;
pub use pdf_to_excel::pdf_to_excel;
pub use pdf_to_pptx::pdf_to_pptx;
pub use pdf_to_word::pdf_to_word;
