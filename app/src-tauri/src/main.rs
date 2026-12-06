#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if std::env::args().any(|arg| arg == "--fuwa-background") {
        std::process::exit(fuwa_cards_lib::run_background());
    }
    fuwa_cards_lib::run()
}
