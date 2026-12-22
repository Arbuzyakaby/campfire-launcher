#[cfg(target_os = "windows")]
use crate::security::{
    encode_powershell_command, validate_update_url, MAX_ZIP_ENTRIES, MAX_ZIP_TOTAL_BYTES,
};
#[cfg(not(target_os = "windows"))]
use crate::security::validate_update_url;
use futures::StreamExt;
use reqwest::Client;
use serde::{Deserialize, Serialize};
#[cfg(target_os = "windows")]
use std::fs;
#[cfg(target_os = "windows")]
use std::io::{Read, Write};
use std::path::Path;
#[cfg(target_os = "windows")]
use std::path::PathBuf;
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
    #[serde(default)]
    pub checksums_url: Option<String>,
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

fn parse_semver(v: &str) -> (u64, u64, u64, Option<String>) {
    let clean = v.trim().trim_start_matches(['v', 'V']);
    let (main_part, pre) = match clean.split_once('-') {
        Some((m, p)) => (m, Some(p.to_ascii_lowercase())),
        None => (clean, None),
    };
    let mut parts = main_part.split('.');
    let major = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let minor = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let patch = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    (major, minor, patch, pre)
}

fn is_newer_version(current: &str, latest: &str) -> bool {
    let (cmaj, cmin, cpat, cpre) = parse_semver(current);
    let (lmaj, lmin, lpat, lpre) = parse_semver(latest);
    match (lmaj, lmin, lpat).cmp(&(cmaj, cmin, cpat)) {
        std::cmp::Ordering::Greater => true,
        std::cmp::Ordering::Less => false,
        std::cmp::Ordering::Equal => match (cpre, lpre) {
            (Some(_), None) => true,  // stable beats prerelease
            (None, Some(_)) => false, // prerelease never beats stable
            (Some(c), Some(l)) => l > c,
            (None, None) => false,
        },
    }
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
        .map_err(|e| format!("Failed to connect to GitHub: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!(
            "GitHub returned HTTP {} while checking for updates",
            resp.status()
        ));
    }

    let release: GitHubRelease = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse GitHub release response: {e}"))?;

    let latest_version = release
        .tag_name
        .trim()
        .trim_start_matches(['v', 'V'])
        .to_string();
    let has_update = is_newer_version(CURRENT_VERSION, &latest_version);
    let mode = detect_install_mode();
    let asset = pick_best_asset(&release.assets, mode);
    let checksums_url = release
        .assets
        .iter()
        .find(|a| a.name.eq_ignore_ascii_case("SHA256SUMS.txt"))
        .map(|a| a.browser_download_url.clone());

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
        checksums_url,
    })
}

fn sanitize_asset_filename(name: &str) -> Result<String, String> {
    let base = Path::new(name)
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid update asset filename".to_string())?;
    if base.is_empty()
        || base.len() > 128
        || base.contains("..")
        || !base
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | ' '))
    {
        return Err(format!("Blocked unsafe update asset filename: {base}"));
    }
    Ok(base.to_string())
}

async fn fetch_expected_sha256(
    http: &Client,
    checksums_url: &str,
    asset_name: &str,
) -> Result<String, String> {
    validate_update_url(checksums_url, GITHUB_OWNER, GITHUB_REPO)?;
    let resp = http
        .get(checksums_url)
        .send()
        .await
        .map_err(|e| format!("Failed to fetch SHA256SUMS.txt: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!(
            "Security block: SHA256SUMS.txt returned HTTP {}",
            resp.status()
        ));
    }
    let body = resp.text().await.map_err(|e| e.to_string())?;
    let target_lower = asset_name.to_ascii_lowercase();
    for line in body.lines() {
        let trimmed = line.trim();
        let Some((hash, rest)) = trimmed.split_once(char::is_whitespace) else {
            continue;
        };
        let clean_file = rest.trim().trim_start_matches('*').to_ascii_lowercase();
        if clean_file == target_lower
            && hash.len() == 64
            && hash.chars().all(|c| c.is_ascii_hexdigit())
        {
            return Ok(hash.to_string());
        }
    }
    Err(format!(
        "Security block: SHA-256 entry for '{asset_name}' not found in SHA256SUMS.txt"
    ))
}

pub async fn download_and_install_update(
    app: AppHandle,
    http: Client,
    download_url: String,
    asset_name: String,
    checksums_url: Option<String>,
) -> Result<(), String> {
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (&app, &http, &download_url, &asset_name, &checksums_url);
        return Err("Automatic installation is currently supported on Windows only. Please download the update from GitHub Releases.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        use sha2::{Digest, Sha256};

        // Enforce HTTPS + official GitHub release host allowlist
        validate_update_url(&download_url, GITHUB_OWNER, GITHUB_REPO)?;
        let safe_name = sanitize_asset_filename(&asset_name)?;

        emit_update_progress(&app, "Connecting to update server...", 0, 0);

        let resp = http
            .get(&download_url)
            .send()
            .await
            .map_err(|e| format!("Update download failed: {e}"))?;

        if !resp.status().is_success() {
            return Err(format!("Update server returned HTTP {}", resp.status()));
        }

        let total_bytes = resp.content_length().unwrap_or(0);
        if total_bytes > MAX_ZIP_TOTAL_BYTES {
            return Err("Update archive exceeds maximum allowed safety size (256 MiB)".to_string());
        }
        let update_dir = std::env::temp_dir().join("CampfireLauncherUpdate");
        let _ = fs::remove_dir_all(&update_dir);
        fs::create_dir_all(&update_dir)
            .map_err(|e| format!("Failed to create temp update directory: {e}"))?;

        let target_file = update_dir.join(&safe_name);

        let mut file = fs::File::create(&target_file)
            .map_err(|e| format!("Failed to create update file: {e}"))?;

        let mut stream = resp.bytes_stream();
        let mut downloaded: u64 = 0;
        let mut last_emitted: u64 = 0;
        let mut hasher = Sha256::new();

        emit_update_progress(&app, "Downloading update...", 0, total_bytes);

        while let Some(chunk) = stream.next().await {
            let bytes = chunk.map_err(|e| format!("Download interrupted: {e}"))?;
            downloaded += bytes.len() as u64;
            if downloaded > MAX_ZIP_TOTAL_BYTES {
                drop(file);
                let _ = fs::remove_file(&target_file);
                return Err("Update file exceeded safety size limit".to_string());
            }
            file.write_all(&bytes)
                .map_err(|e| format!("Disk write error: {e}"))?;
            hasher.update(&bytes);

            if downloaded - last_emitted >= 65_536 || (total_bytes > 0 && downloaded >= total_bytes) {
                last_emitted = downloaded;
                emit_update_progress(&app, "Downloading update...", downloaded, total_bytes);
            }
        }
        file.flush().map_err(|e| e.to_string())?;
        drop(file);

        let final_total = downloaded.max(total_bytes);
        let actual_sha256 = hex::encode(hasher.finalize());
        if let Some(cs_url) = checksums_url.as_deref().filter(|s| !s.trim().is_empty()) {
            emit_update_progress(&app, "Verifying SHA-256 signature...", final_total, final_total);
            let expected = match fetch_expected_sha256(&http, cs_url, &safe_name).await {
                Ok(h) => h,
                Err(e) => {
                    let _ = fs::remove_file(&target_file);
                    return Err(e);
                }
            };
            if !actual_sha256.eq_ignore_ascii_case(expected.trim()) {
                let _ = fs::remove_file(&target_file);
                return Err(format!(
                    "Security block: SHA-256 integrity mismatch (expected {expected}, got {actual_sha256})"
                ));
            }
        }

        emit_update_progress(&app, "Preparing secure install...", final_total, final_total);

        apply_windows_update(&update_dir, &target_file)?;
        emit_update_progress(&app, "Restarting launcher...", final_total, final_total);
        let app_for_exit = app.clone();
        tokio::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(350)).await;
            app_for_exit.exit(0);
        });
        Ok(())
    }
}

#[cfg(target_os = "windows")]
fn ps_single_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

#[cfg(target_os = "windows")]
fn apply_windows_update(update_dir: &Path, downloaded_file: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let current_exe =
        std::env::current_exe().map_err(|e| format!("Failed to resolve current exe: {e}"))?;
    let current_exe_name = current_exe
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("campfire-launcher.exe")
        .to_ascii_lowercase();
    let current_pid = std::process::id();
    let lower_name = downloaded_file
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    let target_exe_ps = ps_single_quote(&current_exe.to_string_lossy());

    let ps_script = if lower_name.ends_with(".exe") {
        let installer_ps = ps_single_quote(&downloaded_file.to_string_lossy());
        format!(
            "$ErrorActionPreference = 'SilentlyContinue'; \
             for ($w = 0; $w -lt 100 -and (Get-Process -Id {current_pid} -ErrorAction SilentlyContinue); $w++) {{ Start-Sleep -Milliseconds 300 }}; \
             Start-Process -FilePath {installer_ps} -ArgumentList '/S' -Wait; \
             if (Test-Path -LiteralPath {target_exe_ps}) {{ Start-Process -FilePath {target_exe_ps} }}; \
             Remove-Item -LiteralPath {installer_ps} -Force"
        )
    } else if lower_name.ends_with(".zip") {
        let extract_dir = update_dir.join("extracted");
        extract_zip(downloaded_file, &extract_dir)?;

        let new_exe = find_file_recursive(&extract_dir, &current_exe_name)
            .or_else(|| find_file_recursive(&extract_dir, ".exe"))
            .ok_or_else(|| "Update archive does not contain an .exe binary".to_string())?;
        let new_dll = find_file_recursive(&extract_dir, "webview2loader.dll");

        let new_exe_ps = ps_single_quote(&new_exe.to_string_lossy());
        let extract_dir_ps = ps_single_quote(&extract_dir.to_string_lossy());
        let dll_copy = if let (Some(dll_src), Some(target_dir)) = (new_dll, current_exe.parent()) {
            let dll_src_ps = ps_single_quote(&dll_src.to_string_lossy());
            let dll_dst_ps = ps_single_quote(&target_dir.join("WebView2Loader.dll").to_string_lossy());
            format!("Copy-Item -LiteralPath {dll_src_ps} -Destination {dll_dst_ps} -Force; ")
        } else {
            String::new()
        };

        format!(
            "$ErrorActionPreference = 'SilentlyContinue'; \
             for ($w = 0; $w -lt 100 -and (Get-Process -Id {current_pid} -ErrorAction SilentlyContinue); $w++) {{ Start-Sleep -Milliseconds 300 }}; \
             for ($i = 0; $i -lt 15; $i++) {{ \
                 try {{ Copy-Item -LiteralPath {new_exe_ps} -Destination {target_exe_ps} -Force -ErrorAction Stop; break }} \
                 catch {{ Start-Sleep -Milliseconds 300 }} \
             }}; \
             {dll_copy}\
             Start-Process -FilePath {target_exe_ps}; \
             Remove-Item -LiteralPath {extract_dir_ps} -Recurse -Force"
        )
    } else {
        return Err("Unsupported update file format".to_string());
    };

    let encoded = encode_powershell_command(&ps_script);
    std::process::Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-EncodedCommand",
            &encoded,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Failed to spawn secure updater process: {e}"))?;

    Ok(())
}

#[cfg(target_os = "windows")]
fn extract_zip(zip_path: &Path, dest_dir: &Path) -> Result<(), String> {
    let file = fs::File::open(zip_path).map_err(|e| format!("Failed to open zip: {e}"))?;
    let mut archive =
        zip::ZipArchive::new(file).map_err(|e| format!("Invalid update archive: {e}"))?;

    if archive.len() > MAX_ZIP_ENTRIES {
        return Err("Security block: update archive contains too many entries".to_string());
    }

    fs::create_dir_all(dest_dir).map_err(|e| e.to_string())?;
    let mut total_written: u64 = 0;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let Some(enclosed) = entry.enclosed_name() else {
            return Err("Security block: Zip Slip path traversal detected in archive".to_string());
        };
        let out_path = dest_dir.join(enclosed);
        if entry.is_dir() {
            fs::create_dir_all(&out_path).map_err(|e| e.to_string())?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut out_file = fs::File::create(&out_path).map_err(|e| e.to_string())?;
            let mut buf = [0u8; 32_768];
            loop {
                let n = entry.read(&mut buf).map_err(|e| e.to_string())?;
                if n == 0 {
                    break;
                }
                total_written += n as u64;
                if total_written > MAX_ZIP_TOTAL_BYTES {
                    return Err("Security block: archive exceeded 256 MiB zip-bomb limit".to_string());
                }
                out_file.write_all(&buf[..n]).map_err(|e| e.to_string())?;
            }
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
