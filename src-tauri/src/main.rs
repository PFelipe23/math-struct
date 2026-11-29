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

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![save_worksheet, save_csv])
        .run(tauri::generate_context!())
        .expect("Falha ao iniciar MathStruct");
}

#[cfg(test)]
mod tests {
    use super::replace_file;
    #[test]
    fn replaces_existing_document_and_cleans_temporary_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("ensaio.mathstruct");
        replace_file(&path, b"primeira").unwrap();
        replace_file(&path, b"segunda").unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"segunda");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}
