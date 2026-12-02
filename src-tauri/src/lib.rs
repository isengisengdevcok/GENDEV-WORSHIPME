pub mod ai;
pub mod bible;
pub mod commands;
pub mod database;
pub mod lyrics;
pub mod media;
pub mod presentation;
pub mod remote;
pub mod security;
pub mod voice;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let conn_result = app
                .path()
                .app_data_dir()
                .map_err(|e| Box::new(e) as Box<dyn std::error::Error>)
                .and_then(|app_dir| {
                    std::fs::create_dir_all(&app_dir)?;
                    let db_path = app_dir.join("worshipme.db");
                    database::init_database(&db_path)
                });

            match conn_result {
                Ok(conn) => {
                    app.manage(database::DbState(std::sync::Mutex::new(conn)));
                }
                Err(err) => {
                    eprintln!("Warning: disk SQLite init failed ({err}); falling back to in-memory SQLite.");
                    if let Ok(mem_conn) = rusqlite::Connection::open_in_memory() {
                        app.manage(database::DbState(std::sync::Mutex::new(mem_conn)));
                    }
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { .. } = event {
                    let app = window.app_handle();
                    let _ = presentation::close_output_window(app, "projector");
                    let _ = presentation::close_output_window(app, "stage");
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_monitors,
            commands::open_output_window,
            commands::close_output_window,
            commands::set_output_fullscreen,
            commands::is_output_fullscreen,
            commands::is_output_window_open,
            commands::get_app_data_dir,
            commands::store_secret,
            commands::read_secret,
        ])
        .run(tauri::generate_context!())
        .expect("error while running GENDEV WORSHIPME desktop application");
}
