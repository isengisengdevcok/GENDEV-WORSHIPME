use serde::Serialize;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub id: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub is_primary: bool,
}

pub fn enumerate_monitors(app: &AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let main_win = app
        .get_webview_window("main")
        .ok_or_else(|| "Operator window not found".to_string())?;
    let monitors = main_win.available_monitors().map_err(|e| e.to_string())?;
    let primary = main_win.primary_monitor().ok().flatten();

    Ok(monitors
        .into_iter()
        .enumerate()
        .map(|(idx, m)| {
            let size = m.size();
            let name = m
                .name()
                .cloned()
                .unwrap_or_else(|| format!("Display {}", idx + 1));
            let is_primary = primary
                .as_ref()
                .and_then(|p| p.name())
                .map(|pn| pn == &name)
                .unwrap_or(idx == 0);
            MonitorInfo {
                id: format!("display-{}", idx + 1),
                name,
                width: size.width,
                height: size.height,
                is_primary,
            }
        })
        .collect())
}

pub fn open_clean_output_window(
    app: &AppHandle,
    kind: &str,
    monitor_id: &str,
) -> Result<(), String> {
    let label = match kind {
        "stage" => "stage",
        _ => "projector",
    };

    if let Some(existing) = app.get_webview_window(label) {
        existing.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }

    let url_str = if label == "stage" {
        "index.html?view=stage"
    } else {
        "index.html?view=projector"
    };

    let mut builder = WebviewWindowBuilder::new(app, label, WebviewUrl::App(url_str.into()))
        .title(if label == "stage" {
            "GENDEV WORSHIPME — Stage Display"
        } else {
            "GENDEV WORSHIPME — Projector Output"
        })
        .decorations(false)
        .always_on_top(label == "projector")
        .fullscreen(label == "projector");

    if let Some(main_win) = app.get_webview_window("main") {
        if let Ok(monitors) = main_win.available_monitors() {
            let idx = monitor_id
                .strip_prefix("display-")
                .and_then(|s| s.parse::<usize>().ok())
                .map(|n| n.saturating_sub(1))
                .unwrap_or(1);
            if let Some(target_mon) = monitors.get(idx).or_else(|| monitors.last()) {
                let pos = target_mon.position();
                let size = target_mon.size();
                builder = builder
                    .position(pos.x as f64, pos.y as f64)
                    .inner_size(size.width as f64, size.height as f64);
            }
        }
    }

    builder.build().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn close_output_window(app: &AppHandle, kind: &str) -> Result<(), String> {
    let label = if kind == "stage" { "stage" } else { "projector" };
    if let Some(win) = app.get_webview_window(label) {
        win.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}
