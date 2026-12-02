use tauri::{AppHandle, Manager};
use crate::presentation::{self, MonitorInfo};
use crate::security;

#[tauri::command]
pub fn list_monitors(app: AppHandle) -> Result<Vec<MonitorInfo>, String> {
    presentation::enumerate_monitors(&app)
}

#[tauri::command]
pub fn open_output_window(app: AppHandle, kind: String, monitor_id: String) -> Result<(), String> {
    presentation::open_clean_output_window(&app, &kind, &monitor_id)
}

#[tauri::command]
pub fn close_output_window(app: AppHandle, kind: String) -> Result<(), String> {
    presentation::close_output_window(&app, &kind)
}

#[tauri::command]
pub fn set_output_fullscreen(app: AppHandle, kind: String, fullscreen: bool) -> Result<bool, String> {
    presentation::set_output_fullscreen(&app, &kind, fullscreen)
}

#[tauri::command]
pub fn is_output_fullscreen(app: AppHandle, kind: String) -> Result<bool, String> {
    presentation::is_output_fullscreen(&app, &kind)
}

#[tauri::command]
pub fn is_output_window_open(app: AppHandle, kind: String) -> bool {
    presentation::is_output_window_open(&app, &kind)
}

#[tauri::command]
pub fn get_app_data_dir(app: AppHandle) -> Result<String, String> {
    app.path()
        .app_data_dir()
        .map(|p| p.to_string_lossy().to_string())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn store_secret(key_name: String, secret_value: String) -> Result<(), String> {
    security::save_keyring_secret(&key_name, &secret_value)
}

#[tauri::command]
pub fn read_secret(key_name: String) -> Result<Option<String>, String> {
    security::get_keyring_secret(&key_name)
}
