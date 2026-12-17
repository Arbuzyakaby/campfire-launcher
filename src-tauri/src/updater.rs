use futures::StreamExt;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter};

const GITHUB_OWNER: &str = "Arbuzyakaby";
const GITHUB_REPO: &str = "campfire-launcher";
pub const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_name: String,
    pub release_notes: String,
    pub release_url: String,
    pub published_at: Option<String>,
    pub download_url: Option<String>,
    pub asset_name: Option<String>,
    pub asset_size: Option<u64>,
    pub install_mode: String, // "installer" | "portable"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgress {
    pub stage: String,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub percent: f32,
}

#[derive(Debug, Deserialize)]
struct GitHubRelease {
    tag_name: String,
    name: Option<String>,
    body: Option<String>,
    html_url: String,
    published_at: Option<String>,
    assets: Vec<GitHubAsset>,
}

#[derive(Debug, Deserialize)]
struct GitHubAsset {
    name: String,
    browser_download_url: String,
    size: u64,
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let clean = v.trim().trim_start_matches(['v', 'V']);
    let main_part = clean.split('-').next().unwrap_or(clean);
    let mut parts = main_part.split('.');
    let major = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let minor = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let patch = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    (major, minor, patch)
}

fn is_newer_version(current: &str, latest: &str) -> bool {
    parse_semver(latest) > parse_semver(current)
}

pub fn detect_install_mode() -> &'static str {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            if dir.join("uninstall.exe").exists() {
                return "installer";
            }
        }
    }
    "portable"
}

fn pick_best_asset<'a>(assets: &'a [GitHubAsset], mode: &str) -> Option<&'a GitHubAsset> {
    let find_setup = || {
        assets.iter().find(|a| {
            let n = a.name.to_ascii_lowercase();
            n.ends_with(".exe") && (n.contains("setup") || n.contains("installer"))
        })
    };
    let find_portable_zip = || {
        assets.iter().find(|a| {
            let n = a.name.to_ascii_lowercase();
            n.ends_with(".zip") && n.contains("portable")
        })
    };
    let find_any_exe = || {
        assets
            .iter()
            .find(|a| a.name.to_ascii_lowercase().ends_with(".exe"))
    };

    if mode == "installer" {
        find_setup()
            .or_else(find_any_exe)
            .or_else(find_portable_zip)
    } else {
        find_portable_zip()
            .or_else(find_setup)
            .or_else(find_any_exe)
    }
}

fn emit_update_progress(
    app: &AppHandle,
    stage: impl Into<String>,
    downloaded_bytes: u64,
    total_bytes: u64,
) {
    let percent = if total_bytes > 0 {
        ((downloaded_bytes as f64 / total_bytes as f64) * 100.0).clamp(0.0, 100.0) as f32
    } else {
        0.0
    };
    let _ = app.emit(
        "update-progress",
        UpdateProgress {
            stage: stage.into(),
            downloaded_bytes,
            total_bytes,
            percent,
        },
    );
}

pub async fn check_for_updates(http: &Client) -> Result<UpdateInfo, String> {
    let url = format!(
        "https://api.github.com/repos/{GITHUB_OWNER}/{GITHUB_REPO}/releases/latest"
    );

    let resp = http
        .get(&url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Не удалось подключиться к GitHub: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!(
            "GitHub вернул ошибку {} при проверке обновлений",
            resp.status()
        ));
    }

    let release: GitHubRelease = resp
        .json()
        .await
        .map_err(|e| format!("Не удалось разобрать ответ GitHub: {e}"))?;

    let latest_version = release
        .tag_name
        .trim()
        .trim_start_matches(['v', 'V'])
        .to_string();
    let has_update = is_newer_version(CURRENT_VERSION, &latest_version);
    let mode = detect_install_mode();
    let asset = pick_best_asset(&release.assets, mode);

    Ok(UpdateInfo {
        current_version: CURRENT_VERSION.to_string(),
        latest_version,
        has_update,
        release_name: release
            .name
            .filter(|s| !s.trim().is_empty())
            .unwrap_or(release.tag_name),
        release_notes: release.body.unwrap_or_default(),
        release_url: release.html_url,
        published_at: release.published_at,
        download_url: asset.map(|a| a.browser_download_url.clone()),
        asset_name: asset.map(|a| a.name.clone()),
        asset_size: asset.map(|a| a.size),
        install_mode: mode.to_string(),
    })
}

pub async fn download_and_install_update(
    app: AppHandle,
    http: Client,
    download_url: String,
    asset_name: String,
) -> Result<(), String> {
    emit_update_progress(&app, "Подключение к серверу обновлений...", 0, 0);

    let resp = http
        .get(&download_url)
        .send()
        .await
        .map_err(|e| format!("Ошибка загрузки обновления: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!(
            "Сервер вернул статус {} при скачивании обновления",
            resp.status()
        ));
    }

    let total_bytes = resp.content_length().unwrap_or(0);
    let update_dir = std::env::temp_dir().join("CampfireLauncherUpdate");
    let _ = fs::remove_dir_all(&update_dir);
    fs::create_dir_all(&update_dir)
        .map_err(|e| format!("Не удалось создать временную папку: {e}"))?;

    let safe_name = Path::new(&asset_name)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("campfire-update.bin");
    let target_file = update_dir.join(safe_name);

    let mut file = fs::File::create(&target_file)
        .map_err(|e| format!("Не удалось создать файл обновления: {e}"))?;

    let mut stream = resp.bytes_stream();
    let mut downloaded: u64 = 0;
    let mut last_emitted: u64 = 0;

    emit_update_progress(&app, "Скачивание обновления...", 0, total_bytes);

    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| format!("Сбой во время скачивания: {e}"))?;
        file.write_all(&bytes)
            .map_err(|e| format!("Ошибка записи на диск: {e}"))?;
        downloaded += bytes.len() as u64;

        if downloaded - last_emitted >= 65_536 || (total_bytes > 0 && downloaded >= total_bytes) {
            last_emitted = downloaded;
            emit_update_progress(&app, "Скачивание обновления...", downloaded, total_bytes);
        }
    }
    file.flush().map_err(|e| e.to_string())?;
    drop(file);

    emit_update_progress(&app, "Подготовка установки...", total_bytes, total_bytes);

    #[cfg(target_os = "windows")]
    {
        apply_windows_update(&update_dir, &target_file)?;
        emit_update_progress(&app, "Перезапуск лаунчера...", total_bytes, total_bytes);
        // Give the frontend a brief moment to render the final state, then exit
        let app_for_exit = app.clone();
        tokio::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(350)).await;
            app_for_exit.exit(0);
        });
        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (&update_dir, &target_file);
        Err("Автоматическая установка поддерживается только на Windows".to_string())
    }
}

#[cfg(target_os = "windows")]
fn apply_windows_update(update_dir: &Path, downloaded_file: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let current_exe =
        std::env::current_exe().map_err(|e| format!("Не удалось определить путь к exe: {e}"))?;
    let current_pid = std::process::id();
    let lower_name = downloaded_file
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    let script_path = update_dir.join("apply-update.cmd");

    if lower_name.ends_with(".exe") {
        let installer_str = downloaded_file.to_string_lossy();
        let target_exe_str = current_exe.to_string_lossy();
        let script = format!(
            "@echo off\r\n\
             chcp 65001 >nul\r\n\
             :waitloop\r\n\
             tasklist /FI \"PID eq {current_pid}\" 2>NUL | find /I \"{current_pid}\" >NUL\r\n\
             if not errorlevel 1 (\r\n\
               timeout /t 1 /nobreak >nul\r\n\
               goto waitloop\r\n\
             )\r\n\
             start /wait \"\" \"{installer_str}\" /S\r\n\
             if exist \"{target_exe_str}\" (\r\n\
               start \"\" \"{target_exe_str}\"\r\n\
             )\r\n\
             del /f /q \"{installer_str}\" >nul 2>&1\r\n\
             del /f /q \"%~f0\" >nul 2>&1\r\n"
        );
        fs::write(&script_path, script.as_bytes())
            .map_err(|e| format!("Не удалось создать скрипт обновления: {e}"))?;
    } else if lower_name.ends_with(".zip") {
        let extract_dir = update_dir.join("extracted");
        extract_zip(downloaded_file, &extract_dir)?;

        let new_exe = find_file_recursive(&extract_dir, ".exe")
            .ok_or_else(|| "В архиве обновления не найден исполняемый файл .exe".to_string())?;
        let new_dll = find_file_recursive(&extract_dir, "webview2loader.dll");

        let target_exe_str = current_exe.to_string_lossy();
        let new_exe_str = new_exe.to_string_lossy();
        let dll_copy_cmd = if let (Some(dll_src), Some(target_dir)) = (new_dll, current_exe.parent())
        {
            let dll_dst = target_dir.join("WebView2Loader.dll");
            format!(
                "copy /y \"{}\" \"{}\" >nul 2>&1\r\n",
                dll_src.to_string_lossy(),
                dll_dst.to_string_lossy()
            )
        } else {
            String::new()
        };

        let update_dir_str = update_dir.to_string_lossy();
        let script = format!(
            "@echo off\r\n\
             chcp 65001 >nul\r\n\
             :waitloop\r\n\
             tasklist /FI \"PID eq {current_pid}\" 2>NUL | find /I \"{current_pid}\" >NUL\r\n\
             if not errorlevel 1 (\r\n\
               timeout /t 1 /nobreak >nul\r\n\
               goto waitloop\r\n\
             )\r\n\
             copy /y \"{new_exe_str}\" \"{target_exe_str}\" >nul\r\n\
             {dll_copy_cmd}\
             start \"\" \"{target_exe_str}\"\r\n\
             rmdir /s /q \"{update_dir_str}\\extracted\" >nul 2>&1\r\n\
             del /f /q \"%~f0\" >nul 2>&1\r\n"
        );
        fs::write(&script_path, script.as_bytes())
            .map_err(|e| format!("Не удалось создать скрипт обновления: {e}"))?;
    } else {
        return Err("Неподдерживаемый формат файла обновления".to_string());
    }

    std::process::Command::new("cmd")
        .args(["/C", &script_path.to_string_lossy()])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Не удалось запустить процесс обновления: {e}"))?;

    Ok(())
}

#[cfg(target_os = "windows")]
fn extract_zip(zip_path: &Path, dest_dir: &Path) -> Result<(), String> {
    let file = fs::File::open(zip_path).map_err(|e| format!("Не удалось открыть zip: {e}"))?;
    let mut archive =
        zip::ZipArchive::new(file).map_err(|e| format!("Некорректный архив обновления: {e}"))?;

    fs::create_dir_all(dest_dir).map_err(|e| e.to_string())?;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let Some(enclosed) = entry.enclosed_name() else {
            continue;
        };
        let out_path = dest_dir.join(enclosed);
        if entry.is_dir() {
            fs::create_dir_all(&out_path).map_err(|e| e.to_string())?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut out_file = fs::File::create(&out_path).map_err(|e| e.to_string())?;
            std::io::copy(&mut entry, &mut out_file).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn find_file_recursive(dir: &Path, suffix_lower: &str) -> Option<PathBuf> {
    let entries = fs::read_dir(dir).ok()?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            if let Some(found) = find_file_recursive(&path, suffix_lower) {
                return Some(found);
            }
        } else if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
            if name.to_ascii_lowercase().ends_with(suffix_lower) {
                return Some(path);
            }
        }
    }
    None
}
