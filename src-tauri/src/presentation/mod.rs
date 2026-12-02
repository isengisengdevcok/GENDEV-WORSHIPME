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
        let _ = existing.unminimize();
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    // Determine whether we have an external (non-primary) monitor to project onto.
    // On single-monitor PCs (or when targeting the primary monitor), open a normal
    // decorated, resizable 1280x720 window so the user is NEVER trapped behind a
    // borderless fullscreen window covering the operator console.
    let mut target_rect: Option<(f64, f64, f64, f64)> = None;
    let mut use_borderless_fullscreen = false;

    if let Some(main_win) = app.get_webview_window("main") {
        if let Ok(monitors) = main_win.available_monitors() {
            if monitors.len() > 1 {
                let primary_pos = main_win
                    .primary_monitor()
                    .ok()
                    .flatten()
                    .map(|p| (p.position().x, p.position().y));

                let requested_idx = monitor_id
                    .strip_prefix("display-")
                    .and_then(|s| s.parse::<usize>().ok())
                    .map(|n| n.saturating_sub(1))
                    .unwrap_or(1);

                // Prefer the requested monitor if it is external; otherwise pick the first non-primary monitor.
                let candidate = monitors
                    .get(requested_idx)
                    .filter(|m| {
                        primary_pos
                            .map(|(px, py)| m.position().x != px || m.position().y != py)
                            .unwrap_or(requested_idx > 0)
                    })
                    .or_else(|| {
                        monitors.iter().find(|m| {
                            primary_pos
                                .map(|(px, py)| m.position().x != px || m.position().y != py)
                                .unwrap_or(false)
                        })
                    });

                if let Some(ext_mon) = candidate {
                    let pos = ext_mon.position();
                    let size = ext_mon.size();
                    target_rect = Some((
                        pos.x as f64,
                        pos.y as f64,
                        size.width as f64,
                        size.height as f64,
                    ));
                    use_borderless_fullscreen = label == "projector";
                }
            }
        }
    }

    // CRITICAL for Tauri v2 on Windows:
    // Use WebviewUrl::App("index.html".into()) WITHOUT a query string (query strings inside
    // PathBuf get percent-encoded into `index.html%3Fview=...` on Windows, producing a blank white 404).
    // Pass the view mode via initialization_script before any JS module runs.
    let init_script = format!(
        "window.__WORSHIPME_VIEW__ = '{}'; document.documentElement.style.backgroundColor = '#000000';",
        label
    );

    let mut builder = WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .title(if label == "stage" {
            "GENDEV WORSHIPME — Stage Display"
        } else {
            "GENDEV WORSHIPME — Proyektor Output"
        })
        .initialization_script(&init_script)
        .decorations(!use_borderless_fullscreen)
        .resizable(true)
        .always_on_top(false)
        .fullscreen(use_borderless_fullscreen)
        .visible(true);

    if let Some((x, y, w, h)) = target_rect {
        builder = builder.position(x, y).inner_size(w, h);
    } else {
        builder = builder.inner_size(1280.0, 720.0).center();
    }

    builder.build().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn close_output_window(app: &AppHandle, kind: &str) -> Result<(), String> {
    let label = if kind == "stage" { "stage" } else { "projector" };
    if let Some(win) = app.get_webview_window(label) {
        let _ = win.set_fullscreen(false);
        let _ = win.set_always_on_top(false);
        if win.destroy().is_err() {
            win.close().map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

pub fn set_output_fullscreen(app: &AppHandle, kind: &str, fullscreen: bool) -> Result<bool, String> {
    let label = if kind == "stage" { "stage" } else { "projector" };
    if let Some(win) = app.get_webview_window(label) {
        win.set_fullscreen(fullscreen).map_err(|e| e.to_string())?;
        let _ = win.set_decorations(!fullscreen);
        return Ok(fullscreen);
    }
    Ok(false)
}

pub fn is_output_fullscreen(app: &AppHandle, kind: &str) -> Result<bool, String> {
    let label = if kind == "stage" { "stage" } else { "projector" };
    if let Some(win) = app.get_webview_window(label) {
        return win.is_fullscreen().map_err(|e| e.to_string());
    }
    Ok(false)
}

pub fn is_output_window_open(app: &AppHandle, kind: &str) -> bool {
    let label = if kind == "stage" { "stage" } else { "projector" };
    app.get_webview_window(label).is_some()
}
