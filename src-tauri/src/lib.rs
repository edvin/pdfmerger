mod pdf;

use pdf::OpenError;
use std::path::PathBuf;
use tauri::ipc::Response;

/// Reads a PDF from disk and returns its raw bytes (sent as a binary IPC response).
#[tauri::command]
async fn read_pdf(path: PathBuf) -> Result<Response, OpenError> {
    Ok(Response::new(std::fs::read(&path)?))
}

/// Reads an encrypted PDF and returns a decrypted copy, or `invalidPassword`.
#[tauri::command]
async fn decrypt_pdf(path: PathBuf, password: String) -> Result<Response, OpenError> {
    let bytes = std::fs::read(&path)?;
    tauri::async_runtime::spawn_blocking(move || pdf::decrypt(&bytes, &password))
        .await
        .map_err(|e| OpenError::Io { message: e.to_string() })?
        .map(Response::new)
}

/// Writes the merged PDF to the path the user picked in the save dialog.
#[tauri::command]
fn write_pdf(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let path = request
        .headers()
        .get("x-path")
        .and_then(|v| v.to_str().ok())
        .map(|s| percent_decode(s))
        .ok_or("missing x-path header")?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw PDF bytes".into());
    };
    std::fs::write(&path, bytes).map_err(|e| format!("Could not write {path}: {e}"))
}

/// Header values must be ASCII, so the frontend sends the path URI-encoded.
fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(b) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(b);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// PDFs passed on the command line ("Open with", file associations).
/// Debug builds also read PDFMERGER_FILES (separated like PATH) for easy testing.
#[tauri::command]
fn startup_files() -> Vec<String> {
    let mut files: Vec<String> = std::env::args().skip(1).collect();
    if cfg!(debug_assertions) {
        if let Some(v) = std::env::var_os("PDFMERGER_FILES") {
            files.extend(std::env::split_paths(&v).map(|p| p.to_string_lossy().into_owned()));
        }
    }
    files.retain(|f| f.to_lowercase().ends_with(".pdf"));
    files
}

/// Forwards frontend errors to the terminal in development.
#[tauri::command]
fn dev_log(message: String) {
    eprintln!("[webview] {message}");
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_pdf, decrypt_pdf, write_pdf, startup_files, dev_log])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::percent_decode;

    #[test]
    fn decodes_unicode_paths() {
        assert_eq!(percent_decode("%2FUsers%2F%C3%A6%C3%B8%C3%A5.pdf"), "/Users/æøå.pdf");
        assert_eq!(percent_decode("C%3A%5Cx.pdf"), r"C:\x.pdf");
        assert_eq!(percent_decode("100%"), "100%");
    }
}
