//! Native transcription. The web view decodes audio (mediabunny, streaming) and
//! sends 16 kHz mono 16-bit PCM here in chunks. We write a WAV to the app cache
//! and run the whisper.cpp sidecar (Metal) on it, streaming progress back.

use std::{
    collections::HashMap,
    fs::File,
    io::{Seek, SeekFrom, Write},
    path::PathBuf,
    sync::Mutex,
};

use serde::{Deserialize, Serialize};
use tauri::{
    ipc::{Channel, InvokeBody, Request},
    AppHandle, Manager, State,
};
use tauri_plugin_shell::{
    process::{CommandChild, CommandEvent},
    ShellExt,
};

use crate::models;

const RATE: u32 = 16_000;
const HEADER_LEN: u64 = 44;

struct Staged {
    path: PathBuf,
    file: File,
    bytes: u64,
}

#[derive(Default)]
pub struct Jobs {
    next: Mutex<u64>,
    staged: Mutex<HashMap<u64, Staged>>,
    running: Mutex<HashMap<u64, CommandChild>>,
}

fn wav_header(data_len: u64) -> [u8; 44] {
    let data = data_len as u32;
    let mut h = [0u8; 44];
    h[0..4].copy_from_slice(b"RIFF");
    h[4..8].copy_from_slice(&(36 + data).to_le_bytes());
    h[8..12].copy_from_slice(b"WAVE");
    h[12..16].copy_from_slice(b"fmt ");
    h[16..20].copy_from_slice(&16u32.to_le_bytes());
    h[20..22].copy_from_slice(&1u16.to_le_bytes()); // PCM
    h[22..24].copy_from_slice(&1u16.to_le_bytes()); // mono
    h[24..28].copy_from_slice(&RATE.to_le_bytes());
    h[28..32].copy_from_slice(&(RATE * 2).to_le_bytes()); // byte rate
    h[32..34].copy_from_slice(&2u16.to_le_bytes()); // block align
    h[34..36].copy_from_slice(&16u16.to_le_bytes()); // bits
    h[36..40].copy_from_slice(b"data");
    h[40..44].copy_from_slice(&data.to_le_bytes());
    h
}

/// Start a job: returns its id. Audio follows via `audio_append`.
#[tauri::command]
pub fn audio_begin(app: AppHandle, jobs: State<'_, Jobs>) -> Result<u64, String> {
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("audio");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let id = {
        let mut n = jobs.next.lock().unwrap();
        *n += 1;
        *n
    };
    let path = dir.join(format!("job-{id}.wav"));
    let mut file = File::create(&path).map_err(|e| e.to_string())?;
    file.write_all(&[0u8; HEADER_LEN as usize])
        .map_err(|e| e.to_string())?;
    jobs.staged
        .lock()
        .unwrap()
        .insert(id, Staged { path, file, bytes: 0 });
    Ok(id)
}

/// Raw body: little-endian i16 PCM. Header `x-job`: the id from `audio_begin`.
#[tauri::command]
pub fn audio_append(request: Request<'_>, jobs: State<'_, Jobs>) -> Result<(), String> {
    let id: u64 = request
        .headers()
        .get("x-job")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .ok_or("Missing x-job header")?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected raw PCM body".into());
    };
    let mut staged = jobs.staged.lock().unwrap();
    let job = staged.get_mut(&id).ok_or("Unknown job")?;
    job.file.write_all(bytes).map_err(|e| e.to_string())?;
    job.bytes += bytes.len() as u64;
    Ok(())
}

#[derive(Serialize)]
pub struct Word {
    text: String,
    start: f64,
    end: f64,
}

#[derive(Deserialize)]
struct WhisperOut {
    transcription: Vec<Segment>,
}

#[derive(Deserialize)]
struct Segment {
    offsets: Offsets,
    text: String,
}

#[derive(Deserialize)]
struct Offsets {
    from: i64,
    to: i64,
}

/// "whisper_print_progress_callback: progress =  42%" -> 0.42
fn parse_progress(line: &str) -> Option<f64> {
    let rest = &line[line.find("progress =")? + "progress =".len()..];
    let pct: f64 = rest.trim().trim_end_matches('%').trim().parse().ok()?;
    Some((pct / 100.0).clamp(0.0, 1.0))
}

/// Non-speech markers whisper emits, e.g. "[BLANK_AUDIO]", "(music)".
fn is_marker(t: &str) -> bool {
    (t.starts_with('[') && t.ends_with(']')) || (t.starts_with('(') && t.ends_with(')'))
}

fn to_words(out: WhisperOut) -> Vec<Word> {
    out.transcription
        .into_iter()
        .filter_map(|s| {
            let text = s.text.trim().to_string();
            if text.is_empty() || is_marker(&text) {
                return None;
            }
            Some(Word {
                text,
                start: s.offsets.from as f64 / 1000.0,
                end: s.offsets.to.max(s.offsets.from) as f64 / 1000.0,
            })
        })
        .collect()
}

/// Finish staging and transcribe. Progress 0..1 is streamed on `on_progress`.
#[tauri::command]
pub async fn transcribe(
    app: AppHandle,
    jobs: State<'_, Jobs>,
    id: u64,
    model: String,
    on_progress: Channel<f64>,
) -> Result<Vec<Word>, String> {
    let Staged { path: wav, mut file, bytes } = jobs
        .staged
        .lock()
        .unwrap()
        .remove(&id)
        .ok_or("Unknown or cancelled job")?;
    file.seek(SeekFrom::Start(0)).map_err(|e| e.to_string())?;
    file.write_all(&wav_header(bytes)).map_err(|e| e.to_string())?;
    drop(file);

    let result = run_whisper(&app, &jobs, id, &wav, &model, &on_progress).await;
    let _ = std::fs::remove_file(&wav);
    let _ = std::fs::remove_file(wav.with_extension("json"));
    result
}

async fn run_whisper(
    app: &AppHandle,
    jobs: &Jobs,
    id: u64,
    wav: &PathBuf,
    model: &str,
    on_progress: &Channel<f64>,
) -> Result<Vec<Word>, String> {
    if !models::is_present(app, model)? {
        return Err(format!("Model {model} is not downloaded"));
    }
    let model_path = models::model_path(app, model)?;
    let out_base = wav.with_extension("");
    let threads = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4)
        .min(8);
    let lang = if model.ends_with(".en") { "en" } else { "auto" };

    let args: Vec<String> = vec![
        "-m".into(),
        model_path.to_string_lossy().into(),
        "-f".into(),
        wav.to_string_lossy().into(),
        "-of".into(),
        out_base.to_string_lossy().into(),
        "-oj".into(),
        // one word per segment, timestamps per word
        "-ml".into(),
        "1".into(),
        "-sow".into(),
        "-pp".into(),
        "-t".into(),
        threads.to_string(),
        "-l".into(),
        lang.into(),
    ];
    let (mut rx, child) = app
        .shell()
        .sidecar("whisper-cli")
        .map_err(|e| e.to_string())?
        .args(args)
        .spawn()
        .map_err(|e| format!("Could not start whisper-cli: {e}"))?;
    jobs.running.lock().unwrap().insert(id, child);

    let _ = on_progress.send(0.0);
    let mut code: Option<i32> = None;
    let mut tail = String::new();
    while let Some(event) = rx.recv().await {
        match event {
            CommandEvent::Stderr(line) | CommandEvent::Stdout(line) => {
                let line = String::from_utf8_lossy(&line);
                if let Some(p) = parse_progress(&line) {
                    let _ = on_progress.send(p);
                } else if !line.trim().is_empty() {
                    tail = line.trim().to_string();
                }
            }
            CommandEvent::Error(e) => tail = e,
            CommandEvent::Terminated(t) => {
                code = t.code;
                break;
            }
            _ => {}
        }
    }

    // `cancel_transcribe` removes the child; if it is gone we were cancelled.
    if jobs.running.lock().unwrap().remove(&id).is_none() {
        return Err("Cancelled".into());
    }
    if code != Some(0) {
        return Err(format!("whisper-cli failed ({code:?}): {tail}"));
    }
    let json = std::fs::read(wav.with_extension("json")).map_err(|e| e.to_string())?;
    let out: WhisperOut = serde_json::from_slice(&json).map_err(|e| e.to_string())?;
    let _ = on_progress.send(1.0);
    Ok(to_words(out))
}

/// Cancel a job while staging or transcribing.
#[tauri::command]
pub fn cancel_transcribe(jobs: State<'_, Jobs>, id: u64) {
    if let Some(s) = jobs.staged.lock().unwrap().remove(&id) {
        drop(s.file);
        let _ = std::fs::remove_file(s.path);
    }
    if let Some(child) = jobs.running.lock().unwrap().remove(&id) {
        let _ = child.kill();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_progress() {
        assert_eq!(parse_progress("whisper_print_progress_callback: progress =  42%"), Some(0.42));
        assert_eq!(parse_progress("whisper_print_progress_callback: progress = 100%"), Some(1.0));
        assert_eq!(parse_progress("[00:00:01.000 --> 00:00:01.400]   hello"), None);
    }

    #[test]
    fn maps_segments_to_words() {
        let out: WhisperOut = serde_json::from_str(
            r#"{"transcription":[
                {"offsets":{"from":0,"to":320},"text":" Hello"},
                {"offsets":{"from":320,"to":600},"text":" world."},
                {"offsets":{"from":600,"to":900},"text":" [BLANK_AUDIO]"},
                {"offsets":{"from":900,"to":900},"text":" "}
            ]}"#,
        )
        .unwrap();
        let w = to_words(out);
        assert_eq!(w.len(), 2);
        assert_eq!(w[0].text, "Hello");
        assert_eq!(w[1].text, "world.");
        assert!((w[1].start - 0.32).abs() < 1e-9 && (w[1].end - 0.6).abs() < 1e-9);
    }

    #[test]
    fn wav_header_sizes() {
        let h = wav_header(32_000);
        assert_eq!(&h[0..4], b"RIFF");
        assert_eq!(u32::from_le_bytes(h[4..8].try_into().unwrap()), 36 + 32_000);
        assert_eq!(u32::from_le_bytes(h[24..28].try_into().unwrap()), 16_000);
        assert_eq!(u32::from_le_bytes(h[40..44].try_into().unwrap()), 32_000);
    }
}
