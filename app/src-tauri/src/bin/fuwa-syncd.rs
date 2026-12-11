//! Quiet background sync. No window. Exits when the pass finishes.
#![cfg_attr(windows, windows_subsystem = "windows")]

const INFO: fuwa_core::AppInfo = fuwa_core::AppInfo {
    scheme: "fuwacards",
    slug: "fuwa-cards",
    version: env!("CARGO_PKG_VERSION"),
    format: 7, // SYNC_FORMAT in src/lib.rs
    tcp_port: 47325,
    discovery_port: 47326,
};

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

fn data_dir() -> Option<std::path::PathBuf> {
    fuwa_core::syncd::app_data_dir("app.fuwacards")
}

fn main() {
    fuwa_core::configure(INFO);
    std::process::exit(fuwa_core::syncd::run(fuwa_core::syncd::SyncdConfig {
        app_id: INFO.slug,
        data_dir_resolver: data_dir,
        lists: LISTS,
    }));
}
