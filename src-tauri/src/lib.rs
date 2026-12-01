pub mod commands;

use commands::shell::get_shell_info;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_shell_info])
        .run(tauri::generate_context!())
        .expect("error while running praesidium application");
}
