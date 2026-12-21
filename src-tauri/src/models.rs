//! Whisper model manager: download once from Hugging Face, verify SHA-256,
//! store under the app data dir, list and delete.

use std::path::PathBuf;

use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{ipc::Channel, AppHandle, Manager};
use tokio::io::AsyncWriteExt;

pub struct ModelSpec {
    pub id: &'static str,
    file: &'static str,
    /// Hugging Face LFS object id (SHA-256), pinned 2026-12-19
    sha256: &'static str,
    size: u64,
}

const BASE_URL: &str = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/";

/// Ids match the web app's `WhisperModel`.
const MODELS: &[ModelSpec] = &[
    ModelSpec {
        id: "tiny.en",
        file: "ggml-tiny.en.bin",
        sha256: "921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f",
        size: 77_704_715,
    },
    ModelSpec {
        id: "base.en",
        file: "ggml-base.en.bin",
        sha256: "a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002",
        size: 147_964_211,
    },
    ModelSpec {
        id: "tiny",
        file: "ggml-tiny.bin",
        sha256: "be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21",
        size: 77_691_713,
    },
];

pub fn spec(id: &str) -> Result<&'static ModelSpec, String> {
    MODELS
        .iter()
        .find(|m| m.id == id)
        .ok_or_else(|| format!("Unknown model: {id}"))
}

fn models_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("models");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

pub fn model_path(app: &AppHandle, id: &str) -> Result<PathBuf, String> {
    Ok(models_dir(app)?.join(spec(id)?.file))
}

/// Cheap presence check: right size on disk (the hash was checked on download).
pub fn is_present(app: &AppHandle, id: &str) -> Result<bool, String> {
    let s = spec(id)?;
    Ok(model_path(app, id)?
        .metadata()
        .map(|m| m.len() == s.size)
        .unwrap_or(false))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelStatus {
    id: String,
    present: bool,
    size: u64,
}

#[tauri::command]
pub fn model_status(app: AppHandle, id: String) -> Result<ModelStatus, String> {
    let size = spec(&id)?.size;
    let present = is_present(&app, &id)?;
    Ok(ModelStatus { id, present, size })
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Download the model if missing. Progress 0..1 is streamed on `on_progress`.
#[tauri::command]
pub async fn ensure_model(app: AppHandle, id: String, on_progress: Channel<f64>) -> Result<(), String> {
    let s = spec(&id)?;
    if is_present(&app, &id)? {
        let _ = on_progress.send(1.0);
        return Ok(());
    }
    let path = model_path(&app, &id)?;
    let part = path.with_extension("part");

    let res = reqwest::get(format!("{BASE_URL}{}", s.file))
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| format!("Model download failed: {e}"))?;
    let mut file = tokio::fs::File::create(&part).await.map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut done: u64 = 0;
    let mut last = 0.0;
    let mut stream = res.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| format!("Model download failed: {e}"))?;
        hasher.update(&chunk);
        file.write_all(&chunk).await.map_err(|e| e.to_string())?;
        done += chunk.len() as u64;
        let f = (done as f64 / s.size as f64).min(1.0);
        if f - last >= 0.01 {
            last = f;
            let _ = on_progress.send(f);
        }
    }
    file.flush().await.map_err(|e| e.to_string())?;
    drop(file);

    let digest = hex(&hasher.finalize());
    if digest != s.sha256 {
        let _ = tokio::fs::remove_file(&part).await;
        return Err(format!("Checksum mismatch for {} (got {digest})", s.file));
    }
    tokio::fs::rename(&part, &path).await.map_err(|e| e.to_string())?;
    let _ = on_progress.send(1.0);
    Ok(())
}

#[tauri::command]
pub fn delete_model(app: AppHandle, id: String) -> Result<(), String> {
    let path = model_path(&app, &id)?;
    if path.exists() {
        std::fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}
