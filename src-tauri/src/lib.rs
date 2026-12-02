pub mod brainstorm;
pub mod commands;
pub mod error;
pub mod export;
pub mod notes;
pub mod search;
pub mod watcher;
pub mod wikilinks;
pub mod workspace;

use commands::brainstorm::{
    load_brainstorm, promote_brainstorm_card, recover_brainstorm, save_brainstorm,
};
use commands::export::{export_subject, pick_export_destination, preview_subject_export};
use commands::notes::{create_note, read_note, write_note};
use commands::search::{revalidate_search_target, search_workspace};
use commands::shell::get_shell_info;
use commands::watcher::{get_watcher_status, restart_watcher};
use commands::workspace::{refresh_workspace, scan_workspace, select_workspace};
use watcher::service::WatcherState;
use workspace::models::WorkspaceState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(WorkspaceState::default())
        .manage(WatcherState::default())
        .invoke_handler(tauri::generate_handler![
            get_shell_info,
            select_workspace,
            scan_workspace,
            refresh_workspace,
            read_note,
            write_note,
            create_note,
            load_brainstorm,
            save_brainstorm,
            recover_brainstorm,
            promote_brainstorm_card,
            search_workspace,
            revalidate_search_target,
            preview_subject_export,
            pick_export_destination,
            export_subject,
            get_watcher_status,
            restart_watcher
        ])
        .run(tauri::generate_context!())
        .expect("error while running praesidium application");
}
