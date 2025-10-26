use tauri::{Manager, LogicalPosition};

#[tauri::command]
fn set_window_position(window: tauri::Window, x: f64, y: f64) {
    window.set_position(LogicalPosition::new(x, y)).unwrap();
}

#[tauri::command]
fn set_window_opacity(_window: tauri::Window, _opacity: f64) {
    // Opacity is not directly available in Tauri 2.0, but we can use transparency
    // This would need platform-specific implementation
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            set_window_position,
            set_window_opacity
        ])
        .setup(|app| {
            let window = app.get_webview_window("main").unwrap();

            // Position window at bottom-left of screen
            // We'll use JavaScript to get actual screen dimensions
            window.set_position(LogicalPosition::new(20.0, 500.0)).unwrap();

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}