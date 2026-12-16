use crate::java::detect_java_installations;
use crate::models::{LauncherSettings, Profile};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub fn write_atomic(path: &Path, content: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create directory {}: {e}", parent.display()))?;
    }
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("file");
    let tmp_path = path.with_file_name(format!("{file_name}.{}.tmp", Uuid::new_v4().simple()));
    if let Err(e) = fs::write(&tmp_path, content) {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("Failed to write {}: {e}", tmp_path.display()));
    }
    #[cfg(target_os = "windows")]
    if path.exists() {
        let _ = fs::remove_file(path);
    }
    if let Err(e) = fs::rename(&tmp_path, path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("Failed to rename {} to {}: {e}", tmp_path.display(), path.display()));
    }
    Ok(())
}

pub fn default_data_dir() -> PathBuf {
    if let Some(base) = dirs::data_dir() {
        base.join("CampfireLauncher")
    } else {
        PathBuf::from(".campfire-launcher")
    }
}

pub fn config_dir() -> PathBuf {
    let dir = default_data_dir();
    let _ = fs::create_dir_all(&dir);
    dir
}

fn settings_path() -> PathBuf {
    config_dir().join("settings.json")
}

fn profiles_path() -> PathBuf {
    config_dir().join("profiles.json")
}

pub fn load_settings() -> LauncherSettings {
    let path = settings_path();
    if let Ok(content) = fs::read_to_string(&path) {
        if let Ok(mut settings) = serde_json::from_str::<LauncherSettings>(&content) {
            if settings.data_dir.trim().is_empty() {
                settings.data_dir = default_data_dir().to_string_lossy().to_string();
            }
            if settings.java_path.trim().is_empty() {
                if let Some(j) = detect_java_installations().into_iter().next() {
                    settings.java_path = j.path;
                }
            }
            return settings;
        }
    }

    let auto_java = detect_java_installations()
        .into_iter()
        .next()
        .map(|j| j.path)
        .unwrap_or_else(|| "java".to_string());

    let defaults = LauncherSettings {
        username: "Player".to_string(),
        ram_mb: 4096,
        java_path: auto_java,
        theme: "dark".to_string(),
        data_dir: default_data_dir().to_string_lossy().to_string(),
        close_on_launch: false,
        window_width: 1280,
        window_height: 720,
        fullscreen: false,
        custom_jvm_args: String::new(),
        download_concurrency: 16,
        open_console_on_launch: false,
    };
    let _ = save_settings(&defaults);
    defaults
}

pub fn save_settings(settings: &LauncherSettings) -> Result<(), String> {
    let path = settings_path();
    let json = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Failed to serialize settings: {e}"))?;
    write_atomic(&path, json.as_bytes())
}

pub fn load_profiles() -> Vec<Profile> {
    let path = profiles_path();
    if let Ok(content) = fs::read_to_string(&path) {
        if let Ok(profiles) = serde_json::from_str::<Vec<Profile>>(&content) {
            return profiles;
        }
    }
    Vec::new()
}

pub fn save_profiles(profiles: &[Profile]) -> Result<(), String> {
    let path = profiles_path();
    let json = serde_json::to_string_pretty(profiles)
        .map_err(|e| format!("Failed to serialize profiles: {e}"))?;
    write_atomic(&path, json.as_bytes())
}

pub fn instance_dir(data_dir: &Path, profile_id: &str) -> PathBuf {
    data_dir.join("instances").join(profile_id)
}

pub fn mods_dir(data_dir: &Path, profile_id: &str) -> PathBuf {
    instance_dir(data_dir, profile_id).join("mods")
}
