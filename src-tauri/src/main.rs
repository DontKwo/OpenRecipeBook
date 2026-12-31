#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod fetch;
mod storage;

use std::env;
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::time::Instant;

use adt_tauri_host::{acquire_single_instance, attach_parent_console_if_needed, HostCliOptions};
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use serde_json::{json, Value};
use tauri::State;

struct AppPaths {
    data_dir: PathBuf,
}

fn emit_stdout(msg: &str) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{msg}");
    let _ = out.flush();
}

fn emit_stderr(msg: &str) {
    let mut err = std::io::stderr().lock();
    let _ = writeln!(err, "{msg}");
    let _ = err.flush();
}

fn build_self_test_payload(elapsed_ms: f64) -> Value {
    let temp_probe = env::temp_dir().join("openrecipebook-selftest-probe");
    let data_dir = storage::resolve_data_dir(Some(&temp_probe));
    let info = storage::build_storage_info(&data_dir);
    let _ = fs::remove_dir_all(&temp_probe);
    let blocked_file = fetch::validate_public_url("file:///etc/hosts").is_err();
    json!({
        "ok": info.ok && blocked_file,
        "app": "OpenRecipeBook",
        "version": env!("CARGO_PKG_VERSION"),
        "engine": "tauri-v2 + webview",
        "frontendDist": "embedded",
        "ssrfBlocked": blocked_file,
        "startup_ms": (elapsed_ms * 10.0).round() / 10.0,
    })
}

fn run_self_test() -> i32 {
    let t0 = Instant::now();
    let payload = build_self_test_payload(t0.elapsed().as_secs_f64() * 1000.0);
    emit_stdout(&payload.to_string());
    if payload["ok"].as_bool() == Some(true) {
        0
    } else {
        1
    }
}

#[tauri::command]
fn get_storage_info(state: State<'_, AppPaths>) -> Value {
    serde_json::to_value(storage::build_storage_info(&state.data_dir)).unwrap_or_else(|err| json!({ "ok": false, "error": err.to_string() }))
}

#[tauri::command]
fn get_location_history(state: State<'_, AppPaths>) -> Vec<storage::LocationHistoryEntry> {
    storage::read_storage_config(&state.data_dir).location_history
}

#[tauri::command]
fn open_storage_folder(state: State<'_, AppPaths>) -> Value {
    let dir = storage::ensure_recipes_dir(&state.data_dir);
    match storage::open_folder_in_os(&dir) {
        Ok(()) => json!({ "ok": true, "storagePath": dir.to_string_lossy().into_owned(), "message": format!("Opened {}", dir.display()) }),
        Err(error) => json!({ "ok": false, "storagePath": dir.to_string_lossy().into_owned(), "error": error }),
    }
}

#[tauri::command]
fn choose_storage_folder(state: State<'_, AppPaths>, target_path: Option<String>) -> Value {
    storage::choose_storage_folder_impl(&state.data_dir, target_path)
}

#[tauri::command]
fn transfer_storage_files(state: State<'_, AppPaths>, remove_source: Option<bool>, from_path: Option<String>) -> Value {
    storage::transfer_files_impl(&state.data_dir, remove_source.unwrap_or(false), from_path)
}

#[tauri::command]
fn write_storage_file(state: State<'_, AppPaths>, filename: String, content: String) -> Value {
    let dir = storage::ensure_recipes_dir(&state.data_dir);
    let Some(target) = storage::resolve_safe_recipe_child(&dir, &filename) else {
        return json!({ "ok": false, "error": "Invalid filename" });
    };
    match fs::write(&target, content) {
        Ok(()) => json!({ "ok": true, "path": target.to_string_lossy().into_owned() }),
        Err(err) => json!({ "ok": false, "error": err.to_string() }),
    }
}

#[tauri::command]
fn write_storage_file_base64(state: State<'_, AppPaths>, filename: String, base64_data: String) -> Value {
    let dir = storage::ensure_recipes_dir(&state.data_dir);
    let Some(target) = storage::resolve_safe_recipe_child(&dir, &filename) else {
        return json!({ "ok": false, "error": "Invalid filename" });
    };
    let bytes = match BASE64_STANDARD.decode(base64_data) {
        Ok(b) => b,
        Err(err) => return json!({ "ok": false, "error": err.to_string() }),
    };
    match fs::write(&target, bytes) {
        Ok(()) => json!({ "ok": true, "path": target.to_string_lossy().into_owned() }),
        Err(err) => json!({ "ok": false, "error": err.to_string() }),
    }
}

#[tauri::command]
fn read_storage_file(state: State<'_, AppPaths>, filename: String) -> Value {
    let dir = storage::ensure_recipes_dir(&state.data_dir);
    let Some(target) = storage::resolve_safe_recipe_child(&dir, &filename) else {
        return json!({ "ok": false, "error": "Invalid filename" });
    };
    match fs::read_to_string(&target) {
        Ok(content) => json!({ "ok": true, "content": content }),
        Err(err) => json!({ "ok": false, "error": err.to_string() }),
    }
}

#[tauri::command]
fn delete_storage_file(state: State<'_, AppPaths>, filename: String) -> Value {
    let dir = storage::ensure_recipes_dir(&state.data_dir);
    if let Some(target) = storage::resolve_safe_recipe_child(&dir, &filename) {
        if target.is_file() {
            if let Err(err) = fs::remove_file(&target) {
                return json!({ "ok": false, "error": err.to_string() });
            }
        }
    }
    json!({ "ok": true })
}

#[tauri::command]
fn pick_and_add_files() -> Value {
    storage::pick_and_add_files_impl()
}

#[tauri::command]
fn save_export_file(default_name: String, base64_data: String, filters: Option<Vec<storage::DialogFilter>>) -> Value {
    storage::save_export_file_impl(&default_name, &base64_data, filters)
}

#[tauri::command]
fn save_file_dialog(default_name: Option<String>, filters: Option<Vec<storage::DialogFilter>>) -> Option<String> {
    storage::save_file_dialog_impl(default_name, filters)
}

#[tauri::command]
fn fetch_page(url: String) -> Value {
    serde_json::to_value(fetch::fetch_public_page(&url))
        .unwrap_or_else(|err| json!({ "ok": false, "error": err.to_string() }))
}

#[tauri::command]
async fn fetch_image(url: String) -> Value {
    match tauri::async_runtime::spawn_blocking(move || fetch::fetch_public_image(&url)).await {
        Ok(Ok((mime_type, bytes))) => json!({
            "ok": true, "mimeType": mime_type, "base64Data": BASE64_STANDARD.encode(bytes)
        }),
        Ok(Err(error)) => json!({ "ok": false, "error": error }),
        Err(error) => json!({ "ok": false, "error": error.to_string() }),
    }
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.iter().any(|arg| arg == "--help" || arg == "-h") {
        let mut opts = HostCliOptions::default();
        opts.show_help = true;
        attach_parent_console_if_needed(&opts);
        emit_stdout(
            "OpenRecipeBook Desktop (Tauri v2)\nUsage: OpenRecipeBook [--self-test] [--version] [--help]",
        );
        return;
    }
    if args.iter().any(|arg| arg == "--version" || arg == "-V") {
        let mut opts = HostCliOptions::default();
        opts.show_version = true;
        attach_parent_console_if_needed(&opts);
        emit_stdout(&format!("OpenRecipeBook {}", env!("CARGO_PKG_VERSION")));
        return;
    }
    if args.iter().any(|arg| arg == "--self-test" || arg == "--selftest") {
        let mut opts = HostCliOptions::default();
        opts.self_test = true;
        attach_parent_console_if_needed(&opts);
        std::process::exit(run_self_test());
    }

    let _instance = match acquire_single_instance("openrecipebook-desktop") {
        Ok(guard) => guard,
        Err(err) => {
            emit_stderr(&err.to_string());
            std::process::exit(1);
        }
    };

    let data_dir = storage::resolve_data_dir(None);
    let _ = storage::ensure_recipes_dir(&data_dir);

    tauri::Builder::default()
        .manage(AppPaths { data_dir })
        .invoke_handler(tauri::generate_handler![
            get_storage_info,
            get_location_history,
            open_storage_folder,
            choose_storage_folder,
            transfer_storage_files,
            write_storage_file,
            write_storage_file_base64,
            read_storage_file,
            delete_storage_file,
            pick_and_add_files,
            save_export_file,
            save_file_dialog,
            fetch_page,
            fetch_image,
        ])
        .setup(|app| {
            let win = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .title("OpenRecipeBook")
            .inner_size(1280.0, 840.0)
            .min_inner_size(760.0, 540.0)
            .build()?;
            drop(win.set_focus());
            Ok(())
        })
        .run(tauri::generate_context!())
        .unwrap_or_else(|err| {
            emit_stderr(&format!("Tauri runtime failed: {err}"));
            std::process::exit(1);
        });
}

#[cfg(test)]
mod tests {
    #[test]
    fn self_test_reports_ok_and_ssrf_guard() {
        let payload = super::build_self_test_payload(1.25);
        assert_eq!(payload["ok"], true);
        assert_eq!(payload["app"], "OpenRecipeBook");
        assert_eq!(payload["ssrfBlocked"], true);
    }
}
