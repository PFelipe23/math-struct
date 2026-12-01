#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::Write;
use std::path::{Path, PathBuf};
use tauri_plugin_fs::FsExt;

fn replace_file(path: &Path, data: &[u8]) -> std::io::Result<()> {
    let parent = path.parent().ok_or_else(|| std::io::Error::other("Destino inválido"))?;
    let mut tmp = tempfile::NamedTempFile::new_in(parent)?;
    tmp.write_all(data)?;
    tmp.as_file().sync_all()?;
    tmp.persist(path)?;
    Ok(())
}

async fn save_scoped(
    app: tauri::AppHandle,
    path: PathBuf,
    data: String,
    extension: &str,
) -> Result<(), String> {
    if data.len() > 16 * 1024 * 1024 {
        return Err("O documento excede 16 MiB.".into());
    }
    if !app.fs_scope().is_allowed(&path)
        || !path
            .extension()
            .and_then(|s| s.to_str())
            .is_some_and(|ext| ext.eq_ignore_ascii_case(extension))
    {
        return Err(format!("Escolha um arquivo .{extension} na caixa de salvar."));
    }
    tauri::async_runtime::spawn_blocking(move || replace_file(&path, data.as_bytes()))
        .await
        .map_err(|err| err.to_string())?
        .map_err(|err| err.to_string())
}

#[tauri::command]
async fn save_worksheet(app: tauri::AppHandle, path: PathBuf, data: String) -> Result<(), String> {
    save_scoped(app, path, data, "mathstruct").await
}

#[tauri::command]
async fn save_csv(app: tauri::AppHandle, path: PathBuf, data: String) -> Result<(), String> {
    save_scoped(app, path, data, "csv").await
}

fn checked_web_address(raw: &str) -> Result<url::Url, String> {
    let invalid = || "Informe um endereço HTTP ou HTTPS sem usuário ou senha.".to_owned();
    if raw.len() > 2048 || raw.contains('\\') || raw.chars().any(|c| c.is_ascii_control()) {
        return Err(invalid());
    }
    let lowercase = raw.to_ascii_lowercase();
    if !lowercase.starts_with("http://") && !lowercase.starts_with("https://") {
        return Err(invalid());
    }
    let address = url::Url::parse(raw).map_err(|_| invalid())?;
    if !matches!(address.scheme(), "http" | "https")
        || !address.has_host()
        || !address.username().is_empty()
        || address.password().is_some()
        || address.as_str().len() > 2048
    {
        return Err(invalid());
    }
    Ok(address)
}

#[tauri::command]
async fn open_web_link(address: String) -> Result<(), String> {
    let target = checked_web_address(&address)?;
    tauri::async_runtime::spawn_blocking(move || open::that_detached(target.as_str()))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| format!("Não foi possível abrir o endereço: {error}"))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![save_worksheet, save_csv, open_web_link])
        .run(tauri::generate_context!())
        .expect("Falha ao iniciar MathStruct");
}

#[cfg(test)]
mod tests {
    use super::{checked_web_address, replace_file};
    #[test]
    fn replaces_existing_document_and_cleans_temporary_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("ensaio.mathstruct");
        replace_file(&path, b"primeira").unwrap();
        replace_file(&path, b"segunda").unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"segunda");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn only_explicit_http_and_https_addresses_are_opened() {
        assert!(checked_web_address("https://example.test/ensaio").is_ok());
        assert!(checked_web_address("http://example.test/ensaio").is_ok());
        for address in [
            "file:///tmp/arquivo",
            "https://usuario:senha@example.test",
            "javascript:0",
            "https:\\\\example.test",
            "https://example.test/linha\nnova",
        ] {
            assert!(checked_web_address(address).is_err(), "{address}");
        }
    }
}
