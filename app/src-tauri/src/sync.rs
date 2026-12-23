use fuwa_core::p2p;
use serde_json::json;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::mpsc;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

fn sync_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("sync"))
}

fn media_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join(fuwa_core::mine::FOLDER))
}

fn phone_name() -> &'static Mutex<String> {
    static N: OnceLock<Mutex<String>> = OnceLock::new();
    N.get_or_init(|| Mutex::new("Phone".into()))
}

fn my_name() -> String {
    if cfg!(mobile) {
        phone_name().lock().unwrap().clone()
    } else {
        pc_name()
    }
}

#[tauri::command]
pub fn sync_set_name(name: String) {
    let n: String = name.chars().filter(|c| !c.is_control()).take(40).collect();
    if n.trim().is_empty() || !cfg!(mobile) {
        return;
    }
    *phone_name().lock().unwrap() = n.clone();
    if let Some(st) = host().lock().unwrap().as_ref() {
        st.set_name(&n);
    }
}

fn pc_name() -> String {
    let n = std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")).unwrap_or_default();
    let n: String = n.chars().filter(|c| !c.is_control()).take(40).collect();
    if n.trim().is_empty() { "PC".into() } else { n }
}

fn waiters() -> &'static Mutex<HashMap<&'static str, mpsc::Sender<String>>> {
    static W: OnceLock<Mutex<HashMap<&'static str, mpsc::Sender<String>>>> = OnceLock::new();
    W.get_or_init(Default::default)
}

fn ask(app: &AppHandle, kind: &'static str, event: &str, payload: serde_json::Value, wait: Duration) -> Option<String> {
    let (tx, rx) = mpsc::channel();
    waiters().lock().unwrap().insert(kind, tx);
    let _ = app.emit(event, payload);
    let got = rx.recv_timeout(wait).ok();
    waiters().lock().unwrap().remove(kind);
    got
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReplyKind {
    Pair,
    Begin,
    Merged,
}

impl ReplyKind {
    fn key(self) -> &'static str {
        match self {
            ReplyKind::Pair => "pair",
            ReplyKind::Begin => "begin",
            ReplyKind::Merged => "merged",
        }
    }
}

#[tauri::command]
pub fn sync_reply(kind: ReplyKind, value: String) {
    if let Some(tx) = waiters().lock().unwrap().remove(kind.key()) {
        let _ = tx.send(value);
    }
}

struct PageHost(AppHandle);

impl p2p::Host for PageHost {
    fn pair_request(&self, id: &str, name: &str) -> bool {
        #[cfg(desktop)]
        if let Some(w) = self.0.get_webview_window("main") {
            let _ = w.unminimize();
            let _ = w.show();
            let _ = w.set_focus();
        }
        ask(&self.0, "pair", "fuwa-sync-pair", json!({"id": id, "name": name}), Duration::from_secs(90)).as_deref() == Some("yes")
    }
    fn begin(&self, id: &str) -> Option<String> {
        ask(&self.0, "begin", "fuwa-sync-begin", json!({"id": id}), Duration::from_secs(15)).filter(|d| !d.is_empty())
    }
    fn merged(&self, id: &str, data: String) -> bool {
        ask(&self.0, "merged", "fuwa-sync-merged", json!({"id": id, "data": data}), Duration::from_secs(15)).as_deref() == Some("ok")
    }
    fn done(&self, id: &str, ok: bool, files: usize) {
        let _ = self.0.emit("fuwa-sync-done", json!({"id": id, "ok": ok, "files": files}));
    }
}

fn host() -> &'static Mutex<Option<Arc<p2p::HostState>>> {
    static H: OnceLock<Mutex<Option<Arc<p2p::HostState>>>> = OnceLock::new();
    H.get_or_init(Default::default)
}

fn ensure_host(app: &AppHandle) -> Result<Arc<p2p::HostState>, String> {
    let _ = prepare_keys(app);
    let mut h = host().lock().unwrap();
    if let Some(st) = h.as_ref() {
        return Ok(st.clone());
    }
    let dir = sync_dir(app)?;
    let keys = p2p::keys(&dir)?;
    let id = keys.id();
    let st = p2p::host_state(dir, media_dir(app)?, my_name());
    let port = p2p::listen(st.clone(), Arc::new(PageHost(app.clone())), keys, fuwa_core::app().tcp_port)?;
    let _ = p2p::answer_discovery(st.clone(), id, port);
    *h = Some(st.clone());
    Ok(st)
}

fn prepare_keys(app: &AppHandle) -> Result<(), String> {
    let dir = sync_dir(app)?;
    let Some(root) = fuwa_core::shared_folder() else { return Ok(()) };
    fuwa_core::share::adopt_keys(&dir, &root)?;
    fuwa_core::share::share_peers(&dir, &root)?;
    Ok(())
}

fn register_bundle(app: &AppHandle) {
    let Some(root) = fuwa_core::shared_folder() else { return };
    let Ok(dir) = app.path().app_data_dir() else { return };
    let Ok(Some(text)) = fuwa_core::state::read(&dir) else { return };
    let _ = fuwa_core::share::register_bundle(&root, "fuwa-cards", "Fuwa Cards", text.as_bytes());
}

fn pull_bundle_if_new(app: &AppHandle) {
    let Some(root) = fuwa_core::shared_folder() else { return };
    let Ok(dir) = app.path().app_data_dir() else { return };
    if fuwa_core::state::read(&dir).ok().flatten().is_some() { return };
    let into = dir.join("bundle");
    let Ok(slugs) = fuwa_core::share::pull_bundle(&root, &into) else { return };
    if !slugs.iter().any(|s| s == "fuwa-cards") { return };
    let Ok(bytes) = std::fs::read(into.join("fuwa-cards.bin")) else { return };
    let Ok(text) = String::from_utf8(bytes) else { return };
    let _ = fuwa_core::state::write(&dir, &text);
}

fn after_pair(app: &AppHandle) {
    register_bundle(app);
    pull_bundle_if_new(app);
    if let Some(root) = fuwa_core::shared_folder() {
        let _ = fuwa_core::share::ensure_background_default(&root);
        #[cfg(target_os = "android")]
        if fuwa_core::share::background_enabled(&root) {
            android_background(true);
        }
        #[cfg(windows)]
        refresh_windows_startup(&root);
    }
}

pub fn start(app: &AppHandle) {
    let _ = prepare_keys(app);
    pull_bundle_if_new(app);
    if let Some(root) = fuwa_core::shared_folder() {
        let _ = fuwa_core::share::ensure_background_default(&root);
        #[cfg(target_os = "android")]
        if fuwa_core::share::background_enabled(&root) {
            android_background(true);
        }
        #[cfg(windows)]
        refresh_windows_startup(&root);
    }
    let Ok(dir) = sync_dir(app) else { return };
    if !p2p::peers(&dir).is_empty() {
        let _ = ensure_host(app);
    }
}

pub fn note_saved(app: &AppHandle) {
    register_bundle(app);
}

#[tauri::command(async)]
pub fn sync_offer(app: AppHandle) -> Result<p2p::PairOffer, String> {
    let st = ensure_host(&app)?;
    st.offer(&p2p::keys(&sync_dir(&app)?)?)
}

#[tauri::command]
pub fn sync_offer_cancel() {
    if let Some(st) = host().lock().unwrap().as_ref() {
        st.cancel_offer();
    }
}

#[derive(serde::Deserialize)]
struct MeInfo {
    version: String,
    format: u64,
    app_id: String,
}

#[derive(serde::Serialize)]
pub struct Me {
    id: String,
    name: String,
    version: String,
    format: u64,
    app_id: String,
}

#[tauri::command(async)]
pub fn sync_me(app: AppHandle) -> Result<Me, String> {
    let info: MeInfo = serde_json::from_value(fuwa_core::sync_me_info()).map_err(|e| e.to_string())?;
    Ok(Me {
        id: p2p::keys(&sync_dir(&app)?)?.id(),
        name: my_name(),
        version: info.version,
        format: info.format,
        app_id: info.app_id,
    })
}

#[tauri::command(async)]
pub fn sync_peers(app: AppHandle) -> Result<Vec<p2p::Peer>, String> {
    Ok(p2p::peers(&sync_dir(&app)?))
}

#[tauri::command(async)]
pub fn sync_forget(app: AppHandle, id: String) -> Result<(), String> {
    p2p::forget(&sync_dir(&app)?, &id)
}

#[derive(serde::Serialize)]
pub struct LinkInfo {
    name: String,
    host: String,
    kind: String,
}

#[tauri::command]
pub fn sync_read_link(link: String) -> Option<LinkInfo> {
    p2p::parse_link(&link).map(|t| LinkInfo {
        name: if !t.name.is_empty() { t.name } else if t.kind == "phone" { "Phone".into() } else { "PC".into() },
        host: t.host,
        kind: t.kind,
    })
}

fn clean_name(name: &str) -> String {
    let n: String = name.chars().filter(|c| !c.is_control()).take(40).collect();
    if n.trim().is_empty() { "Phone".into() } else { n }
}

#[tauri::command(async)]
pub fn sync_pair_link(app: AppHandle, link: String, name: String) -> Result<p2p::Peer, String> {
    let t = p2p::parse_link(&link).ok_or("That isn't a Fuwa Cards pairing code.")?;
    let dir = sync_dir(&app)?;
    let peer = p2p::pair(&dir, &p2p::keys(&dir)?, &t, &clean_name(&name))?;
    after_pair(&app);
    Ok(peer)
}

#[tauri::command(async)]
pub fn sync_pair_code(app: AppHandle, code: String, name: String) -> Result<p2p::Peer, String> {
    let dir = sync_dir(&app)?;
    let peer = p2p::pair_code(&dir, &p2p::keys(&dir)?, code.trim(), &clean_name(&name))?;
    after_pair(&app);
    Ok(peer)
}

fn session() -> &'static Mutex<Option<p2p::Session>> {
    static S: OnceLock<Mutex<Option<p2p::Session>>> = OnceLock::new();
    S.get_or_init(Default::default)
}

#[tauri::command(async)]
pub fn sync_open(
    app: AppHandle,
    id: String,
    allow_tailnet: Option<bool>,
) -> Result<p2p::Opened, String> {
    if let Some(old) = session().lock().unwrap().take() {
        p2p::cancel(old);
    }
    let dir = sync_dir(&app)?;
    let keys = p2p::keys(&dir)?;
    let (s, opened) = if allow_tailnet == Some(true) {
        p2p::open_with_tailnet(&dir, &keys, &id)?
    } else {
        p2p::open(&dir, &keys, &id)?
    };
    *session().lock().unwrap() = Some(s);
    Ok(opened)
}

#[tauri::command(async)]
pub fn sync_send(merged: String) -> Result<(), String> {
    let mut g = session().lock().unwrap();
    let s = g.as_mut().ok_or("The sync was interrupted. Try again.")?;
    let r = p2p::send_merged(s, &merged);
    if r.is_err() {
        *g = None;
    }
    r
}

#[tauri::command(async)]
pub fn sync_finish(app: AppHandle, merged: String, wanted: Vec<String>) -> Result<usize, String> {
    let s = session().lock().unwrap().take().ok_or("The sync was interrupted. Try again.")?;
    let keys = media_keys(&merged, &wanted);
    p2p::finish(&sync_dir(&app)?, &media_dir(&app)?, s, &merged, &keys)
}

fn card_media_key(s: &str) -> bool {
    s.starts_with("img:") || s.starts_with("snd:")
}

fn push_key(keys: &mut Vec<String>, k: &str) {
    if card_media_key(k) && !keys.iter().any(|e| e == k) {
        keys.push(k.to_string());
    }
}

/// Picture and sound ids in the merged library, plus any the page listed.
fn media_keys(merged: &str, wanted: &[String]) -> Vec<String> {
    let mut keys: Vec<String> = wanted.iter().filter(|k| card_media_key(k)).cloned().collect();
    let Ok(v) = serde_json::from_str::<serde_json::Value>(merged) else {
        return keys;
    };
    if let Some(media) = v.get("media").and_then(|m| m.as_array()) {
        for row in media {
            if row.get("gone").and_then(|g| g.as_bool()) == Some(true) {
                continue;
            }
            if let Some(id) = row.get("id").and_then(|x| x.as_str()) {
                push_key(&mut keys, id);
            }
        }
    }
    if let Some(cards) = v.get("cards").and_then(|c| c.as_array()) {
        for card in cards {
            if card.get("gone").and_then(|g| g.as_bool()) == Some(true) {
                continue;
            }
            if let Some(vals) = card.get("values").and_then(|x| x.as_object()) {
                for val in vals.values() {
                    if let Some(s) = val.as_str() {
                        push_key(&mut keys, s);
                    }
                }
            }
            for field in ["front", "back"] {
                if let Some(s) = card.get(field).and_then(|x| x.as_str()) {
                    if card_media_key(s) {
                        push_key(&mut keys, s);
                    }
                }
            }
        }
    }
    keys
}

#[tauri::command]
pub fn sync_cancel() {
    if let Some(s) = session().lock().unwrap().take() {
        p2p::cancel(s);
    }
}

#[tauri::command(async)]
pub fn sync_get_update(app: AppHandle, id: String) -> Result<String, String> {
    let dir = sync_dir(&app)?;
    let out = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("updates").join("fuwa-cards.apk");
    let _ = std::fs::remove_file(&out);
    let a = app.clone();
    let last = std::sync::atomic::AtomicU64::new(0);
    p2p::get_update(&dir, &p2p::keys(&dir)?, &id, &out, |got, total| {
        use std::sync::atomic::Ordering::Relaxed;
        if got == total || got >= last.load(Relaxed) + total / 100 {
            last.store(got, Relaxed);
            let _ = a.emit("fuwa-sync-update", json!({"got": got, "total": total}));
        }
    })?;
    Ok(out.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn sync_revoke(app: AppHandle, id: String) -> Result<(), String> {
    p2p::revoke(&sync_dir(&app)?, &id)
}

#[tauri::command]
pub fn sync_background() -> bool {
    fuwa_core::shared_folder().is_some_and(|root| fuwa_core::share::background_enabled(&root))
}

#[tauri::command]
pub fn sync_set_background(on: bool) -> Result<(), String> {
    let Some(root) = fuwa_core::shared_folder() else {
        return Err("This device has no home folder for that setting.".into());
    };
    fuwa_core::share::set_background(&root, on)?;
    #[cfg(target_os = "android")]
    android_background(on);
    #[cfg(windows)]
    refresh_windows_startup(&root);
    Ok(())
}

#[tauri::command]
pub fn sync_history(app: AppHandle) -> Vec<fuwa_core::syncd::Note> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|dir| fuwa_core::syncd::read_history(&dir.join("sync")))
        .unwrap_or_default()
}

#[tauri::command]
pub fn sync_tailnet_address(app: AppHandle, id: String) -> Result<Option<String>, String> {
    Ok(p2p::tailnet_address(&sync_dir(&app)?, &id))
}

#[tauri::command]
pub fn sync_set_tailnet_address(
    app: AppHandle,
    id: String,
    address: Option<String>,
) -> Result<(), String> {
    p2p::set_tailnet_address(&sync_dir(&app)?, &id, address.as_deref())
}

#[tauri::command]
pub fn sync_remember_direct(app: AppHandle, host: String) -> Result<(), String> {
    fuwa_core::near::remember_direct(&sync_dir(&app)?, &host).map(|_| ())
}

#[tauri::command(async)]
pub fn sync_pair_at(app: AppHandle, host: String, code: String, name: String) -> Result<p2p::Peer, String> {
    let dir = sync_dir(&app)?;
    let peer = p2p::pair_at(&dir, &p2p::keys(&dir)?, &host, code.trim(), &clean_name(&name))?;
    after_pair(&app);
    Ok(peer)
}

#[derive(serde::Serialize)]
pub struct AwayState {
    on: bool,
    path: String,
}

#[tauri::command]
pub fn sync_away(app: AppHandle) -> Result<AwayState, String> {
    let dir = sync_dir(&app)?;
    Ok(AwayState {
        on: fuwa_core::away::enabled(&dir),
        path: fuwa_core::away::folder_label(&dir),
    })
}

#[tauri::command]
pub fn sync_set_away(app: AppHandle, path: Option<String>) -> Result<(), String> {
    fuwa_core::away::set_folder(&sync_dir(&app)?, path.as_deref())
}

#[derive(serde::Serialize)]
pub struct AwayDoc {
    id: String,
    data: String,
}

#[tauri::command]
pub fn sync_away_collect(app: AppHandle) -> Result<Vec<AwayDoc>, String> {
    let dir = sync_dir(&app)?;
    let id = p2p::keys(&dir)?.id();
    let docs = fuwa_core::away::collect(&dir, &id)?;
    Ok(docs
        .into_iter()
        .filter_map(|(id, bytes)| String::from_utf8(bytes).ok().map(|data| AwayDoc { id, data }))
        .collect())
}

#[tauri::command]
pub fn sync_away_publish(app: AppHandle, data: String) -> Result<(), String> {
    let dir = sync_dir(&app)?;
    let id = p2p::keys(&dir)?.id();
    fuwa_core::away::publish_mine(&dir, &id, data.as_bytes())
}

#[tauri::command]
pub fn sync_away_foreign(app: AppHandle) -> Result<usize, String> {
    let dir = sync_dir(&app)?;
    let id = p2p::keys(&dir)?.id();
    Ok(fuwa_core::away::foreign_locked_count(&dir, &id))
}

#[tauri::command]
pub fn sync_pick_away_folder(app: AppHandle) -> Result<Option<String>, String> {
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = app;
        Err("Pick the folder from the Sync page.".into())
    }
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        use tauri_plugin_dialog::DialogExt;
        Ok(app
            .dialog()
            .file()
            .set_title("Away folder")
            .blocking_pick_folder()
            .and_then(|p| p.into_path().ok())
            .map(|pb| pb.to_string_lossy().into_owned()))
    }
}

#[derive(serde::Serialize)]
pub struct AwayKeyExport {
    text: String,
    qr: String,
}

#[tauri::command]
pub fn sync_away_key_export(app: AppHandle, passphrase: String) -> Result<AwayKeyExport, String> {
    let dir = sync_dir(&app)?;
    let text = fuwa_core::away::export_key_code(&dir, &passphrase)?;
    let qr = fuwa_core::away::key_export_qr(&text)?;
    Ok(AwayKeyExport { text, qr })
}

#[tauri::command]
pub fn sync_away_key_import(app: AppHandle, passphrase: String, text: String) -> Result<(), String> {
    fuwa_core::away::import_key_code(&sync_dir(&app)?, &passphrase, &text)
}

#[tauri::command]
pub fn sync_away_snapshots(app: AppHandle, keep: usize) -> Result<(), String> {
    fuwa_core::away::set_snapshot_keep(&sync_dir(&app)?, keep)
}

#[tauri::command(async)]
pub fn sync_get_pc_update(app: AppHandle, id: String) -> Result<String, String> {
    let dir = sync_dir(&app)?;
    let a = app.clone();
    let path = p2p::get_setup(&dir, &p2p::keys(&dir)?, &id, |got, total| {
        let _ = a.emit("fuwa-sync-pc-update", json!({"got": got, "total": total}));
    })?;
    Ok(path.to_string_lossy().into_owned())
}

/// True when Android's background tick is waiting. The page syncs, then clears it.
#[tauri::command]
pub fn sync_android_due() -> bool {
    #[cfg(target_os = "android")]
    {
        return android_due();
    }
    #[cfg(not(target_os = "android"))]
    false
}

#[tauri::command]
pub fn sync_android_clear_due() {
    #[cfg(target_os = "android")]
    android_clear_due();
}

#[cfg(windows)]
fn refresh_windows_startup(root: &std::path::Path) {
    // Older builds registered a scheduled task. The helper uses the Run key now.
    let _ = std::process::Command::new("schtasks")
        .args(["/Delete", "/F", "/TN", "Fuwa Cards background sync"])
        .status();
    let Ok(exe) = std::env::current_exe() else { return };
    let _ = fuwa_core::syncd::apply_windows_startup(root, &exe, fuwa_core::app().slug);
}

/// A failed JNI call leaves the exception pending. jni 0.21 returns Err and does not clear it.
/// Returning to Java with it still pending kills the process.
#[cfg(target_os = "android")]
fn clear_pending_exception(env: &jni::JNIEnv) {
    let _ = env.exception_describe();
    let _ = env.exception_clear();
}

#[cfg(target_os = "android")]
fn android_call<T>(f: impl FnOnce(&mut jni::JNIEnv, &jni::objects::JObject) -> Result<T, String>) -> Result<T, String> {
    let ctx = ndk_context::android_context();
    let vm = unsafe { jni::JavaVM::from_raw(ctx.vm().cast()) }.map_err(|e| e.to_string())?;
    let mut env = vm.attach_current_thread().map_err(|e| e.to_string())?;
    let context = unsafe { jni::objects::JObject::from_raw(ctx.context().cast()) };
    let result = f(&mut env, &context);
    if result.is_err() {
        clear_pending_exception(&env);
    }
    std::mem::forget(context);
    result
}

#[cfg(target_os = "android")]
fn android_background(on: bool) {
    let _ = android_call(|env, context| {
        env.call_static_method(
            "app/fuwa/core/BackgroundSync",
            "setEnabled",
            "(Landroid/content/Context;Z)V",
            &[jni::objects::JValue::Object(context), jni::objects::JValue::Bool(u8::from(on))],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    });
}

#[cfg(target_os = "android")]
fn android_due() -> bool {
    android_call(|env, context| {
        let value = env
            .call_static_method(
                "app/fuwa/core/BackgroundSync",
                "due",
                "(Landroid/content/Context;)Z",
                &[jni::objects::JValue::Object(context)],
            )
            .map_err(|e| e.to_string())?;
        value.z().map_err(|e| e.to_string())
    })
    .unwrap_or(false)
}

#[cfg(target_os = "android")]
fn android_clear_due() {
    let _ = android_call(|env, context| {
        env.call_static_method(
            "app/fuwa/core/BackgroundSync",
            "clearDue",
            "(Landroid/content/Context;)V",
            &[jni::objects::JValue::Object(context)],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    });
}

#[cfg(target_os = "android")]
pub fn refresh_android_widget() {
    let _ = android_call(|env, context| {
        env.call_static_method(
            "app/fuwacards/CardsWidget",
            "refresh",
            "(Landroid/content/Context;)V",
            &[jni::objects::JValue::Object(context)],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    });
}
