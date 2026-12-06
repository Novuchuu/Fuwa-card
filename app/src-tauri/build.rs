fn main() {
    // tauri_build refuses to compile until the sidecar path exists, and that
    // includes the compile which produces fuwa-syncd. An empty file is enough
    // for the check. `npm run build:syncd` replaces it with the real helper
    // before the installer is packaged.
    let target = std::env::var("TARGET").unwrap_or_default();
    let ext = if target.contains("windows") { ".exe" } else { "" };
    let path = std::path::Path::new("binaries").join(format!("fuwa-syncd-{target}{ext}"));
    if !path.is_file() {
        let _ = std::fs::create_dir_all("binaries");
        let _ = std::fs::write(&path, []);
    }
    tauri_build::build()
}
