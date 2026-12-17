use serde::Serialize;

/// Why a PDF could not be read or unlocked. Serialised to the frontend as `{ kind, message? }`.
#[derive(Debug, Serialize, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum OpenError {
    NotFound,
    PermissionDenied,
    Io { message: String },
    /// The password was missing or wrong.
    InvalidPassword,
    /// The file could not be parsed (or decrypted) at all.
    Damaged { message: String },
}

impl From<std::io::Error> for OpenError {
    fn from(e: std::io::Error) -> Self {
        match e.kind() {
            std::io::ErrorKind::NotFound => OpenError::NotFound,
            std::io::ErrorKind::PermissionDenied => OpenError::PermissionDenied,
            _ => OpenError::Io { message: e.to_string() },
        }
    }
}

/// Decrypts an encrypted PDF in memory and returns an unencrypted copy.
/// An empty password unlocks files that only have an owner password (editing restrictions).
pub fn decrypt(bytes: &[u8], password: &str) -> Result<Vec<u8>, OpenError> {
    // Only `load_mem_with_options` decrypts every object; `Document::decrypt` after loading
    // silently drops objects in object streams and yields an empty document.
    let mut doc = lopdf::Document::load_mem_with_options(bytes, lopdf::LoadOptions::with_password(password)).map_err(|e| match e {
        lopdf::Error::InvalidPassword => OpenError::InvalidPassword,
        other => OpenError::Damaged { message: other.to_string() },
    })?;
    if doc.get_pages().is_empty() {
        return Err(OpenError::Damaged { message: "no pages after decryption".into() });
    }
    let mut out = Vec::with_capacity(bytes.len());
    doc.save_to(&mut out).map_err(|e| OpenError::Damaged { message: e.to_string() })?;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture(name: &str) -> Vec<u8> {
        std::fs::read(format!("{}/../tests/fixtures/{name}", env!("CARGO_MANIFEST_DIR"))).unwrap()
    }

    #[test]
    fn decrypts_with_correct_password() {
        let out = decrypt(&fixture("encrypted-user.pdf"), "secret").unwrap();
        let doc = lopdf::Document::load_mem(&out).unwrap();
        assert!(!doc.is_encrypted());
        assert_eq!(doc.get_pages().len(), 6);
    }

    #[test]
    fn rejects_wrong_or_missing_password() {
        assert_eq!(decrypt(&fixture("encrypted-user.pdf"), "wrong"), Err(OpenError::InvalidPassword));
        assert_eq!(decrypt(&fixture("encrypted-user.pdf"), ""), Err(OpenError::InvalidPassword));
    }

    #[test]
    fn owner_only_files_open_without_password() {
        let out = decrypt(&fixture("encrypted-owner.pdf"), "").unwrap();
        assert_eq!(lopdf::Document::load_mem(&out).unwrap().get_pages().len(), 6);
    }

    #[test]
    fn garbage_is_damaged() {
        assert!(matches!(decrypt(&fixture("random.pdf"), ""), Err(OpenError::Damaged { .. })));
    }

    #[test]
    fn io_errors_are_classified() {
        let e: OpenError = std::fs::read("/definitely/not/here.pdf").unwrap_err().into();
        assert_eq!(e, OpenError::NotFound);
    }
}
