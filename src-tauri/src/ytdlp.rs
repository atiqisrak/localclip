//! Paste-a-link: fetch a video from a web page URL with yt-dlp, on the user's
//! own machine (their IP, their connection). Nothing goes through a server of
//! ours.
//!
//! yt-dlp is downloaded on first use rather than bundled, because sites change
//! often and a bundled copy goes stale. It is checked against the SHA-256 list
//! published with its release. A small JavaScript runtime (quickjs-ng, pinned
//! by hash) is fetched with it, which YouTube needs.
//!
//! No ffmpeg: video and audio are downloaded as separate files and joined in
//! the web view (`src/lib/link/merge.ts`).

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Mutex,
};

use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{
    ipc::{Channel, Response},
    AppHandle, Manager, State,
};
use tauri_plugin_shell::{
    process::{CommandChild, CommandEvent},
    ShellExt,
};
use tokio::io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt};

use crate::models::hex;

const YTDLP_BASE: &str = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/";
const YTDLP_SUMS: &str = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS";
const QJS_BASE: &str = "https://github.com/quickjs-ng/quickjs/releases/download/v0.18.0/";

#[cfg(windows)]
const YTDLP_ASSET: &str = "yt-dlp.exe";
#[cfg(not(windows))]
const YTDLP_ASSET: &str = "yt-dlp_macos";

#[cfg(windows)]
const QJS_ASSET: &str = "qjs-windows-x86_64.exe";
#[cfg(not(windows))]
const QJS_ASSET: &str = "qjs-darwin-arm64";

/// SHA-256 of the pinned quickjs-ng v0.18.0 asset above.
#[cfg(windows)]
const QJS_SHA256: &str = "ff03398d74ea6e6bd3a8e58058f7003225abcac229d7d57775b7aaae812a49c7";
#[cfg(not(windows))]
const QJS_SHA256: &str = "91fe89916d3b0a6c01c4dc8382a99c3c1fd91ecfc214aa81ca051902bcce590d";

const EXE: &str = if cfg!(windows) { ".exe" } else { "" };

/// Largest chunk `link_read` returns in one call.
const MAX_READ: u64 = 16 << 20;

const AUDIO_SELECTOR: &str = "ba[ext=m4a]/ba";

// ---------------------------------------------------------------- state

struct LinkFiles {
    dir: PathBuf,
    video: Option<PathBuf>,
    audio: Option<PathBuf>,
}

#[derive(Default)]
pub struct Links {
    next: Mutex<u64>,
    files: Mutex<HashMap<u64, LinkFiles>>,
    running: Mutex<HashMap<u64, CommandChild>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkProgress {
    /// "video" or "audio"
    stage: &'static str,
    fraction: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkResult {
    id: u64,
    title: String,
    /// extension of the main file, e.g. "mp4"
    ext: String,
    video_size: u64,
    /// set when the video had no sound and the audio came separately
    audio_size: Option<u64>,
}

// ---------------------------------------------------------------- tools

fn tools_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("tools");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn ytdlp_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(tools_dir(app)?.join(format!("yt-dlp{EXE}")))
}

fn qjs_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(tools_dir(app)?.join(format!("qjs{EXE}")))
}

fn http() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("localclip")
        .build()
        .map_err(|e| e.to_string())
}

/// "<sha256> *<name>" lines, as in yt-dlp's SHA2-256SUMS.
fn find_sum(sums: &str, name: &str) -> Option<String> {
    sums.lines().find_map(|line| {
        let mut it = line.split_whitespace();
        let hash = it.next()?;
        let file = it.next()?.trim_start_matches('*');
        (file == name && hash.len() == 64).then(|| hash.to_ascii_lowercase())
    })
}

/// Stream `url` to `dest`, verify SHA-256, then move it into place.
async fn download(
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
    sha256: &str,
    mut on_fraction: impl FnMut(f64),
) -> Result<(), String> {
    let res = client
        .get(url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| format!("Download failed: {e}"))?;
    let total = res.content_length();
    let part = dest.with_extension("part");
    let mut file = tokio::fs::File::create(&part).await.map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut done: u64 = 0;
    let mut last = 0.0;
    let mut stream = res.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| format!("Download failed: {e}"))?;
        hasher.update(&chunk);
        file.write_all(&chunk).await.map_err(|e| e.to_string())?;
        done += chunk.len() as u64;
        if let Some(t) = total {
            let f = (done as f64 / t as f64).min(1.0);
            if f - last >= 0.01 {
                last = f;
                on_fraction(f);
            }
        }
    }
    file.flush().await.map_err(|e| e.to_string())?;
    drop(file);

    let digest = hex(&hasher.finalize());
    if digest != sha256 {
        let _ = tokio::fs::remove_file(&part).await;
        return Err(format!("Checksum mismatch for {url} (got {digest})"));
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&part, std::fs::Permissions::from_mode(0o755))
            .map_err(|e| e.to_string())?;
    }
    tokio::fs::rename(&part, dest).await.map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(Serialize)]
pub struct ToolsStatus {
    ready: bool,
}

#[tauri::command]
pub fn tools_status(app: AppHandle) -> Result<ToolsStatus, String> {
    Ok(ToolsStatus {
        ready: ytdlp_path(&app)?.exists() && qjs_path(&app)?.exists(),
    })
}

/// Download yt-dlp and the JS runtime if missing. `force` re-downloads yt-dlp
/// (the fix when a site stops working). Progress 0..1 on `on_progress`.
#[tauri::command]
pub async fn ensure_tools(app: AppHandle, force: bool, on_progress: Channel<f64>) -> Result<(), String> {
    let ytdlp = ytdlp_path(&app)?;
    let qjs = qjs_path(&app)?;
    let client = http()?;

    if force || !ytdlp.exists() {
        let sums = client
            .get(YTDLP_SUMS)
            .send()
            .await
            .and_then(|r| r.error_for_status())
            .map_err(|e| format!("Could not fetch the downloader's checksums: {e}"))?
            .text()
            .await
            .map_err(|e| e.to_string())?;
        let sha = find_sum(&sums, YTDLP_ASSET)
            .ok_or_else(|| format!("No checksum listed for {YTDLP_ASSET}"))?;
        download(&client, &format!("{YTDLP_BASE}{YTDLP_ASSET}"), &ytdlp, &sha, |f| {
            let _ = on_progress.send(f * 0.94);
        })
        .await?;
    }
    let _ = on_progress.send(0.94);
    if !qjs.exists() {
        download(&client, &format!("{QJS_BASE}{QJS_ASSET}"), &qjs, QJS_SHA256, |f| {
            let _ = on_progress.send(0.94 + f * 0.06);
        })
        .await?;
    }
    let _ = on_progress.send(1.0);
    Ok(())
}

// ---------------------------------------------------------------- yt-dlp output

/// `PROG <downloaded> <total> <estimate>` -> 0..1 (total, else estimate).
fn parse_prog(line: &str) -> Option<f64> {
    let mut it = line.strip_prefix("PROG ")?.split_whitespace();
    let done: f64 = it.next()?.parse().ok()?;
    let total: Option<f64> = it.next().and_then(|v| v.parse().ok());
    let est: Option<f64> = it.next().and_then(|v| v.parse().ok());
    let t = total.or(est).filter(|t| *t > 0.0)?;
    Some((done / t).clamp(0.0, 1.0))
}

/// `DONE <acodec>`: "none" when the chosen format has no sound.
fn parse_done(line: &str) -> Option<String> {
    Some(line.strip_prefix("DONE ")?.trim().to_string())
}

/// The downloaded file: `<stem>.<ext>` in `dir`, ignoring yt-dlp's temporary files.
/// Found by scanning rather than from a printed path, because that path can come
/// back garbled when it holds non-ASCII characters.
fn find_output(dir: &Path, stem: &str) -> Option<PathBuf> {
    std::fs::read_dir(dir)
        .ok()?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .find(|p| {
            let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("");
            p.file_stem().and_then(|s| s.to_str()) == Some(stem)
                && !matches!(ext, "part" | "ytdl" | "temp" | "")
        })
}

fn video_selector(max_height: u32) -> String {
    let h = max_height;
    format!("bv*[height<={h}][vcodec^=avc1]/bv*[height<={h}]/b[height<={h}]/b")
}

fn pass_args(qjs: &Path, cache: &Path, dir: &Path, selector: &str, stem: &str, url: &str) -> Vec<String> {
    let qjs_arg = format!("quickjs:{}", qjs.display());
    let cache_arg = cache.to_string_lossy().to_string();
    let dir_arg = dir.to_string_lossy().to_string();
    let out_arg = format!("{stem}.%(ext)s");
    let args: Vec<&str> = vec![
        "--ignore-config",
        "--no-playlist",
        "--no-warnings",
        "--js-runtimes",
        qjs_arg.as_str(),
        "--cache-dir",
        cache_arg.as_str(),
        "-P",
        dir_arg.as_str(),
        "-o",
        out_arg.as_str(),
        "-f",
        selector,
        "--newline",
        "--progress",
        "--progress-template",
        "download:PROG %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s",
        "--print",
        "before_dl:TITLE %(title)s",
        "--print",
        "after_move:DONE %(acodec)s",
        "--no-simulate",
        "--",
        url,
    ];
    args.into_iter().map(String::from).collect()
}

fn valid_url(url: &str) -> bool {
    (url.starts_with("https://") || url.starts_with("http://")) && !url.contains(char::is_whitespace)
}

struct Pass {
    path: PathBuf,
    acodec: String,
    title: Option<String>,
}

#[allow(clippy::too_many_arguments)]
async fn run_pass(
    app: &AppHandle,
    links: &Links,
    id: u64,
    dir: &Path,
    url: &str,
    selector: &str,
    stem: &str,
    stage: &'static str,
    on_progress: &Channel<LinkProgress>,
) -> Result<Pass, String> {
    if !links.files.lock().unwrap().contains_key(&id) {
        return Err("Cancelled".into());
    }
    let cache = tools_dir(app)?.join("cache");
    let args = pass_args(&qjs_path(app)?, &cache, dir, selector, stem, url);
    let (mut rx, child) = app
        .shell()
        .command(ytdlp_path(app)?)
        .args(args)
        // Windows would otherwise write titles in the system code page.
        .env("PYTHONUTF8", "1")
        .env("PYTHONIOENCODING", "utf-8")
        .spawn()
        .map_err(|e| format!("Could not start the downloader: {e}"))?;
    links.running.lock().unwrap().insert(id, child);

    let _ = on_progress.send(LinkProgress { stage, fraction: 0.0 });
    let mut acodec: Option<String> = None;
    let mut title: Option<String> = None;
    let mut error: Option<String> = None;
    let mut code: Option<i32> = None;
    let mut last = 0.0;
    while let Some(event) = rx.recv().await {
        match event {
            CommandEvent::Stdout(line) | CommandEvent::Stderr(line) => {
                let line = String::from_utf8_lossy(&line);
                let line = line.trim();
                if let Some(f) = parse_prog(line) {
                    if f - last >= 0.005 {
                        last = f;
                        let _ = on_progress.send(LinkProgress { stage, fraction: f });
                    }
                } else if let Some(t) = line.strip_prefix("TITLE ") {
                    title = Some(t.trim().to_string());
                } else if let Some(a) = parse_done(line) {
                    acodec = Some(a);
                } else if let Some(e) = line.strip_prefix("ERROR:") {
                    error = Some(e.trim().to_string());
                }
            }
            CommandEvent::Error(e) => error = Some(e),
            CommandEvent::Terminated(t) => {
                code = t.code;
                break;
            }
            _ => {}
        }
    }

    // `link_discard` removes the child; if it is gone we were cancelled.
    if links.running.lock().unwrap().remove(&id).is_none() {
        return Err("Cancelled".into());
    }
    if code != Some(0) {
        return Err(error.unwrap_or_else(|| format!("The downloader stopped (exit code {code:?})")));
    }
    let acodec = acodec.ok_or("The downloader finished but reported no file")?;
    let path = find_output(dir, stem).ok_or("The downloaded file could not be found")?;
    let _ = on_progress.send(LinkProgress { stage, fraction: 1.0 });
    Ok(Pass { path, acodec, title })
}

fn size_of(path: &Path) -> u64 {
    std::fs::metadata(path).map(|m| m.len()).unwrap_or(0)
}

/// Reserve a download id and its folder. The page gets the id before the
/// download starts, so it can cancel at any time with `link_discard`.
#[tauri::command]
pub fn link_begin(app: AppHandle, links: State<'_, Links>) -> Result<u64, String> {
    let id = {
        let mut n = links.next.lock().unwrap();
        *n += 1;
        *n
    };
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("link")
        .join(format!("job-{id}"));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    links
        .files
        .lock()
        .unwrap()
        .insert(id, LinkFiles { dir, video: None, audio: None });
    Ok(id)
}

/// Download `url` for the job `id` from `link_begin`. Sites that serve video
/// and audio as separate streams (YouTube above 360p) give two files; the
/// page joins them. On failure the job's files are deleted.
#[tauri::command]
pub async fn link_download(
    app: AppHandle,
    links: State<'_, Links>,
    id: u64,
    url: String,
    max_height: u32,
    on_progress: Channel<LinkProgress>,
) -> Result<LinkResult, String> {
    let url = url.trim().to_string();
    let result = async {
        if !valid_url(&url) {
            return Err("That doesn't look like a web link. It should start with https://".to_string());
        }
        if !matches!(max_height, 480 | 720 | 1080) {
            return Err("Unsupported quality".to_string());
        }
        if !ytdlp_path(&app)?.exists() || !qjs_path(&app)?.exists() {
            return Err("The downloader is not installed yet".to_string());
        }
        let dir = links
            .files
            .lock()
            .unwrap()
            .get(&id)
            .map(|f| f.dir.clone())
            .ok_or("Cancelled")?;
        fetch(&app, &links, id, &dir, &url, max_height, &on_progress).await
    }
    .await;
    if result.is_err() {
        discard(&links, id);
    }
    result
}

async fn fetch(
    app: &AppHandle,
    links: &Links,
    id: u64,
    dir: &Path,
    url: &str,
    max_height: u32,
    on_progress: &Channel<LinkProgress>,
) -> Result<LinkResult, String> {
    let video = run_pass(app, links, id, dir, url, &video_selector(max_height), "v", "video", on_progress).await?;
    if let Some(f) = links.files.lock().unwrap().get_mut(&id) {
        f.video = Some(video.path.clone());
    }

    let mut audio_size = None;
    if video.acodec == "none" {
        let audio = run_pass(app, links, id, dir, url, AUDIO_SELECTOR, "a", "audio", on_progress).await?;
        audio_size = Some(size_of(&audio.path));
        if let Some(f) = links.files.lock().unwrap().get_mut(&id) {
            f.audio = Some(audio.path);
        }
    }

    let ext = video
        .path
        .extension()
        .map(|e| e.to_string_lossy().to_string())
        .unwrap_or_else(|| "mp4".into());
    Ok(LinkResult {
        id,
        title: video.title.unwrap_or_else(|| "video".into()),
        ext,
        video_size: size_of(&video.path),
        audio_size,
    })
}

// ---------------------------------------------------------------- hand-off to the page

/// One chunk of a downloaded file, as raw bytes. `kind` is "video" or "audio".
#[tauri::command]
pub async fn link_read(
    links: State<'_, Links>,
    id: u64,
    kind: String,
    offset: u64,
    len: u64,
) -> Result<Response, String> {
    let path = {
        let files = links.files.lock().unwrap();
        let f = files.get(&id).ok_or("Unknown download")?;
        let found = match kind.as_str() {
            "video" => f.video.clone(),
            "audio" => f.audio.clone(),
            _ => None,
        };
        found.ok_or("No such file")?
    };
    let len = len.min(MAX_READ);
    let mut file = tokio::fs::File::open(&path).await.map_err(|e| e.to_string())?;
    file.seek(std::io::SeekFrom::Start(offset))
        .await
        .map_err(|e| e.to_string())?;
    let mut buf = Vec::with_capacity(len as usize);
    file.take(len).read_to_end(&mut buf).await.map_err(|e| e.to_string())?;
    Ok(Response::new(buf))
}

fn discard(links: &Links, id: u64) {
    let files = links.files.lock().unwrap().remove(&id);
    if let Some(child) = links.running.lock().unwrap().remove(&id) {
        let _ = child.kill();
    }
    if let Some(f) = files {
        let _ = std::fs::remove_dir_all(f.dir);
    }
}

/// Cancel a running download and/or delete its files. Safe to call twice.
#[tauri::command]
pub fn link_discard(links: State<'_, Links>, id: u64) {
    discard(&links, id);
}

/// Delete downloads left by a previous run (crash, force quit).
pub fn clean_cache(app: &AppHandle) {
    if let Ok(dir) = app.path().app_cache_dir() {
        let _ = std::fs::remove_dir_all(dir.join("link"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_progress() {
        assert_eq!(parse_prog("PROG 1024 2048 NA"), Some(0.5));
        assert_eq!(parse_prog("PROG 1024 NA 4096"), Some(0.25));
        assert_eq!(parse_prog("PROG 5000 2048 NA"), Some(1.0));
        assert_eq!(parse_prog("PROG 1024 NA NA"), None);
        assert_eq!(parse_prog("[download] 50%"), None);
    }

    #[test]
    fn parses_done_line() {
        assert_eq!(parse_done("DONE none").as_deref(), Some("none"));
        assert_eq!(parse_done("DONE mp4a.40.2").as_deref(), Some("mp4a.40.2"));
        assert!(parse_done("TITLE x").is_none());
    }

    #[test]
    fn finds_output_and_skips_temp_files() {
        let dir = std::env::temp_dir().join(format!("localclip-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("v.mp4.part"), b"x").unwrap();
        std::fs::write(dir.join("v.f137.mp4"), b"x").unwrap();
        assert!(find_output(&dir, "v").is_none());
        std::fs::write(dir.join("v.mp4"), b"x").unwrap();
        std::fs::write(dir.join("a.m4a"), b"x").unwrap();
        assert_eq!(find_output(&dir, "v"), Some(dir.join("v.mp4")));
        assert_eq!(find_output(&dir, "a"), Some(dir.join("a.m4a")));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn finds_checksum_for_asset() {
        let h = "4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6";
        let sums = format!("{h} *yt-dlp.exe\n{} yt-dlp_macos\n", "1f".repeat(32));
        assert_eq!(find_sum(&sums, "yt-dlp.exe").as_deref(), Some(h));
        assert_eq!(find_sum(&sums, "yt-dlp_macos").unwrap(), "1f".repeat(32));
        assert!(find_sum(&sums, "yt-dlp").is_none());
    }

    #[test]
    fn only_web_links_are_accepted() {
        assert!(valid_url("https://www.youtube.com/watch?v=dQw4w9WgXcQ"));
        assert!(valid_url("http://example.com/a"));
        assert!(!valid_url("--exec calc"));
        assert!(!valid_url("file:///C:/secret.mp4"));
        assert!(!valid_url("https://a.com/x --exec calc"));
        assert!(!valid_url("hello world"));
    }

    #[test]
    fn url_goes_after_double_dash() {
        let args = pass_args(
            Path::new("qjs"),
            Path::new("cache"),
            Path::new("dir"),
            &video_selector(720),
            "v",
            "https://example.com/x",
        );
        let n = args.len();
        assert_eq!(args[n - 2], "--");
        assert_eq!(args[n - 1], "https://example.com/x");
        assert!(args.contains(&"--ignore-config".to_string()));
        assert!(args.iter().any(|a| a.contains("height<=720")));
    }
}
