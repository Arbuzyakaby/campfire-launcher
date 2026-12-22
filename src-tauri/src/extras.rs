use crate::config::{instance_dir, write_atomic};
use crate::models::{BackupInfo, ContentFileInfo, ScreenshotInfo, SystemInfo, WorldInfo};
use crate::security::{MAX_ZIP_ENTRIES, MAX_ZIP_TOTAL_BYTES};
use base64::Engine;
use chrono::{DateTime, Local};
use std::fs;
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

fn validate_single_name(name: &str) -> Result<(), String> {
    let mut comps = Path::new(name).components();
    match (comps.next(), comps.next()) {
        (Some(Component::Normal(_)), None) if !name.is_empty() && !name.contains("..") => Ok(()),
        _ => Err(format!("Invalid file or folder name: {name}")),
    }
}

fn dir_size_bytes(path: &Path) -> u64 {
    let mut total = 0u64;
    let Ok(entries) = fs::read_dir(path) else {
        return 0;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            total = total.saturating_add(dir_size_bytes(&p));
        } else if let Ok(meta) = entry.metadata() {
            total = total.saturating_add(meta.len());
        }
    }
    total
}

fn format_modified(meta: &fs::Metadata) -> Option<String> {
    let st = meta.modified().ok()?;
    let dt: DateTime<Local> = st.into();
    Some(dt.to_rfc3339())
}

pub fn get_system_info() -> SystemInfo {
    let total_ram_mb = detect_total_ram_mb().unwrap_or(8192);
    let recommended_ram_mb = if total_ram_mb >= 32768 {
        8192
    } else if total_ram_mb >= 16384 {
        6144
    } else if total_ram_mb >= 8192 {
        4096
    } else {
        2048
    };
    SystemInfo {
        total_ram_mb,
        recommended_ram_mb,
        os_name: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    }
}

fn detect_total_ram_mb() -> Option<u64> {
    #[cfg(target_os = "linux")]
    {
        let content = fs::read_to_string("/proc/meminfo").ok()?;
        for line in content.lines() {
            if let Some(rest) = line.strip_prefix("MemTotal:") {
                let kb: u64 = rest.split_whitespace().next()?.parse().ok()?;
                return Some(kb / 1024);
            }
        }
        None
    }
    #[cfg(target_os = "macos")]
    {
        let out = std::process::Command::new("sysctl")
            .args(["-n", "hw.memsize"])
            .output()
            .ok()?;
        let text = String::from_utf8_lossy(&out.stdout);
        let bytes: u64 = text.trim().parse().ok()?;
        Some(bytes / (1024 * 1024))
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let out = std::process::Command::new("powershell.exe")
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "(Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .ok()?;
        let text = String::from_utf8_lossy(&out.stdout);
        let bytes: u64 = text.trim().parse().ok()?;
        Some(bytes / (1024 * 1024))
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        None
    }
}

pub fn list_worlds(data_dir: &Path, folder_key: &str) -> Result<Vec<WorldInfo>, String> {
    let saves_dir = instance_dir(data_dir, folder_key).join("saves");
    if !saves_dir.exists() {
        return Ok(Vec::new());
    }
    let mut worlds = Vec::new();
    let entries = fs::read_dir(&saves_dir).map_err(|e| format!("Failed to read saves: {e}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() || !path.join("level.dat").exists() {
            continue;
        }
        let Some(folder_name) = path.file_name().and_then(|n| n.to_str()).map(|s| s.to_string())
        else {
            continue;
        };
        let last_modified = fs::metadata(path.join("level.dat"))
            .ok()
            .and_then(|m| format_modified(&m));
        let size_bytes = dir_size_bytes(&path);
        let icon_path = path.join("icon.png");
        let icon_base64 = if icon_path.is_file() {
            fs::read(&icon_path).ok().and_then(|bytes| {
                if bytes.len() <= 256 * 1024 {
                    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
                    Some(format!("data:image/png;base64,{b64}"))
                } else {
                    None
                }
            })
        } else {
            None
        };
        worlds.push(WorldInfo {
            name: folder_name.clone(),
            folder_name,
            size_bytes,
            last_modified,
            icon_base64,
        });
    }
    worlds.sort_by(|a, b| b.last_modified.cmp(&a.last_modified));
    Ok(worlds)
}

fn add_dir_to_zip<W: Write + std::io::Seek>(
    zip: &mut ZipWriter<W>,
    src_dir: &Path,
    prefix: &str,
    options: SimpleFileOptions,
) -> Result<(), String> {
    let entries = fs::read_dir(src_dir).map_err(|e| format!("Read dir failed: {e}"))?;
    for entry in entries.flatten() {
        let p = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        let rel = if prefix.is_empty() {
            name.clone()
        } else {
            format!("{prefix}/{name}")
        };
        if p.is_dir() {
            let _ = zip.add_directory(format!("{rel}/"), options);
            add_dir_to_zip(zip, &p, &rel, options)?;
        } else if p.is_file() {
            zip.start_file(rel, options)
                .map_err(|e| format!("Zip start_file error: {e}"))?;
            let mut f = fs::File::open(&p).map_err(|e| e.to_string())?;
            let mut buf = [0u8; 32_768];
            loop {
                let n = f.read(&mut buf).map_err(|e| e.to_string())?;
                if n == 0 {
                    break;
                }
                zip.write_all(&buf[..n]).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

pub fn backup_world(
    data_dir: &Path,
    folder_key: &str,
    world_folder: &str,
) -> Result<BackupInfo, String> {
    validate_single_name(world_folder)?;
    let inst = instance_dir(data_dir, folder_key);
    let world_dir = inst.join("saves").join(world_folder);
    if !world_dir.is_dir() {
        return Err(format!("World '{world_folder}' not found"));
    }
    let backups_dir = inst.join("backups");
    fs::create_dir_all(&backups_dir).map_err(|e| e.to_string())?;

    let stamp = Local::now().format("%Y-%m-%d_%H-%M-%S");
    let safe_world: String = world_folder
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '-' | '_') { c } else { '_' })
        .collect();
    let file_name = format!("{safe_world}_{stamp}.zip");
    let out_path = backups_dir.join(&file_name);

    let file = fs::File::create(&out_path).map_err(|e| e.to_string())?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    add_dir_to_zip(&mut zip, &world_dir, world_folder, opts)?;
    zip.finish().map_err(|e| e.to_string())?;

    let size_bytes = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
    Ok(BackupInfo {
        file_name,
        world_name: world_folder.to_string(),
        size_bytes,
        created_at: Some(Local::now().to_rfc3339()),
    })
}

pub fn list_backups(data_dir: &Path, folder_key: &str) -> Result<Vec<BackupInfo>, String> {
    let backups_dir = instance_dir(data_dir, folder_key).join("backups");
    if !backups_dir.exists() {
        return Ok(Vec::new());
    }
    let mut items = Vec::new();
    let entries = fs::read_dir(&backups_dir).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        let Some(file_name) = p.file_name().and_then(|n| n.to_str()).map(|s| s.to_string())
        else {
            continue;
        };
        if !file_name.ends_with(".zip") {
            continue;
        }
        let meta = entry.metadata().ok();
        let size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
        let created_at = meta.as_ref().and_then(format_modified);
        let world_name = file_name
            .trim_end_matches(".zip")
            .rsplitn(3, '_')
            .last()
            .unwrap_or(&file_name)
            .to_string();
        items.push(BackupInfo {
            file_name,
            world_name,
            size_bytes,
            created_at,
        });
    }
    items.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(items)
}

pub fn delete_backup(data_dir: &Path, folder_key: &str, file_name: &str) -> Result<(), String> {
    validate_single_name(file_name)?;
    let path = instance_dir(data_dir, folder_key)
        .join("backups")
        .join(file_name);
    if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn restore_backup(data_dir: &Path, folder_key: &str, file_name: &str) -> Result<(), String> {
    validate_single_name(file_name)?;
    let inst = instance_dir(data_dir, folder_key);
    let zip_path = inst.join("backups").join(file_name);
    if !zip_path.is_file() {
        return Err(format!("Backup '{file_name}' not found"));
    }
    let saves_dir = inst.join("saves");
    fs::create_dir_all(&saves_dir).map_err(|e| e.to_string())?;

    let f = fs::File::open(&zip_path).map_err(|e| e.to_string())?;
    let mut archive = ZipArchive::new(f).map_err(|e| format!("Invalid backup zip: {e}"))?;
    if archive.len() > MAX_ZIP_ENTRIES {
        return Err("Security block: backup zip has too many entries".to_string());
    }
    let mut total_written = 0u64;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let Some(rel) = entry.enclosed_name() else {
            return Err("Security block: Zip Slip detected in backup archive".to_string());
        };
        let out_path = saves_dir.join(rel);
        if entry.is_dir() {
            fs::create_dir_all(&out_path).map_err(|e| e.to_string())?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut out = fs::File::create(&out_path).map_err(|e| e.to_string())?;
            let mut buf = [0u8; 32_768];
            loop {
                let n = entry.read(&mut buf).map_err(|e| e.to_string())?;
                if n == 0 {
                    break;
                }
                total_written += n as u64;
                if total_written > MAX_ZIP_TOTAL_BYTES {
                    return Err("Security block: backup exceeded 256 MiB limit".to_string());
                }
                out.write_all(&buf[..n]).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

pub fn list_screenshots(data_dir: &Path, folder_key: &str) -> Result<Vec<ScreenshotInfo>, String> {
    let dir = instance_dir(data_dir, folder_key).join("screenshots");
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut items = Vec::new();
    let entries = fs::read_dir(&dir).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        let Some(file_name) = p.file_name().and_then(|n| n.to_str()).map(|s| s.to_string())
        else {
            continue;
        };
        let lower = file_name.to_ascii_lowercase();
        let mime = if lower.ends_with(".png") {
            "image/png"
        } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
            "image/jpeg"
        } else {
            continue;
        };
        let meta = entry.metadata().ok();
        let size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
        let created_at = meta.as_ref().and_then(format_modified);
        let data_url = if size_bytes <= 4 * 1024 * 1024 {
            fs::read(&p).ok().map(|b| {
                let b64 = base64::engine::general_purpose::STANDARD.encode(b);
                format!("data:{mime};base64,{b64}")
            })
        } else {
            None
        };
        items.push(ScreenshotInfo {
            file_name,
            size_bytes,
            created_at,
            data_url,
        });
    }
    items.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    // Return at most 60 recent screenshots to keep IPC fast
    items.truncate(60);
    Ok(items)
}

pub fn delete_screenshot(data_dir: &Path, folder_key: &str, file_name: &str) -> Result<(), String> {
    validate_single_name(file_name)?;
    let p = instance_dir(data_dir, folder_key)
        .join("screenshots")
        .join(file_name);
    if p.exists() {
        fs::remove_file(p).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn content_folder(content_type: &str) -> Result<&'static str, String> {
    match content_type {
        "resourcepack" => Ok("resourcepacks"),
        "shader" => Ok("shaderpacks"),
        "datapack" => Ok("datapacks"),
        _ => Err(format!("Unsupported content type: {content_type}")),
    }
}

pub fn list_content_files(
    data_dir: &Path,
    folder_key: &str,
    content_type: &str,
) -> Result<Vec<ContentFileInfo>, String> {
    let sub = content_folder(content_type)?;
    let dir = instance_dir(data_dir, folder_key).join(sub);
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut items = Vec::new();
    let entries = fs::read_dir(&dir).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        let Some(file_name) = p.file_name().and_then(|n| n.to_str()).map(|s| s.to_string())
        else {
            continue;
        };
        let enabled = !file_name.ends_with(".disabled");
        let base = file_name.strip_suffix(".disabled").unwrap_or(&file_name);
        if !base.to_ascii_lowercase().ends_with(".zip") {
            continue;
        }
        let size_bytes = entry.metadata().map(|m| m.len()).unwrap_or(0);
        items.push(ContentFileInfo {
            file_name,
            enabled,
            size_bytes,
            content_type: content_type.to_string(),
        });
    }
    items.sort_by(|a, b| a.file_name.to_lowercase().cmp(&b.file_name.to_lowercase()));
    Ok(items)
}

pub fn toggle_content_file(
    data_dir: &Path,
    folder_key: &str,
    content_type: &str,
    file_name: &str,
) -> Result<bool, String> {
    validate_single_name(file_name)?;
    let sub = content_folder(content_type)?;
    let dir = instance_dir(data_dir, folder_key).join(sub);
    let current = dir.join(file_name);
    if !current.exists() {
        return Err(format!("File {file_name} not found"));
    }
    let (new_name, enabled) = if let Some(stripped) = file_name.strip_suffix(".disabled") {
        (stripped.to_string(), true)
    } else {
        (format!("{file_name}.disabled"), false)
    };
    let target = dir.join(&new_name);
    if target.exists() {
        return Err(format!("Target {new_name} already exists"));
    }
    fs::rename(&current, &target).map_err(|e| e.to_string())?;
    Ok(enabled)
}

pub fn delete_content_file(
    data_dir: &Path,
    folder_key: &str,
    content_type: &str,
    file_name: &str,
) -> Result<(), String> {
    validate_single_name(file_name)?;
    let sub = content_folder(content_type)?;
    let p = instance_dir(data_dir, folder_key).join(sub).join(file_name);
    if p.exists() {
        fs::remove_file(p).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn save_logs_to_file(data_dir: &Path, content: &str) -> Result<String, String> {
    let logs_dir = data_dir.join("logs");
    fs::create_dir_all(&logs_dir).map_err(|e| e.to_string())?;
    let name = format!("campfire-log-{}.txt", Local::now().format("%Y-%m-%d_%H-%M-%S"));
    let path: PathBuf = logs_dir.join(&name);
    write_atomic(&path, content.as_bytes())?;
    Ok(path.to_string_lossy().to_string())
}

pub fn export_instance_backup(data_dir: &Path, folder_key: &str, profile_name: &str) -> Result<String, String> {
    let inst = instance_dir(data_dir, folder_key);
    if !inst.is_dir() {
        return Err("Instance folder does not exist yet".to_string());
    }
    let exports_dir = data_dir.join("exports");
    fs::create_dir_all(&exports_dir).map_err(|e| e.to_string())?;
    let safe: String = profile_name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '-' | '_') { c } else { '_' })
        .collect();
    let file_name = format!(
        "{}-{}.zip",
        if safe.is_empty() { "instance" } else { &safe },
        Local::now().format("%Y-%m-%d_%H-%M-%S")
    );
    let out_path = exports_dir.join(&file_name);
    let file = fs::File::create(&out_path).map_err(|e| e.to_string())?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    for sub in ["mods", "config", "resourcepacks", "shaderpacks", "options.txt", ".campfire-mods.json"] {
        let target = inst.join(sub);
        if target.is_dir() {
            add_dir_to_zip(&mut zip, &target, sub, opts)?;
        } else if target.is_file() {
            zip.start_file(sub, opts).map_err(|e| e.to_string())?;
            let bytes = fs::read(&target).map_err(|e| e.to_string())?;
            zip.write_all(&bytes).map_err(|e| e.to_string())?;
        }
    }
    zip.finish().map_err(|e| e.to_string())?;
    Ok(out_path.to_string_lossy().to_string())
}
