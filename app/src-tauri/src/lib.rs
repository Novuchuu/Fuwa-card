use std::sync::atomic::{AtomicBool, Ordering};

use tauri::Manager;

mod sync;

static STUDY_AT_LAUNCH: AtomicBool = AtomicBool::new(false);
const STUDY_FLAG: &str = "--fuwa-study";

/// The shape of the synced data (src/lib/cards.ts). Bump it when that shape changes.
/// 7 adds per-card layout parts and shared template defaults. A device still on format 6 does not send `compat`,
/// so that pair pauses until it updates. Saved files from formats 1–6 still open, and a row
/// that only has `mod` still merges the old way.
pub const SYNC_FORMAT: u64 = 7;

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
fn save_file(app: tauri::AppHandle, name: String, data: String) -> Result<String, String> {
    let leaf = std::path::Path::new(&name)
        .file_name()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("export.txt");
    let safe: String = leaf
        .chars()
        .filter(|c| *c != '/' && *c != '\\' && *c != '\0')
        .take(200)
        .collect();
    let dir = app
        .path()
        .download_dir()
        .or_else(|_| {
            app.path()
                .home_dir()
                .map(|h| h.join("Downloads"))
        })
        .map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(&safe);
    std::fs::write(&path, data).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
fn open_backups(app: tauri::AppHandle) -> bool {
    let Ok(base) = app.path().app_data_dir() else { return false };
    let dir = base.join("backups");
    let _ = std::fs::create_dir_all(&dir);
    #[cfg(windows)]
    let opened = std::process::Command::new("explorer.exe").arg(&dir).spawn().is_ok();
    #[cfg(target_os = "linux")]
    let opened = std::process::Command::new("xdg-open").arg(&dir).spawn().is_ok();
    #[cfg(not(any(windows, target_os = "linux", target_os = "android")))]
    let opened = false;
    #[cfg(target_os = "android")]
    let opened = false;
    opened
}

/// One line the Android home-screen widget reads. The page writes the numbers; the widget does not study.
#[tauri::command]
fn write_widget(app: tauri::AppHandle, text: String) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let text: String = text.chars().filter(|c| *c == '\n' || !c.is_control()).take(200).collect();
    std::fs::write(dir.join("widget.txt"), text).map_err(|e| e.to_string())?;
    #[cfg(target_os = "android")]
    sync::refresh_android_widget();
    Ok(())
}

#[tauri::command]
fn hub_write_command(app: String, name: String, json: String) -> Result<(), String> {
    fuwa_core::hub::write_command(&app, &name, &json)
}

#[tauri::command]
fn hub_inbox_list(app: String) -> Result<Vec<fuwa_core::hub::InboxFile>, String> {
    fuwa_core::hub::inbox_list(&app)
}

#[tauri::command]
fn hub_inbox_delete(app: String, name: String) -> Result<(), String> {
    fuwa_core::hub::inbox_delete(&app, &name)
}

#[tauri::command]
fn hub_inbox_reject(app: String, name: String, body: String, err: String) -> Result<(), String> {
    fuwa_core::hub::inbox_reject(&app, &name, &body, &err)
}

#[tauri::command]
fn hub_read_today(app: String) -> Result<Option<String>, String> {
    fuwa_core::hub::read_today(&app)
}

#[tauri::command]
fn hub_write_today(app: String, json: String) -> Result<(), String> {
    fuwa_core::hub::write_today(&app, &json)
}

#[tauri::command]
fn hub_commands_enabled(app: tauri::AppHandle) -> bool {
    app.path()
        .app_data_dir()
        .ok()
        .map(|d| fuwa_core::hub::hub_commands_enabled(&d))
        .unwrap_or(true)
}

#[tauri::command]
fn hub_set_commands_enabled(app: tauri::AppHandle, on: bool) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fuwa_core::hub::set_hub_commands_enabled(&dir, on)
}

#[tauri::command]
fn hub_seen_ids(app: tauri::AppHandle) -> Vec<String> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|d| fuwa_core::hub::hub_seen_ids(&d))
        .unwrap_or_default()
}

#[tauri::command]
fn hub_seen_add(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fuwa_core::hub::hub_seen_remember(&dir, &id)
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

/// The same list keys the page merges (`src/lib/stamp.ts`).
const LISTS: &[&str] = &[
    "folders",
    "templates",
    "parts",
    "decks",
    "cards",
    "reviews",
    "media",
];

fn info() -> fuwa_core::AppInfo {
    fuwa_core::AppInfo {
        scheme: "fuwacards",
        slug: "fuwa-cards",
        version: env!("CARGO_PKG_VERSION"),
        format: SYNC_FORMAT,
        tcp_port: 47325,
        discovery_port: 47326,
    }
}

fn cards_data_dir() -> Option<std::path::PathBuf> {
    fuwa_core::syncd::app_data_dir("app.fuwacards")
}

fn mine_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join(fuwa_core::mine::FOLDER))
}

#[tauri::command(async)]
fn mine_list(app: tauri::AppHandle) -> Result<Vec<fuwa_core::mine::Entry>, String> {
    fuwa_core::mine::list(&mine_dir(&app)?)
}

#[tauri::command(async)]
fn mine_get(app: tauri::AppHandle, key: String) -> Result<tauri::ipc::Response, String> {
    fuwa_core::mine::get(&mine_dir(&app)?, &key).map(tauri::ipc::Response::new)
}

#[tauri::command]
async fn mine_put(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<Option<u64>, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the file's bytes".into());
    };
    let header = |name: &str| {
        request
            .headers()
            .get(name)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_string()
    };
    let (key, kind, bytes) = (header("x-key"), header("x-kind"), bytes.clone());
    let dir = mine_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<Option<u64>, String> {
        let parent = dir.parent().unwrap_or(&dir).to_path_buf();
        fuwa_core::mine::put(
            &dir,
            &key,
            &kind,
            &bytes,
            fuwa_core::state::free_space(&parent),
        )?;
        Ok(fuwa_core::state::free_space(&parent))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command(async)]
fn mine_del(app: tauri::AppHandle, key: String) -> Result<(), String> {
    fuwa_core::mine::del(&mine_dir(&app)?, &key)
}

/// One quiet sync, then exit. Used for `--fuwa-background` before any window.
pub fn run_background() -> i32 {
    fuwa_core::configure(info());
    fuwa_core::syncd::run(fuwa_core::syncd::SyncdConfig {
        app_id: "fuwa-cards",
        data_dir_resolver: cards_data_dir,
        lists: LISTS,
    })
}

#[tauri::command]
fn take_fuwa_study_launch() -> bool {
    STUDY_AT_LAUNCH.swap(false, Ordering::SeqCst)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    if std::env::args().any(|a| a == STUDY_FLAG) {
        STUDY_AT_LAUNCH.store(true, Ordering::SeqCst);
    }
    fuwa_core::release::set_pubkey(include_str!("../release.pub"))
        .expect("release.pub must be the minisign public key");
    fuwa_core::configure(info());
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
        .plugin(tauri_plugin_dialog::init())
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
            sync::sync_history,
            sync::sync_remember_direct,
            sync::sync_tailnet_address,
            sync::sync_set_tailnet_address,
            sync::sync_pair_at,
            sync::sync_away,
            sync::sync_set_away,
            sync::sync_away_collect,
            sync::sync_away_publish,
            sync::sync_pick_away_folder,
            sync::sync_away_key_export,
            sync::sync_away_key_import,
            sync::sync_away_snapshots,
            sync::sync_away_foreign,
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
            save_file,
            open_backups,
            write_widget,
            mine_list,
            mine_get,
            mine_put,
            mine_del,
            hub_write_command,
            hub_inbox_list,
            hub_inbox_delete,
            hub_inbox_reject,
            hub_read_today,
            hub_write_today,
            hub_commands_enabled,
            hub_set_commands_enabled,
            hub_seen_ids,
            hub_seen_add,
            take_fuwa_study_launch
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod release_key {
    use super::info;
    use base64::{engine::general_purpose::STANDARD as B64, Engine};
    use blake2::{Blake2b512, Digest};
    use ed25519_dalek::{Signer, SigningKey};

    /// A minisign signature of `sums` from a key that is not `release.pub`.
    fn sign_with_other_key(sums: &str) -> String {
        let signing = SigningKey::from_bytes(&[3u8; 32]);
        let keynum = [9u8; 8];
        let body = Blake2b512::digest(sums.as_bytes());
        let sig = signing.sign(&body);
        let mut raw = Vec::new();
        raw.extend_from_slice(b"ED");
        raw.extend_from_slice(&keynum);
        raw.extend_from_slice(&sig.to_bytes());
        let trusted = "timestamp:1\tfile:SHA256SUMS.txt\thashed";
        let mut comment = sig.to_bytes().to_vec();
        comment.extend_from_slice(trusted.as_bytes());
        let global = signing.sign(&comment);
        format!(
            "untrusted comment: signature from minisign secret key\n{}\ntrusted comment: {trusted}\n{}\n",
            B64.encode(raw),
            B64.encode(global.to_bytes())
        )
    }

    #[test]
    fn a_checksum_signed_by_a_different_key_is_refused() {
        fuwa_core::configure(info());
        fuwa_core::release::set_pubkey(include_str!("../release.pub"))
            .expect("release.pub is the minisign public key");
        let sums = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff  fuwa-cards-9.9.9-setup.exe\n";
        let sig = sign_with_other_key(sums);
        let tmp = std::env::temp_dir().join(format!("fuwa-cards-other-key-{}", std::process::id()));
        std::fs::write(&tmp, b"not-an-installer").unwrap();
        let err = fuwa_core::release::accept_installer(
            &std::env::temp_dir(),
            "9.9.9",
            sums,
            &sig,
            &tmp,
            fuwa_core::release::VersionRule::NewerThanThisApp,
        )
        .expect_err("a checksum signed by another key must be refused");
        assert!(err.contains("different key"), "{err}");
        fuwa_core::release::clear_pubkey();
    }
}
