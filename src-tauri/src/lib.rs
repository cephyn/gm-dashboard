mod storage;

use storage::{AppDocument, LoadOutcome};
use tauri::Manager;

#[tauri::command]
fn load_app_data(app: tauri::AppHandle) -> Result<LoadOutcome, String> {
    let path = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("app-data.json");
    Ok(storage::load_from_path(&path))
}

#[tauri::command]
fn save_app_data(app: tauri::AppHandle, document: AppDocument) -> Result<(), String> {
    let path = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("app-data.json");
    storage::save_to_path(&path, &document)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![load_app_data, save_app_data])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
