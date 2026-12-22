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
    // Sync data to disk before replacing target
    if let Ok(file) = fs::OpenOptions::new().read(true).open(&tmp_path) {
        let _ = file.sync_all();
    }
    #[cfg(target_os = "windows")]
    {
        if path.exists() {
            let bak_path = path.with_file_name(format!("{file_name}.bak"));
            let _ = fs::remove_file(&bak_path);
            if let Err(e) = fs::rename(path, &bak_path) {
                let _ = fs::remove_file(&tmp_path);
                return Err(format!(
                    "Failed to backup existing {} before replace: {e}",
                    path.display()
                ));
            }
            if let Err(e) = fs::rename(&tmp_path, path) {
                // Roll back backup if replacing failed
                let _ = fs::rename(&bak_path, path);
                let _ = fs::remove_file(&tmp_path);
                return Err(format!(
                    "Failed to rename {} to {}: {e}",
                    tmp_path.display(),
                    path.display()
                ));
            }
            let _ = fs::remove_file(&bak_path);
            return Ok(());
        }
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

fn backup_corrupt_file(path: &Path) {
    if path.exists() {
        let bak = path.with_file_name(format!(
            "{}.corrupt.{}.bak",
            path.file_name().and_then(|n| n.to_str()).unwrap_or("config"),
            chrono::Local::now().format("%Y%m%d%H%M%S")
        ));
        let _ = fs::copy(path, bak);
    }
}

pub fn load_settings() -> LauncherSettings {
    let path = settings_path();
    if let Ok(content) = fs::read_to_string(&path) {
        match serde_json::from_str::<LauncherSettings>(&content) {
            Ok(mut settings) => {
                if settings.data_dir.trim().is_empty() {
                    settings.data_dir = default_data_dir().to_string_lossy().to_string();
                }
                return settings;
            }
            Err(_) => {
                backup_corrupt_file(&path);
            }
        }
    }

    let defaults = LauncherSettings {
        username: "Player".to_string(),
        ram_mb: 4096,
        java_path: String::new(),
        theme: "dark".to_string(),
        data_dir: default_data_dir().to_string_lossy().to_string(),
        close_on_launch: false,
        window_width: 1280,
        window_height: 720,
        fullscreen: false,
        custom_jvm_args: String::new(),
        download_concurrency: 24,
        open_console_on_launch: false,
        onboarding_completed: false,
        auto_select_java: true,
        language: "auto".to_string(),
        strict_hash_verification: true,
        reduced_motion: false,
        ember_intensity: "normal".to_string(),
        auto_backup_on_launch: false,
    };
    let _ = save_settings(&defaults);
    defaults
}

pub fn cache_dir() -> PathBuf {
    config_dir().join("cache")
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
        match serde_json::from_str::<Vec<Profile>>(&content) {
            Ok(profiles) => return profiles,
            Err(_) => {
                backup_corrupt_file(&path);
            }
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

pub fn sanitize_folder_name(name: &str) -> String {
    let mut cleaned = String::with_capacity(name.len());
    for ch in name.trim().chars() {
        let forbidden = matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
            || ch.is_control();
        if forbidden {
            cleaned.push('-');
        } else {
            cleaned.push(ch);
        }
    }
    let cleaned = cleaned
        .trim()
        .trim_end_matches(|c| c == '.' || c == ' ')
        .trim_start_matches('.')
        .trim()
        .to_string();

    if cleaned.is_empty() {
        return "instance".to_string();
    }

    // Check stem before first '.' so names like "CON.txt" or "NUL.foo" are also caught
    let stem = cleaned.split('.').next().unwrap_or(&cleaned);
    let upper = stem.trim().to_ascii_uppercase();
    let is_reserved = matches!(
        upper.as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    );
    if is_reserved {
        format!("{cleaned}-instance")
    } else {
        cleaned
    }
}

pub fn profile_folder_key(profile: &Profile) -> &str {
    profile
        .folder_name
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(&profile.id)
}

pub fn unique_instance_folder_name(
    data_dir: &Path,
    desired_name: &str,
    existing_profiles: &[Profile],
) -> String {
    let base = sanitize_folder_name(desired_name);
    let instances_root = data_dir.join("instances");

    let is_taken = |candidate: &str| -> bool {
        let lower = candidate.to_lowercase();
        if existing_profiles
            .iter()
            .any(|p| profile_folder_key(p).to_lowercase() == lower)
        {
            return true;
        }
        instances_root.join(candidate).exists()
    };

    if !is_taken(&base) {
        return base;
    }

    for i in 2..1000 {
        let candidate = format!("{base} ({i})");
        if !is_taken(&candidate) {
            return candidate;
        }
    }

    format!("{base}-{}", &Uuid::new_v4().simple().to_string()[..6])
}

/// Migrates legacy profiles (whose folders were named by UUID) to human-readable folder names.
pub fn migrate_profile_folders(data_dir: &Path, profiles: &mut [Profile]) -> bool {
    let mut changed = false;
    for i in 0..profiles.len() {
        let needs_migration = profiles[i]
            .folder_name
            .as_deref()
            .map(|s| s.trim().is_empty())
            .unwrap_or(true);
        if !needs_migration {
            continue;
        }

        let old_id = profiles[i].id.clone();
        let desired_name = profiles[i].name.clone();

        // Collect all other profiles to avoid name collisions
        let others: Vec<Profile> = profiles
            .iter()
            .enumerate()
            .filter(|(idx, _)| *idx != i)
            .map(|(_, p)| p.clone())
            .collect();

        let new_folder = unique_instance_folder_name(data_dir, &desired_name, &others);
        let old_path = instance_dir(data_dir, &old_id);
        let new_path = instance_dir(data_dir, &new_folder);

        if old_path.exists() {
            if old_path == new_path {
                profiles[i].folder_name = Some(new_folder);
                changed = true;
            } else if !new_path.exists() {
                if fs::rename(&old_path, &new_path).is_ok() {
                    profiles[i].folder_name = Some(new_folder);
                    changed = true;
                }
            }
        } else {
            profiles[i].folder_name = Some(new_folder);
            changed = true;
        }
    }
    changed
}

pub fn instance_dir(data_dir: &Path, folder_key: &str) -> PathBuf {
    data_dir.join("instances").join(folder_key)
}

pub fn mods_dir(data_dir: &Path, folder_key: &str) -> PathBuf {
    instance_dir(data_dir, folder_key).join("mods")
}
