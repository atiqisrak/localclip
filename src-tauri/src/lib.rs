//! LocalClip desktop shell. The UI is the same Next.js static export as the web
//! app; this crate adds native transcription (whisper.cpp: Metal on Mac, CPU on
//! Windows), a model manager and paste-a-link downloads (yt-dlp, run on the
//! user's own machine). No user media leaves the device: the network is used
//! for the one-time download of pinned, checksummed Whisper models, for
//! fetching yt-dlp, and for the links the user pastes.

mod models;
mod transcribe;
mod ytdlp;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(transcribe::Jobs::default())
        .manage(ytdlp::Links::default())
        .setup(|app| {
            ytdlp::clean_cache(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            models::model_status,
            models::ensure_model,
            models::delete_model,
            transcribe::audio_begin,
            transcribe::audio_append,
            transcribe::transcribe,
            transcribe::cancel_transcribe,
            ytdlp::tools_status,
            ytdlp::ensure_tools,
            ytdlp::link_begin,
            ytdlp::link_download,
            ytdlp::link_read,
            ytdlp::link_discard,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LocalClip");
}
