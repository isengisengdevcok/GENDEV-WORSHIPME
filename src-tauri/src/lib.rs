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
            let app_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&app_dir)?;
            let db_path = app_dir.join("worshipme.db");
            let conn = database::init_database(&db_path)?;
            app.manage(database::DbState(std::sync::Mutex::new(conn)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_monitors,
            commands::open_output_window,
            commands::close_output_window,
            commands::get_app_data_dir,
            commands::store_secret,
            commands::read_secret,
        ])
        .run(tauri::generate_context!())
        .expect("error while running GENDEV WORSHIPME desktop application");
}
