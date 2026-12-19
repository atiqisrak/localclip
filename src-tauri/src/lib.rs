//! LocalClip desktop shell. The UI is the same Next.js static export as the web
//! app; this crate adds native transcription (whisper.cpp with Metal) and a
//! model manager. No user media leaves the device: the only network access is
//! the one-time download of pinned, checksummed Whisper models.

mod models;
mod transcribe;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(transcribe::Jobs::default())
        .invoke_handler(tauri::generate_handler![
            models::model_status,
            models::ensure_model,
            models::delete_model,
            transcribe::audio_begin,
            transcribe::audio_append,
            transcribe::transcribe,
            transcribe::cancel_transcribe,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LocalClip");
}
