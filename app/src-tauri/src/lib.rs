use tauri::Manager;

mod sync;

/// The shape of the synced data (src/lib/cards.ts). Bump it when that shape changes.
/// 6 keeps version stamps and tombstones. A device still on format 5 does not send `compat`,
/// so that pair pauses until it updates. Saved files from formats 1–5 still open, and a row
/// that only has `mod` still merges the old way.
pub const SYNC_FORMAT: u64 = 6;

#[tauri::command(async)]
fn load_state(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fuwa_core::state::read(&dir)
}

/// Save the app's data (never half-written). Returns the space left on the device afterwards (bytes; None if unknown).
#[tauri::command(async)]
fn save_state(app: tauri::AppHandle, data: String) -> Result<Option<u64>, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fuwa_core::state::write(&dir, &data)?;
    sync::note_saved(&app);
    Ok(fuwa_core::state::free_space(&dir))
}

#[tauri::command]
fn save_backup(app: tauri::AppHandle, day: String, data: String) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("backups");
    fuwa_core::backup::write(&dir, &day, &data)
}

#[tauri::command]
fn open_backups(app: tauri::AppHandle) -> bool {
    let Ok(base) = app.path().app_data_dir() else { return false };
    let dir = base.join("backups");
    let _ = std::fs::create_dir_all(&dir);
    #[cfg(windows)]
    let opened = std::process::Command::new("explorer.exe").arg(&dir).spawn().is_ok();
    #[cfg(not(windows))]
    let opened = false;
    opened
}

/// One line the Android home-screen widget reads. The page writes the numbers; the widget does not study.
#[tauri::command]
fn write_widget(app: tauri::AppHandle, text: String) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let text: String = text.chars().filter(|c| *c == '\n' || !c.is_control()).take(200).collect();
    std::fs::write(dir.join("widget.txt"), text).map_err(|e| e.to_string())
}

#[tauri::command]
fn mcp_status() -> fuwa_core::mcp::Status {
    fuwa_core::mcp::status()
}

#[tauri::command]
fn mcp_set(patch: fuwa_core::mcp::Patch) -> Result<fuwa_core::mcp::Status, String> {
    fuwa_core::mcp::apply(patch)
}

#[tauri::command]
fn mcp_disable() -> fuwa_core::mcp::Status {
    fuwa_core::mcp::disable()
}

#[tauri::command]
fn mcp_log() -> Vec<fuwa_core::mcp::LogEntry> {
    fuwa_core::mcp::log()
}

#[tauri::command(async)]
fn update_fetch_release(app: tauri::AppHandle, version: String) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("sync");
    let path = fuwa_core::release::fetch(&dir, fuwa_core::release::FetchMode::Install { version })?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command(async)]
fn update_cache_release(app: tauri::AppHandle) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("sync");
    fuwa_core::release::fetch(&dir, fuwa_core::release::FetchMode::CacheThisVersion)?;
    Ok(())
}

#[tauri::command]
fn update_launch(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("sync");
    fuwa_core::release::launch(&dir, std::path::Path::new(&path))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    fuwa_core::configure(fuwa_core::AppInfo {
        scheme: "fuwacards",
        slug: "fuwa-cards",
        version: env!("CARGO_PKG_VERSION"),
        format: SYNC_FORMAT,
        tcp_port: 47325,
        discovery_port: 47326,
    });
    let builder = tauri::Builder::default();
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.unminimize();
            let _ = w.show();
            let _ = w.set_focus();
        }
    }));
    #[cfg(mobile)]
    let builder = builder.plugin(tauri_plugin_haptics::init());
    builder
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            sync::start(app.handle());
            #[cfg(desktop)]
            fuwa_core::mcp::start();
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            sync::sync_reply,
            sync::sync_set_name,
            sync::sync_offer,
            sync::sync_offer_cancel,
            sync::sync_me,
            sync::sync_peers,
            sync::sync_forget,
            sync::sync_read_link,
            sync::sync_pair_link,
            sync::sync_pair_code,
            sync::sync_open,
            sync::sync_send,
            sync::sync_finish,
            sync::sync_cancel,
            sync::sync_get_update,
            sync::sync_revoke,
            sync::sync_background,
            sync::sync_set_background,
            sync::sync_remember_direct,
            sync::sync_pair_at,
            sync::sync_away,
            sync::sync_set_away,
            sync::sync_away_collect,
            sync::sync_away_publish,
            sync::sync_take_wake,
            sync::sync_android_due,
            sync::sync_android_clear_due,
            sync::sync_get_pc_update,
            mcp_status,
            mcp_set,
            mcp_disable,
            mcp_log,
            update_fetch_release,
            update_cache_release,
            update_launch,
            load_state,
            save_state,
            save_backup,
            open_backups,
            write_widget
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
