use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

const MAX_RECIPE_META_BYTES: u64 = 2 * 1024 * 1024;

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageConfig {
    #[serde(default)]
    pub storage_path: String,
    #[serde(default)]
    pub previous_storage_path: Option<String>,
    #[serde(default)]
    pub location_history: Vec<LocationHistoryEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocationHistoryEntry {
    pub path: String,
    pub last_used_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub recipe_count: Option<usize>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageFileEntry {
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub updated_at: String,
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub recipe_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub recipe_title: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageInfoPayload {
    pub ok: bool,
    pub platform: &'static str,
    pub storage_path: String,
    pub can_open_system_folder: bool,
    pub can_choose_folder: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub previous_storage_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub previous_file_count: Option<usize>,
    pub files: Vec<StorageFileEntry>,
    pub location_history: Vec<LocationHistoryEntry>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DialogFilter {
    pub name: String,
    pub extensions: Vec<String>,
}

pub fn sanitize_filename(raw_name: &str) -> String {
    let cleaned: String = raw_name
        .replace(['/', '\\'], "_")
        .replace("..", "")
        .chars()
        .map(|ch| {
            if ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '|' | '?' | '*') {
                '_'
            } else {
                ch
            }
        })
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() || trimmed == "." {
        String::new()
    } else {
        trimmed.to_string()
    }
}

pub fn classify_file(filename: &str) -> &'static str {
    let lower = filename.to_ascii_lowercase();
    if lower == "library-metadata.json" {
        "metadata"
    } else if lower.ends_with(".recipe.json") || lower.ends_with(".json") || lower.ends_with(".jsonld") {
        "recipe"
    } else if lower.ends_with(".zip") || lower.ends_with(".paprikarecipes") {
        "archive"
    } else if lower.ends_with(".txt") || lower.ends_with(".md") {
        "text"
    } else {
        "other"
    }
}

pub fn resolve_data_dir(override_dir: Option<&Path>) -> PathBuf {
    if let Some(dir) = override_dir {
        let _ = fs::create_dir_all(dir);
        return dir.to_path_buf();
    }
    let base = env::var_os("LOCALAPPDATA")
        .or_else(|| env::var_os("XDG_DATA_HOME"))
        .map(PathBuf::from)
        .unwrap_or_else(|| user_home_dir().join(".local").join("share"));
    let target = base.join("OpenRecipeBook");
    let _ = fs::create_dir_all(&target);
    target
}

pub fn user_home_dir() -> PathBuf {
    env::var_os("USERPROFILE")
        .or_else(|| env::var_os("HOME"))
        .map(PathBuf::from)
        .unwrap_or_else(env::temp_dir)
}

fn config_path(data_dir: &Path) -> PathBuf {
    data_dir.join("storage-config.json")
}

pub fn read_storage_config(data_dir: &Path) -> StorageConfig {
    let cfg = config_path(data_dir);
    let Ok(raw) = fs::read_to_string(cfg) else {
        return StorageConfig::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

pub fn save_storage_config(
    data_dir: &Path,
    next_dir: &Path,
    prev_dir: Option<&Path>,
    recipe_count: Option<usize>,
) {
    let _ = fs::create_dir_all(next_dir);
    let mut cfg = read_storage_config(data_dir);
    let next_str = next_dir.to_string_lossy().into_owned();
    cfg.storage_path = next_str.clone();
    cfg.previous_storage_path = prev_dir.and_then(|prev| {
        if prev == next_dir {
            None
        } else {
            Some(prev.to_string_lossy().into_owned())
        }
    });
    let timestamp = current_unix_timestamp();
    cfg.location_history.retain(|entry| entry.path != next_str);
    cfg.location_history.insert(
        0,
        LocationHistoryEntry {
            path: next_str,
            last_used_at: timestamp,
            recipe_count,
        },
    );
    cfg.location_history.truncate(20);
    if let Ok(serialized) = serde_json::to_string_pretty(&cfg) {
        let _ = fs::write(config_path(data_dir), serialized);
    }
}

pub fn ensure_recipes_dir(data_dir: &Path) -> PathBuf {
    let cfg = read_storage_config(data_dir);
    let trimmed = cfg.storage_path.trim();
    let dir = if !trimmed.is_empty() {
        PathBuf::from(trimmed)
    } else {
        user_home_dir().join("Documents").join("OpenRecipeBook").join("recipes")
    };
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn resolve_safe_recipe_child(recipes_dir: &Path, raw_name: &str) -> Option<PathBuf> {
    let safe_name = sanitize_filename(raw_name);
    if safe_name.is_empty() {
        return None;
    }
    let candidate = recipes_dir.join(&safe_name);
    if candidate.parent() != Some(recipes_dir) {
        return None;
    }
    Some(candidate)
}

fn current_unix_timestamp() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("{secs}")
}

fn extract_recipe_meta(path: &Path) -> (Option<String>, Option<String>) {
    let Ok(meta) = fs::metadata(path) else {
        return (None, None);
    };
    if meta.len() > MAX_RECIPE_META_BYTES {
        return (None, None);
    }
    let Ok(text) = fs::read_to_string(path) else {
        return (None, None);
    };
    let Ok(val) = serde_json::from_str::<Value>(&text) else {
        return (None, None);
    };
    if val.get("format").and_then(Value::as_str) == Some("openrecipebook-recipe") {
        if let Some(rec) = val.get("recipe") {
            let id = rec.get("id").and_then(Value::as_str).map(ToString::to_string);
            let title = rec.get("title").and_then(Value::as_str).map(ToString::to_string);
            return (id, title);
        }
    }
    let id = val.get("id").and_then(Value::as_str).map(ToString::to_string);
    let title = val
        .get("title")
        .or_else(|| val.get("name"))
        .and_then(Value::as_str)
        .map(ToString::to_string);
    (id, title)
}

pub fn build_storage_info(data_dir: &Path) -> StorageInfoPayload {
    let recipes_dir = ensure_recipes_dir(data_dir);
    let cfg = read_storage_config(data_dir);
    let mut entries = Vec::new();

    if let Ok(read_dir) = fs::read_dir(&recipes_dir) {
        for item in read_dir.flatten() {
            let path = item.path();
            if !path.is_file() {
                continue;
            }
            let name = item.file_name().to_string_lossy().into_owned();
            let kind = classify_file(&name);
            let meta = item.metadata().ok();
            let size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let updated_secs = meta
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            let (recipe_id, recipe_title) = if kind == "recipe" {
                extract_recipe_meta(&path)
            } else {
                (None, None)
            };
            entries.push((
                updated_secs,
                StorageFileEntry {
                    name,
                    path: path.to_string_lossy().into_owned(),
                    size_bytes,
                    updated_at: updated_secs.to_string(),
                    kind: kind.to_string(),
                    recipe_id,
                    recipe_title,
                },
            ));
        }
    }

    entries.sort_by(|a, b| b.0.cmp(&a.0));
    let files: Vec<StorageFileEntry> = entries.into_iter().map(|(_, entry)| entry).collect();

    let (previous_storage_path, previous_file_count) = cfg
        .previous_storage_path
        .as_deref()
        .map(PathBuf::from)
        .filter(|prev| prev.is_dir() && prev != &recipes_dir)
        .map(|prev| {
            let count = fs::read_dir(&prev)
                .map(|rd| rd.flatten().filter(|e| e.path().is_file()).count())
                .unwrap_or(0);
            (Some(prev.to_string_lossy().into_owned()), Some(count))
        })
        .unwrap_or((None, None));

    StorageInfoPayload {
        ok: true,
        platform: "desktop",
        storage_path: recipes_dir.to_string_lossy().into_owned(),
        can_open_system_folder: true,
        can_choose_folder: true,
        previous_storage_path,
        previous_file_count,
        files,
        location_history: cfg.location_history,
        error: None,
    }
}

pub fn open_folder_in_os(target: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let mut cmd = Command::new("explorer.exe");
    #[cfg(target_os = "macos")]
    let mut cmd = Command::new("open");
    #[cfg(all(unix, not(target_os = "macos")))]
    let mut cmd = Command::new("xdg-open");

    cmd.arg(target);
    cmd.spawn()
        .map(|_| ())
        .map_err(|err| format!("Failed opening storage folder: {err}"))
}

pub fn choose_storage_folder_impl(data_dir: &Path, target_path: Option<String>) -> Value {
    let current_dir = ensure_recipes_dir(data_dir);
    let chosen_opt = target_path
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .or_else(|| {
            rfd::FileDialog::new()
                .set_title("Choose Recipe Save Location")
                .set_directory(&current_dir)
                .pick_folder()
        });

    let Some(next_dir) = chosen_opt else {
        return json!({ "ok": false, "canceled": true });
    };
    if let Err(err) = fs::create_dir_all(&next_dir) {
        return json!({ "ok": false, "error": err.to_string() });
    }
    let prev_count = fs::read_dir(&current_dir)
        .map(|rd| rd.flatten().filter(|e| e.path().is_file()).count())
        .unwrap_or(0);
    let recipe_count = fs::read_dir(&next_dir)
        .map(|rd| rd.flatten().filter(|e| e.path().is_file()).count())
        .ok();
    save_storage_config(data_dir, &next_dir, Some(&current_dir), recipe_count);

    let mut payload = json!({
        "ok": true,
        "storagePath": next_dir.to_string_lossy().into_owned(),
    });
    if next_dir != current_dir {
        payload["previousStoragePath"] = Value::String(current_dir.to_string_lossy().into_owned());
        payload["previousFileCount"] = Value::from(prev_count);
    }
    payload
}

pub fn transfer_files_impl(data_dir: &Path, remove_source: bool, from_path: Option<String>) -> Value {
    let active_dir = ensure_recipes_dir(data_dir);
    let cfg = read_storage_config(data_dir);
    let from_dir = from_path
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or(cfg.previous_storage_path)
        .map(PathBuf::from);

    let Some(src) = from_dir.filter(|p| p.is_dir() && p != &active_dir) else {
        save_storage_config(data_dir, &active_dir, None, None);
        return json!({
            "ok": true,
            "transferredCount": 0,
            "skippedCount": 0,
            "toPath": active_dir.to_string_lossy().into_owned(),
        });
    };

    let mut transferred = 0usize;
    let mut skipped = 0usize;
    if let Ok(entries) = fs::read_dir(&src) {
        for item in entries.flatten() {
            let src_path = item.path();
            if !src_path.is_file() {
                skipped += 1;
                continue;
            }
            let Some(dest) = resolve_safe_recipe_child(&active_dir, &item.file_name().to_string_lossy()) else {
                skipped += 1;
                continue;
            };
            if fs::copy(&src_path, &dest).is_ok() {
                transferred += 1;
                if remove_source {
                    let _ = fs::remove_file(&src_path);
                }
            } else {
                skipped += 1;
            }
        }
    }

    save_storage_config(data_dir, &active_dir, None, Some(transferred));
    json!({
        "ok": true,
        "transferredCount": transferred,
        "skippedCount": skipped,
        "fromPath": src.to_string_lossy().into_owned(),
        "toPath": active_dir.to_string_lossy().into_owned(),
    })
}

pub fn pick_and_add_files_impl() -> Value {
    let picked = rfd::FileDialog::new()
        .set_title("Add Recipe or Backup Files")
        .add_filter("Recipes & Backups", &["json", "recipe.json", "zip", "paprikarecipes", "txt", "md", "jsonld"])
        .pick_files();

    let Some(paths) = picked else {
        return json!({ "ok": false, "canceled": true });
    };

    let mut files = Vec::new();
    for path in paths {
        let Ok(bytes) = fs::read(&path) else {
            continue;
        };
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "recipe.json".to_string());
        files.push(json!({
            "name": name,
            "sizeBytes": bytes.len(),
            "contentBase64": BASE64_STANDARD.encode(bytes),
        }));
    }
    json!({ "ok": true, "files": files })
}

pub fn save_export_file_impl(
    default_name: &str,
    base64_data: &str,
    filters: Option<Vec<DialogFilter>>,
) -> Value {
    let safe_default = sanitize_filename(default_name);
    let mut dialog = rfd::FileDialog::new()
        .set_title("Save Export File")
        .set_file_name(if safe_default.is_empty() { "export.dat" } else { &safe_default });
    if let Some(items) = filters {
        for filter in items {
            let exts: Vec<&str> = filter.extensions.iter().map(String::as_str).collect();
            if !exts.is_empty() {
                dialog = dialog.add_filter(&filter.name, &exts);
            }
        }
    }
    let Some(target) = dialog.save_file() else {
        return json!({ "ok": false, "canceled": true });
    };
    let bytes = match BASE64_STANDARD.decode(base64_data) {
        Ok(b) => b,
        Err(err) => return json!({ "ok": false, "error": err.to_string() }),
    };
    match fs::write(&target, bytes) {
        Ok(()) => json!({ "ok": true, "savedPath": target.to_string_lossy().into_owned() }),
        Err(err) => json!({ "ok": false, "error": err.to_string() }),
    }
}

pub fn save_file_dialog_impl(default_name: Option<String>, filters: Option<Vec<DialogFilter>>) -> Option<String> {
    let mut dialog = rfd::FileDialog::new().set_title("Save File");
    if let Some(name) = default_name {
        let safe = sanitize_filename(&name);
        if !safe.is_empty() {
            dialog = dialog.set_file_name(&safe);
        }
    }
    if let Some(items) = filters {
        for filter in items {
            let exts: Vec<&str> = filter.extensions.iter().map(String::as_str).collect();
            if !exts.is_empty() {
                dialog = dialog.add_filter(&filter.name, &exts);
            }
        }
    }
    dialog.save_file().map(|p| p.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_traversal_paths() {
        assert_eq!(sanitize_filename("../../secret.json"), "__secret.json");
        assert_eq!(sanitize_filename(".."), "");
    }

    #[test]
    fn child_resolution_blocks_empty_and_escape() {
        let base = env::temp_dir().join("orb_test_child_check");
        assert!(resolve_safe_recipe_child(&base, "").is_none());
        assert!(resolve_safe_recipe_child(&base, "..").is_none());
        let valid = resolve_safe_recipe_child(&base, "soup__1.recipe.json");
        assert!(valid.is_some());
    }
}
