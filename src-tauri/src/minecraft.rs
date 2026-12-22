use crate::config::{instance_dir, profile_folder_key, save_profiles, write_atomic};
use crate::java::{check_java, select_best_java};
use crate::models::{
    GameLogEvent, GameStatusEvent, JavaInfo, LaunchProgress, LauncherSettings, LoaderType,
    McVersionSummary, Profile,
};
use crate::security::{
    sanitize_jvm_args, sanitize_username, validate_download_url, validate_java_binary_path,
    validate_version_id, verify_sha1, MAX_ZIP_ENTRIES, MAX_ZIP_TOTAL_BYTES,
};
use chrono::Local;
use futures::stream::{self, StreamExt};
use reqwest::Client;
use serde::Deserialize;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::{Mutex, RwLock};
use uuid::Uuid;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

const MOJANG_MANIFEST_URL: &str =
    "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const FABRIC_META_BASE: &str = "https://meta.fabricmc.net/v2";
const NEOFORGE_VERSIONS_API: &str =
    "https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge";
const NEOFORGE_MAVEN_BASE: &str = "https://maven.neoforged.net/releases";
const CREEPERHOST_MAVEN_BASE: &str = "https://maven.creeperhost.net";
const BMCLAPI_NEOFORGE_LIST: &str = "https://bmclapi2.bangbang93.com/neoforge/list";
const BMCLAPI_MAVEN_BASE: &str = "https://bmclapi2.bangbang93.com/maven";
const MOJANG_MAVEN_BASE: &str = "https://libraries.minecraft.net";
const MAVEN_CENTRAL_BASE: &str = "https://repo1.maven.org/maven2";
const RESOURCES_BASE: &str = "https://resources.download.minecraft.net";

pub enum RunningGame {
    Preparing { profile_id: String },
    Running { profile_id: String, pid: Option<u32> },
}

impl RunningGame {
    pub fn pid(&self) -> Option<u32> {
        match self {
            RunningGame::Running { pid, .. } => *pid,
            RunningGame::Preparing { .. } => None,
        }
    }

    pub fn is_preparing(&self) -> bool {
        matches!(self, RunningGame::Preparing { .. })
    }
}

#[derive(Deserialize)]
struct MojangManifest {
    versions: Vec<MojangManifestVersion>,
}

#[derive(Deserialize)]
struct MojangManifestVersion {
    id: String,
    #[serde(rename = "type")]
    version_type: String,
    url: String,
    #[serde(rename = "releaseTime")]
    release_time: String,
}

#[derive(Deserialize)]
struct FabricLoaderEntry {
    loader: FabricLoaderMeta,
}

#[derive(Deserialize)]
struct FabricLoaderMeta {
    version: String,
    stable: bool,
}

#[derive(Deserialize)]
struct NeoForgeVersionsResponse {
    versions: Vec<String>,
}

#[derive(Deserialize)]
struct BmclNeoForgeEntry {
    version: String,
}

#[derive(Clone)]
struct DownloadTask {
    url: String,
    path: PathBuf,
    expected_size: Option<u64>,
    expected_sha1: Option<String>,
}

pub fn emit_log(app: &AppHandle, level: &str, line: impl Into<String>) {
    let event = GameLogEvent {
        timestamp: Local::now().format("%H:%M:%S").to_string(),
        level: level.to_string(),
        line: line.into(),
    };
    let _ = app.emit("game-log", event);
}

pub fn emit_status(
    app: &AppHandle,
    profile_id: Option<String>,
    status: &str,
    message: Option<String>,
) {
    let event = GameStatusEvent {
        profile_id,
        status: status.to_string(),
        message,
    };
    let _ = app.emit("game-status", event);
}

fn emit_progress(app: &AppHandle, profile_id: &str, stage: &str, current: usize, total: usize) {
    let percent = if total == 0 {
        0.0
    } else {
        (current as f32 / total as f32 * 100.0).min(100.0)
    };
    let _ = app.emit(
        "launch-progress",
        LaunchProgress {
            profile_id: profile_id.to_string(),
            stage: stage.to_string(),
            current,
            total,
            percent,
        },
    );
}

pub async fn fetch_mc_versions(client: &Client) -> Result<Vec<McVersionSummary>, String> {
    let resp = client
        .get(MOJANG_MANIFEST_URL)
        .send()
        .await
        .map_err(|e| format!("Не удалось загрузить список версий Mojang: {e}"))?;

    let manifest: MojangManifest = resp
        .json()
        .await
        .map_err(|e| format!("Ошибка разбора манифеста Mojang: {e}"))?;

    Ok(manifest
        .versions
        .into_iter()
        .map(|v| McVersionSummary {
            id: v.id,
            version_type: v.version_type,
            release_time: v.release_time,
        })
        .collect())
}

pub async fn fetch_fabric_loaders(
    client: &Client,
    mc_version: &str,
) -> Result<Vec<String>, String> {
    let url = format!("{FABRIC_META_BASE}/versions/loader/{mc_version}");
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Не удалось получить версии Fabric для {mc_version}: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!(
            "Fabric не поддерживает версию {mc_version} (HTTP {})",
            resp.status()
        ));
    }

    let entries: Vec<FabricLoaderEntry> = resp
        .json()
        .await
        .map_err(|e| format!("Ошибка разбора ответа Fabric Meta: {e}"))?;

    let mut stable: Vec<String> = entries
        .iter()
        .filter(|e| e.loader.stable)
        .map(|e| e.loader.version.clone())
        .collect();

    if stable.is_empty() {
        stable = entries.into_iter().map(|e| e.loader.version).collect();
    }

    Ok(stable)
}

fn neoforge_prefix_for_mc(mc_version: &str) -> Option<String> {
    // Reject pre-releases / RCs / snapshots with dashes (e.g. 1.21.1-rc1, 26.1-snapshot-1)
    if mc_version.contains('-') {
        return None;
    }
    let parts: Vec<&str> = mc_version.split('.').collect();
    if parts.len() >= 2 && parts[0] == "1" {
        let major: u32 = parts[1].parse().ok()?;
        let minor: u32 = match parts.get(2) {
            Some(s) => s.parse().ok()?,
            None => 0,
        };
        // NeoForge net.neoforged:neoforge supports MC 1.20.2+
        if major < 20 || (major == 20 && minor < 2) {
            return None;
        }
        Some(format!("{major}.{minor}."))
    } else if parts.len() >= 2 {
        // CalVer MC versions (e.g. 26.1 -> 26.1.)
        let year: u32 = parts[0].parse().ok()?;
        let minor: u32 = parts[1].parse().ok()?;
        Some(format!("{year}.{minor}."))
    } else {
        None
    }
}

fn parse_neoforge_sort_key(ver: &str) -> (bool, Vec<u64>, String) {
    let is_stable = !ver.contains("-beta") && !ver.contains("-alpha");
    let main_part = ver.split('-').next().unwrap_or(ver);
    let nums: Vec<u64> = main_part
        .split('.')
        .map(|s| s.parse::<u64>().unwrap_or(0))
        .collect();
    (is_stable, nums, ver.to_string())
}

pub async fn fetch_neoforge_loaders(
    client: &Client,
    mc_version: &str,
) -> Result<Vec<String>, String> {
    let Some(prefix) = neoforge_prefix_for_mc(mc_version) else {
        return Ok(Vec::new());
    };

    // Try BMCLAPI mirror first (fast & reliable where maven.neoforged.net is blocked),
    // then fall back to official NeoForge Maven API if BMCLAPI fails or returns empty.
    let bmcl_url = format!("{BMCLAPI_NEOFORGE_LIST}/{mc_version}");
    let mut raw_versions: Option<Vec<String>> = None;

    if let Ok(resp) = client
        .get(&bmcl_url)
        .timeout(std::time::Duration::from_secs(8))
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(entries) = resp.json::<Vec<BmclNeoForgeEntry>>().await {
                let filtered: Vec<String> = entries
                    .into_iter()
                    .map(|e| e.version)
                    .filter(|v| v.starts_with(&prefix))
                    .collect();
                if !filtered.is_empty() {
                    raw_versions = Some(filtered);
                }
            }
        }
    }

    if raw_versions.is_none() {
        let resp = client
            .get(NEOFORGE_VERSIONS_API)
            .timeout(std::time::Duration::from_secs(8))
            .send()
            .await
            .map_err(|e| format!("Не удалось получить версии NeoForge для {mc_version}: {e}"))?;

        if !resp.status().is_success() {
            return Err(format!(
                "NeoForge Maven API вернул HTTP {}",
                resp.status()
            ));
        }

        let data: NeoForgeVersionsResponse = resp
            .json()
            .await
            .map_err(|e| format!("Ошибка разбора ответа NeoForge API: {e}"))?;

        raw_versions = Some(
            data.versions
                .into_iter()
                .filter(|v| v.starts_with(&prefix))
                .collect(),
        );
    }

    let mut matching = raw_versions.unwrap_or_default();
    matching.sort_by(|a, b| parse_neoforge_sort_key(b).cmp(&parse_neoforge_sort_key(a)));
    matching.dedup();

    Ok(matching)
}

fn current_os_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "osx"
    } else {
        "linux"
    }
}

fn rules_allow(rules: Option<&Vec<Value>>) -> bool {
    let Some(rules) = rules else {
        return true;
    };
    let os_name = current_os_name();
    let mut allowed = false;

    for rule in rules {
        let action = rule
            .get("action")
            .and_then(|v| v.as_str())
            .unwrap_or("allow");

        // Skip feature-gated rules (demo user, custom resolution, quick play)
        if rule.get("features").is_some() {
            continue;
        }

        let mut matches = true;
        if let Some(os) = rule.get("os") {
            if let Some(name) = os.get("name").and_then(|v| v.as_str()) {
                if name != os_name {
                    matches = false;
                }
            }
            if let Some(arch) = os.get("arch").and_then(|v| v.as_str()) {
                let current_arch = if cfg!(target_arch = "x86_64") {
                    "x86_64"
                } else if cfg!(target_arch = "x86") {
                    "x86"
                } else if cfg!(target_arch = "aarch64") {
                    "arm64"
                } else {
                    ""
                };
                let normalized = match arch {
                    "amd64" => "x86_64",
                    "aarch64" => "arm64",
                    other => other,
                };
                if !current_arch.is_empty() && normalized != current_arch {
                    matches = false;
                }
            }
        }

        if matches {
            allowed = action == "allow";
        }
    }

    allowed
}

fn maven_to_path(coords: &str) -> Option<(String, String)> {
    // group:artifact:version[:classifier][@ext]
    let trimmed = coords.trim().trim_start_matches('[').trim_end_matches(']');
    let (coord_part, ext) = match trimmed.split_once('@') {
        Some((c, e)) if !e.is_empty() => (c, e),
        _ => (trimmed, "jar"),
    };
    let parts: Vec<&str> = coord_part.split(':').collect();
    if parts.len() < 3 {
        return None;
    }
    let group_path = parts[0].replace('.', "/");
    let artifact = parts[1];
    let version = parts[2];
    let (file_name, mut dedup_key) = if parts.len() >= 4 && !parts[3].is_empty() {
        let classifier = parts[3];
        (
            format!("{artifact}-{version}-{classifier}.{ext}"),
            format!("{}:{}:{}", parts[0], artifact, classifier),
        )
    } else {
        (
            format!("{artifact}-{version}.{ext}"),
            format!("{}:{}", parts[0], artifact),
        )
    };
    if ext != "jar" {
        dedup_key.push('@');
        dedup_key.push_str(ext);
    }
    let rel_path = format!("{group_path}/{artifact}/{version}/{file_name}");
    Some((rel_path, dedup_key))
}

async fn download_file(client: &Client, task: &DownloadTask) -> Result<(), String> {
    if let Ok(meta) = tokio::fs::metadata(&task.path).await {
        if let Some(expected) = task.expected_size {
            if meta.len() == expected {
                return Ok(());
            }
        } else if meta.len() > 0 {
            return Ok(());
        }
    }

    if let Some(parent) = task.path.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("Не удалось создать папку {}: {e}", parent.display()))?;
    }

    let mut last_err = String::new();
    let is_neoforge = task.url.starts_with(NEOFORGE_MAVEN_BASE);
    let max_attempts = if is_neoforge { 4 } else { 3 };
    for attempt in 0..max_attempts {
        let req_url = if is_neoforge {
            match attempt {
                0 => task.url.clone(),
                1 => task.url.replacen(NEOFORGE_MAVEN_BASE, CREEPERHOST_MAVEN_BASE, 1),
                2 => task.url.replacen(NEOFORGE_MAVEN_BASE, BMCLAPI_MAVEN_BASE, 1),
                _ => task.url.replacen(NEOFORGE_MAVEN_BASE, MAVEN_CENTRAL_BASE, 1),
            }
        } else {
            task.url.clone()
        };
        validate_download_url(&req_url)?;
        match client.get(&req_url).send().await {
            Ok(resp) if resp.status().is_success() => match resp.bytes().await {
                Ok(bytes) => {
                    if let Some(expected) = task.expected_size {
                        if bytes.len() as u64 != expected {
                            last_err = format!(
                                "Несовпадение размера для {req_url}: получено {} из {} байт",
                                bytes.len(),
                                expected
                            );
                            if attempt + 1 < max_attempts {
                                tokio::time::sleep(std::time::Duration::from_millis(
                                    300 * (attempt + 1) as u64,
                                ))
                                .await;
                            }
                            continue;
                        }
                    }
                    if let Some(expected_hash) = task.expected_sha1.as_deref().filter(|s| !s.is_empty()) {
                        if let Err(hash_err) = verify_sha1(&bytes, expected_hash) {
                            last_err = format!("Ошибка целостности {req_url}: {hash_err}");
                            if attempt + 1 < max_attempts {
                                tokio::time::sleep(std::time::Duration::from_millis(
                                    300 * (attempt + 1) as u64,
                                ))
                                .await;
                            }
                            continue;
                        }
                    }
                    let orig_name = task
                        .path
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("dl");
                    let tmp_path = task
                        .path
                        .with_file_name(format!("{orig_name}.{}.part", Uuid::new_v4().simple()));
                    if let Err(e) = tokio::fs::write(&tmp_path, &bytes).await {
                        let _ = tokio::fs::remove_file(&tmp_path).await;
                        return Err(format!("Ошибка записи {}: {e}", tmp_path.display()));
                    }
                    #[cfg(target_os = "windows")]
                    if tokio::fs::try_exists(&task.path).await.unwrap_or(false) {
                        let _ = tokio::fs::remove_file(&task.path).await;
                    }
                    if let Err(e) = tokio::fs::rename(&tmp_path, &task.path).await {
                        let _ = tokio::fs::remove_file(&tmp_path).await;
                        return Err(format!(
                            "Ошибка переименования {}: {e}",
                            task.path.display()
                        ));
                    }
                    return Ok(());
                }
                Err(e) => last_err = format!("Ошибка чтения тела {req_url}: {e}"),
            },
            Ok(resp) => {
                let status = resp.status();
                last_err = format!("HTTP {status} для {req_url}");
                // Do not waste retries on permanent 404/403/401/410 responses for non-mirror URLs
                if !is_neoforge && matches!(status.as_u16(), 401 | 403 | 404 | 410) {
                    return Err(last_err);
                }
                // For mirror list, immediately move to next mirror without sleeping on 404
                if is_neoforge && status.as_u16() == 404 {
                    continue;
                }
            }
            Err(e) => last_err = format!("Сетевая ошибка для {req_url}: {e}"),
        }
        if attempt + 1 < max_attempts {
            tokio::time::sleep(std::time::Duration::from_millis(
                400 * (attempt + 1) as u64,
            ))
            .await;
        }
    }

    Err(last_err)
}

async fn download_batch(
    app: &AppHandle,
    client: &Client,
    profile_id: &str,
    stage: &str,
    tasks: Vec<DownloadTask>,
    concurrency: usize,
) -> Result<(), String> {
    if tasks.is_empty() {
        return Ok(());
    }

    // Fast parallel disk pre-filter so already-present files never hit Tokio or create_dir_all
    let missing_tasks: Vec<DownloadTask> = tokio::task::spawn_blocking(move || {
        let threads = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4)
            .min(8);
        if tasks.len() < 32 || threads <= 1 {
            return tasks
                .into_iter()
                .filter(|t| {
                    if let Ok(meta) = fs::metadata(&t.path) {
                        if let Some(exp) = t.expected_size {
                            return meta.len() != exp;
                        }
                        return meta.len() == 0;
                    }
                    true
                })
                .collect();
        }
        let chunk_size = (tasks.len() + threads - 1) / threads;
        let mut results: Vec<DownloadTask> = Vec::new();
        std::thread::scope(|scope| {
            let handles: Vec<_> = tasks
                .chunks(chunk_size)
                .map(|chunk| {
                    scope.spawn(move || {
                        let mut miss = Vec::new();
                        for t in chunk {
                            let ok = fs::metadata(&t.path)
                                .map(|m| {
                                    t.expected_size
                                        .map(|e| m.len() == e)
                                        .unwrap_or(m.len() > 0)
                                })
                                .unwrap_or(false);
                            if !ok {
                                miss.push(t.clone());
                            }
                        }
                        miss
                    })
                })
                .collect();
            for h in handles {
                if let Ok(mut part) = h.join() {
                    results.append(&mut part);
                }
            }
        });
        results
    })
    .await
    .map_err(|e| format!("Ошибка проверки файлов: {e}"))?;

    let total = missing_tasks.len();
    if total == 0 {
        return Ok(());
    }

    // Pre-create unique parent directories once on blocking pool
    let dirs_to_create: HashSet<PathBuf> = missing_tasks
        .iter()
        .filter_map(|t| t.path.parent().map(|p| p.to_path_buf()))
        .collect();
    let _ = tokio::task::spawn_blocking(move || {
        for dir in dirs_to_create {
            let _ = fs::create_dir_all(dir);
        }
    })
    .await;

    emit_progress(app, profile_id, stage, 0, total);
    let done = Arc::new(AtomicUsize::new(0));
    let app_clone = app.clone();
    let pid = profile_id.to_string();
    let stage_str = stage.to_string();
    let emit_every = (total / 40).clamp(1, 20);

    let results: Vec<Result<(), String>> = stream::iter(missing_tasks)
        .map(|task| {
            let client = client.clone();
            let done = done.clone();
            let app = app_clone.clone();
            let pid = pid.clone();
            let stage_str = stage_str.clone();
            async move {
                let res = download_file(&client, &task).await;
                let current = done.fetch_add(1, Ordering::Relaxed) + 1;
                if current % emit_every == 0 || current == total {
                    emit_progress(&app, &pid, &stage_str, current, total);
                }
                res
            }
        })
        .buffer_unordered(concurrency)
        .collect()
        .await;

    for r in results {
        r?;
    }
    Ok(())
}

fn extract_native_jar(jar_path: &Path, natives_dir: &Path) -> Result<(), String> {
    fs::create_dir_all(natives_dir).map_err(|e| format!("Не удалось создать natives: {e}"))?;
    let file = fs::File::open(jar_path)
        .map_err(|e| format!("Не удалось открыть native jar {}: {e}", jar_path.display()))?;
    let mut archive = zip::ZipArchive::new(file)
        .map_err(|e| format!("Ошибка чтения zip {}: {e}", jar_path.display()))?;

    if archive.len() > MAX_ZIP_ENTRIES {
        return Err("Security block: native archive contains too many entries".to_string());
    }

    let mut total_bytes: u64 = 0;
    for i in 0..archive.len() {
        let mut entry = archive
            .by_index(i)
            .map_err(|e| format!("Ошибка чтения элемента zip: {e}"))?;
        let Some(enclosed) = entry.enclosed_name() else {
            return Err("Security block: Zip Slip detected in native archive".to_string());
        };
        let name = enclosed.to_string_lossy().replace('\\', "/");
        if entry.is_dir() || name.starts_with("META-INF/") {
            continue;
        }
        let lower = name.to_lowercase();
        if !(lower.ends_with(".dll")
            || lower.ends_with(".so")
            || lower.ends_with(".dylib")
            || lower.ends_with(".jnilib"))
        {
            continue;
        }
        if let Some(file_name) = enclosed.file_name() {
            let out_path = natives_dir.join(file_name);
            let mut buf = Vec::new();
            entry
                .read_to_end(&mut buf)
                .map_err(|e| format!("Ошибка извлечения {name}: {e}"))?;
            total_bytes += buf.len() as u64;
            if total_bytes > MAX_ZIP_TOTAL_BYTES {
                return Err("Security block: native archive exceeded safety size limit".to_string());
            }
            fs::write(&out_path, buf)
                .map_err(|e| format!("Ошибка записи {}: {e}", out_path.display()))?;
        }
    }
    Ok(())
}

fn collect_args(
    args_val: Option<&Value>,
    vars: &HashMap<&str, String>,
    out: &mut Vec<String>,
) {
    let Some(arr) = args_val.and_then(|v| v.as_array()) else {
        return;
    };

    for item in arr {
        if let Some(s) = item.as_str() {
            out.push(substitute_vars(s, vars));
        } else if let Some(obj) = item.as_object() {
            let rules = obj.get("rules").and_then(|v| v.as_array());
            // Skip arguments that have feature rules (not needed for normal play)
            let has_feature_rule = rules
                .map(|r| r.iter().any(|rule| rule.get("features").is_some()))
                .unwrap_or(false);
            if has_feature_rule {
                continue;
            }
            if !rules_allow(rules) {
                continue;
            }
            if let Some(val) = obj.get("value") {
                if let Some(s) = val.as_str() {
                    out.push(substitute_vars(s, vars));
                } else if let Some(list) = val.as_array() {
                    for v in list {
                        if let Some(s) = v.as_str() {
                            out.push(substitute_vars(s, vars));
                        }
                    }
                }
            }
        }
    }
}

fn substitute_vars(input: &str, vars: &HashMap<&str, String>) -> String {
    let mut result = input.to_string();
    for (k, v) in vars {
        let placeholder = format!("${{{k}}}");
        if result.contains(&placeholder) {
            result = result.replace(&placeholder, v);
        }
    }
    result
}

fn read_zip_entry_bytes(archive_path: &Path, entry_name: &str) -> Result<Vec<u8>, String> {
    let file = fs::File::open(archive_path)
        .map_err(|e| format!("Не удалось открыть архив {}: {e}", archive_path.display()))?;
    let mut archive = zip::ZipArchive::new(file)
        .map_err(|e| format!("Ошибка чтения ZIP {}: {e}", archive_path.display()))?;
    let clean = entry_name.trim_start_matches('/');
    let mut entry = archive
        .by_name(clean)
        .map_err(|e| format!("В архиве не найден файл {clean}: {e}"))?;
    let mut buf = Vec::new();
    entry
        .read_to_end(&mut buf)
        .map_err(|e| format!("Ошибка чтения {clean} из архива: {e}"))?;
    Ok(buf)
}

fn extract_zip_prefix(archive_path: &Path, prefix: &str, dest_dir: &Path) -> Result<(), String> {
    let file = fs::File::open(archive_path)
        .map_err(|e| format!("Не удалось открыть архив {}: {e}", archive_path.display()))?;
    let mut archive = zip::ZipArchive::new(file)
        .map_err(|e| format!("Ошибка чтения ZIP {}: {e}", archive_path.display()))?;

    if archive.len() > MAX_ZIP_ENTRIES {
        return Err("Security block: installer archive contains too many entries".to_string());
    }

    let mut total_bytes: u64 = 0;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        if entry.is_dir() {
            continue;
        }
        let Some(enclosed) = entry.enclosed_name() else {
            return Err("Security block: Zip Slip detected in installer archive".to_string());
        };
        let name = enclosed.to_string_lossy().replace('\\', "/");
        let Some(rest) = name.strip_prefix(prefix) else {
            continue;
        };
        let rel = rest.trim_start_matches('/');
        if rel.is_empty() || rel.contains("..") {
            continue;
        }
        let target = dest_dir.join(rel);
        if target.exists() {
            continue;
        }
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut buf = Vec::new();
        entry.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        total_bytes += buf.len() as u64;
        if total_bytes > MAX_ZIP_TOTAL_BYTES {
            return Err("Security block: installer archive exceeded safety size limit".to_string());
        }
        fs::write(&target, &buf).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn read_jar_main_class(jar_path: &Path) -> Result<String, String> {
    let bytes = read_zip_entry_bytes(jar_path, "META-INF/MANIFEST.MF")?;
    let text = String::from_utf8_lossy(&bytes);
    let mut unfolded = String::new();
    for line in text.lines() {
        let line = line.trim_end_matches('\r');
        if let Some(cont) = line.strip_prefix(' ') {
            unfolded.push_str(cont);
        } else {
            if !unfolded.is_empty() {
                unfolded.push('\n');
            }
            unfolded.push_str(line);
        }
    }
    for line in unfolded.lines() {
        if let Some(rest) = line.strip_prefix("Main-Class:") {
            let mc = rest.trim();
            if !mc.is_empty() {
                return Ok(mc.to_string());
            }
        }
    }
    Err(format!(
        "В MANIFEST.MF не найден Main-Class ({})",
        jar_path.display()
    ))
}

async fn download_maven_fallback(
    client: &Client,
    rel_path: &str,
    dest_path: &Path,
) -> Result<(), String> {
    if let Ok(meta) = tokio::fs::metadata(dest_path).await {
        if meta.len() > 0 {
            return Ok(());
        }
    }
    let bases = [
        CREEPERHOST_MAVEN_BASE,
        BMCLAPI_MAVEN_BASE,
        MAVEN_CENTRAL_BASE,
        MOJANG_MAVEN_BASE,
        NEOFORGE_MAVEN_BASE,
    ];
    let mut last_err = String::new();
    for base in bases {
        let url = format!("{}/{}", base.trim_end_matches('/'), rel_path);
        validate_download_url(&url)?;
        match client.get(&url).send().await {
            Ok(resp) if resp.status().is_success() => match resp.bytes().await {
                Ok(bytes) if !bytes.is_empty() => {
                    if let Some(parent) = dest_path.parent() {
                        tokio::fs::create_dir_all(parent)
                            .await
                            .map_err(|e| e.to_string())?;
                    }
                    let orig_name = dest_path
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("lib");
                    let tmp_path = dest_path
                        .with_file_name(format!("{orig_name}.{}.part", Uuid::new_v4().simple()));
                    tokio::fs::write(&tmp_path, &bytes)
                        .await
                        .map_err(|e| e.to_string())?;
                    #[cfg(target_os = "windows")]
                    if tokio::fs::try_exists(dest_path).await.unwrap_or(false) {
                        let _ = tokio::fs::remove_file(dest_path).await;
                    }
                    if let Err(e) = tokio::fs::rename(&tmp_path, dest_path).await {
                        let _ = tokio::fs::remove_file(&tmp_path).await;
                        return Err(e.to_string());
                    }
                    return Ok(());
                }
                Ok(_) => last_err = format!("Пустой ответ от {url}"),
                Err(e) => last_err = format!("Ошибка чтения {url}: {e}"),
            },
            Ok(resp) => last_err = format!("HTTP {} для {url}", resp.status()),
            Err(e) => last_err = format!("Сетевая ошибка для {url}: {e}"),
        }
    }
    Err(last_err)
}

async fn install_and_load_neoforge(
    app: &AppHandle,
    client: &Client,
    profile_id: &str,
    mc_version: &str,
    nf_ver: &str,
    versions_dir: &Path,
    libraries_dir: &Path,
    data_dir: &Path,
    client_jar_path: &Path,
    java_bin: &str,
    concurrency: usize,
    verify_hashes: bool,
) -> Result<Value, String> {
    let nf_dir = versions_dir.join(format!("neoforge-{nf_ver}"));
    let version_json_path = nf_dir.join(format!("neoforge-{nf_ver}.json"));
    let marker_path = nf_dir.join(".installed");

    if version_json_path.exists() && marker_path.exists() {
        if let Ok(txt) = fs::read_to_string(&version_json_path) {
            if let Ok(parsed) = serde_json::from_str::<Value>(&txt) {
                // Verify that processor-generated local libraries (empty url) still exist on disk
                let all_local_present = parsed
                    .get("libraries")
                    .and_then(|v| v.as_array())
                    .map(|libs| {
                        libs.iter().all(|lib| {
                            if let Some(art) = lib.pointer("/downloads/artifact") {
                                let url = art.get("url").and_then(|v| v.as_str()).unwrap_or("");
                                if url.is_empty() {
                                    if let Some(p) = art.get("path").and_then(|v| v.as_str()) {
                                        return libraries_dir.join(p).exists();
                                    }
                                }
                            }
                            true
                        })
                    })
                    .unwrap_or(true);
                if all_local_present {
                    return Ok(parsed);
                }
            }
        }
    }

    fs::create_dir_all(&nf_dir).map_err(|e| e.to_string())?;
    let installer_path = nf_dir.join(format!("neoforge-{nf_ver}-installer.jar"));
    let installer_url = format!(
        "{NEOFORGE_MAVEN_BASE}/net/neoforged/neoforge/{nf_ver}/neoforge-{nf_ver}-installer.jar"
    );

    emit_progress(app, profile_id, "Скачивание установщика NeoForge...", 0, 1);
    emit_log(app, "info", format!("Загрузка установщика NeoForge {nf_ver}..."));
    download_file(
        client,
        &DownloadTask {
            url: installer_url,
            path: installer_path.clone(),
            expected_size: None,
            expected_sha1: None,
        },
    )
    .await?;
    emit_progress(app, profile_id, "Скачивание установщика NeoForge...", 1, 1);

    extract_zip_prefix(&installer_path, "maven/", libraries_dir)?;

    let version_bytes = read_zip_entry_bytes(&installer_path, "version.json")?;
    let version_json: Value = serde_json::from_slice(&version_bytes)
        .map_err(|e| format!("Ошибка разбора version.json NeoForge: {e}"))?;
    write_atomic(&version_json_path, &version_bytes)?;

    let install_bytes = read_zip_entry_bytes(&installer_path, "install_profile.json")?;
    let install_profile: Value = serde_json::from_slice(&install_bytes)
        .map_err(|e| format!("Ошибка разбора install_profile.json NeoForge: {e}"))?;

    let mut proc_lib_tasks: Vec<DownloadTask> = Vec::new();
    let mut fallback_libs: Vec<(String, PathBuf)> = Vec::new();
    if let Some(libs) = install_profile.get("libraries").and_then(|v| v.as_array()) {
        for lib in libs {
            if let Some(artifact) = lib.pointer("/downloads/artifact") {
                let path_str = artifact.get("path").and_then(|v| v.as_str());
                let url_str = artifact.get("url").and_then(|v| v.as_str()).unwrap_or("");
                if let Some(p_str) = path_str {
                    let local_path = libraries_dir.join(p_str);
                    if !url_str.is_empty() {
                        proc_lib_tasks.push(DownloadTask {
                            url: url_str.to_string(),
                            path: local_path,
                            expected_size: artifact.get("size").and_then(|v| v.as_u64()),
                            expected_sha1: if verify_hashes {
                                artifact.get("sha1").and_then(|v| v.as_str()).map(|s| s.to_string())
                            } else {
                                None
                            },
                        });
                    } else if !local_path.exists() {
                        fallback_libs.push((p_str.to_string(), local_path));
                    }
                    continue;
                }
            }
            if let Some(name) = lib.get("name").and_then(|v| v.as_str()) {
                if let Some((rel_path, _)) = maven_to_path(name) {
                    let local_path = libraries_dir.join(&rel_path);
                    if !local_path.exists() {
                        fallback_libs.push((rel_path, local_path));
                    }
                }
            }
        }
    }

    if !proc_lib_tasks.is_empty() {
        download_batch(
            app,
            client,
            profile_id,
            "Загрузка инструментов NeoForge...",
            proc_lib_tasks,
            concurrency.min(6),
        )
        .await?;
    }
    if !fallback_libs.is_empty() {
        let fb_results: Vec<Result<(), String>> = stream::iter(fallback_libs)
            .map(|(rel, dest)| {
                let client = client.clone();
                async move { download_maven_fallback(&client, &rel, &dest).await }
            })
            .buffer_unordered(concurrency.min(8))
            .collect()
            .await;
        for r in fb_results {
            r?;
        }
    }

    let mut data_vars: HashMap<String, String> = HashMap::new();
    data_vars.insert("SIDE".to_string(), "client".to_string());
    data_vars.insert(
        "MINECRAFT_JAR".to_string(),
        client_jar_path.to_string_lossy().to_string(),
    );
    data_vars.insert("MINECRAFT_VERSION".to_string(), mc_version.to_string());
    data_vars.insert("ROOT".to_string(), data_dir.to_string_lossy().to_string());
    data_vars.insert(
        "INSTALLER".to_string(),
        installer_path.to_string_lossy().to_string(),
    );
    data_vars.insert(
        "LIBRARY_DIR".to_string(),
        libraries_dir.to_string_lossy().to_string(),
    );

    let extract_data_dir = nf_dir.join("installer_data");
    if let Some(data_map) = install_profile.get("data").and_then(|v| v.as_object()) {
        for (key, val_obj) in data_map {
            let Some(raw) = val_obj.get("client").and_then(|v| v.as_str()) else {
                continue;
            };
            let resolved = if raw.starts_with('[') && raw.ends_with(']') {
                if let Some((rel, _)) = maven_to_path(raw) {
                    libraries_dir.join(rel).to_string_lossy().to_string()
                } else {
                    raw.to_string()
                }
            } else if raw.starts_with('\'') && raw.ends_with('\'') && raw.len() >= 2 {
                // NeoForge/Forge install_profile.json wraps string literals in single quotes
                raw[1..raw.len() - 1].to_string()
            } else if raw.starts_with('/') {
                let rel = raw.trim_start_matches('/');
                if rel.contains("..") {
                    return Err(format!("Security block: unsafe data path '{raw}' in NeoForge installer"));
                }
                let out_path = extract_data_dir.join(rel);
                if !out_path.exists() {
                    let bytes = read_zip_entry_bytes(&installer_path, rel)?;
                    if let Some(parent) = out_path.parent() {
                        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
                    }
                    fs::write(&out_path, bytes).map_err(|e| e.to_string())?;
                }
                out_path.to_string_lossy().to_string()
            } else {
                raw.to_string()
            };
            data_vars.insert(key.clone(), resolved);
        }
    }

    let processors = install_profile
        .get("processors")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let client_processors: Vec<Value> = processors
        .into_iter()
        .filter(|p| {
            let Some(sides) = p.get("sides").and_then(|v| v.as_array()) else {
                return true;
            };
            sides.iter().any(|s| s.as_str() == Some("client"))
        })
        .collect();

    let total_procs = client_processors.len();
    let cp_sep = if cfg!(target_os = "windows") { ";" } else { ":" };

    for (idx, proc_obj) in client_processors.iter().enumerate() {
        emit_progress(
            app,
            profile_id,
            &format!("Установка NeoForge (процессор {}/{})...", idx + 1, total_procs),
            idx,
            total_procs.max(1),
        );

        let jar_coords = proc_obj
            .get("jar")
            .and_then(|v| v.as_str())
            .ok_or_else(|| "В процессоре NeoForge отсутствует поле jar".to_string())?;
        let (jar_rel, _) = maven_to_path(jar_coords)
            .ok_or_else(|| format!("Некорректные координаты jar: {jar_coords}"))?;
        let jar_path = libraries_dir.join(&jar_rel);
        if !jar_path.exists() {
            download_maven_fallback(client, &jar_rel, &jar_path).await?;
        }

        let main_class = read_jar_main_class(&jar_path)?;

        let mut cp_parts: Vec<String> = vec![jar_path.to_string_lossy().to_string()];
        if let Some(cp_arr) = proc_obj.get("classpath").and_then(|v| v.as_array()) {
            for item in cp_arr {
                if let Some(coords) = item.as_str() {
                    if let Some((rel, _)) = maven_to_path(coords) {
                        let p = libraries_dir.join(&rel);
                        if !p.exists() {
                            download_maven_fallback(client, &rel, &p).await?;
                        }
                        cp_parts.push(p.to_string_lossy().to_string());
                    }
                }
            }
        }
        let cp = cp_parts.join(cp_sep);

        let mut args: Vec<String> = Vec::new();
        if let Some(raw_args) = proc_obj.get("args").and_then(|v| v.as_array()) {
            for raw_arg in raw_args {
                let Some(arg_str) = raw_arg.as_str() else {
                    continue;
                };
                let mut val = arg_str.to_string();
                for (k, v) in &data_vars {
                    let ph = format!("{{{k}}}");
                    if val.contains(&ph) {
                        val = val.replace(&ph, v);
                    }
                }
                if val.starts_with('[') && val.ends_with(']') {
                    if let Some((rel, _)) = maven_to_path(&val) {
                        val = libraries_dir.join(rel).to_string_lossy().to_string();
                    }
                }
                args.push(val);
            }
        }

        let mut cmd = Command::new(java_bin);
        cmd.arg("-cp")
            .arg(&cp)
            .arg(&main_class)
            .args(&args)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        #[cfg(target_os = "windows")]
        cmd.creation_flags(CREATE_NO_WINDOW);

        let output = cmd
            .output()
            .await
            .map_err(|e| format!("Ошибка запуска процессора NeoForge ({main_class}): {e}"))?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            let stdout = String::from_utf8_lossy(&output.stdout);
            return Err(format!(
                "Процессор NeoForge {main_class} завершился с кодом {:?}: {} {}",
                output.status.code(),
                stderr.trim(),
                stdout.trim()
            ));
        }
    }

    emit_progress(
        app,
        profile_id,
        "Установка NeoForge завершена",
        total_procs.max(1),
        total_procs.max(1),
    );
    write_atomic(&marker_path, format!("neoforge-{nf_ver}").as_bytes())?;
    Ok(version_json)
}

pub async fn launch_profile(
    app: AppHandle,
    client: Client,
    running_game: Arc<Mutex<Option<RunningGame>>>,
    profiles_state: Arc<RwLock<Vec<Profile>>>,
    profile: Profile,
    settings: LauncherSettings,
    installed_javas: Vec<JavaInfo>,
) -> Result<(), String> {
    let profile_id = profile.id.clone();
    validate_version_id(&profile.mc_version)?;
    if let Some(lv) = profile.loader_version.as_deref().filter(|s| !s.is_empty()) {
        validate_version_id(lv)?;
    }
    let verify_hashes = settings.strict_hash_verification;
    emit_status(
        &app,
        Some(profile_id.clone()),
        "preparing",
        Some(format!("Подготовка {}...", profile.name)),
    );
    emit_log(
        &app,
        "info",
        format!(
            "Запуск профиля «{}» (Minecraft {} / {:?})",
            profile.name, profile.mc_version, profile.loader
        ),
    );

    let data_dir = PathBuf::from(&settings.data_dir);
    let versions_dir = data_dir.join("versions");
    let libraries_dir = data_dir.join("libraries");
    let assets_dir = data_dir.join("assets");
    let game_dir = instance_dir(&data_dir, profile_folder_key(&profile));
    let natives_dir = versions_dir.join(&profile.mc_version).join("natives");
    let concurrency = settings.download_concurrency.clamp(4, 64);

    let (r1, r2, r3, r4, r5) = tokio::join!(
        tokio::fs::create_dir_all(&versions_dir),
        tokio::fs::create_dir_all(&libraries_dir),
        tokio::fs::create_dir_all(&assets_dir),
        tokio::fs::create_dir_all(&game_dir),
        tokio::fs::create_dir_all(game_dir.join("mods")),
    );
    r1.map_err(|e| e.to_string())?;
    r2.map_err(|e| e.to_string())?;
    r3.map_err(|e| e.to_string())?;
    r4.map_err(|e| e.to_string())?;
    r5.map_err(|e| e.to_string())?;

    // 1. Fetch or load Vanilla version JSON
    emit_progress(&app, &profile_id, "Загрузка метаданных версии...", 0, 1);
    let vanilla_json_path = versions_dir
        .join(&profile.mc_version)
        .join(format!("{}.json", profile.mc_version));

    let vanilla_json: Value = if vanilla_json_path.exists() {
        let txt = tokio::fs::read_to_string(&vanilla_json_path)
            .await
            .map_err(|e| e.to_string())?;
        serde_json::from_str(&txt).map_err(|e| e.to_string())?
    } else {
        let manifest_resp = client
            .get(MOJANG_MANIFEST_URL)
            .send()
            .await
            .map_err(|e| format!("Ошибка загрузки манифеста Mojang: {e}"))?;
        if !manifest_resp.status().is_success() {
            return Err(format!(
                "Mojang вернул HTTP {} при загрузке манифеста",
                manifest_resp.status()
            ));
        }
        let manifest: MojangManifest = manifest_resp
            .json()
            .await
            .map_err(|e| format!("Ошибка JSON манифеста Mojang: {e}"))?;

        let ver = manifest
            .versions
            .into_iter()
            .find(|v| v.id == profile.mc_version)
            .ok_or_else(|| format!("Версия Minecraft {} не найдена", profile.mc_version))?;

        validate_download_url(&ver.url)?;
        let ver_resp = client
            .get(&ver.url)
            .send()
            .await
            .map_err(|e| format!("Ошибка загрузки JSON версии: {e}"))?;
        if !ver_resp.status().is_success() {
            return Err(format!(
                "Mojang вернул HTTP {} для версии {}",
                ver_resp.status(),
                profile.mc_version
            ));
        }
        let json_val: Value = ver_resp
            .json()
            .await
            .map_err(|e| format!("Ошибка разбора JSON версии: {e}"))?;

        let pretty = serde_json::to_string_pretty(&json_val).map_err(|e| e.to_string())?;
        write_atomic(&vanilla_json_path, pretty.as_bytes())?;
        json_val
    };

    // 1.5 Smart Java selection per Minecraft version
    let required_java_major = vanilla_json
        .pointer("/javaVersion/majorVersion")
        .and_then(|v| v.as_u64())
        .map(|n| n as u32);

    let java_bin = if let Some(custom_java) = profile
        .java_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        emit_log(
            &app,
            "info",
            format!("Используется Java из настроек сборки: {custom_java}"),
        );
        custom_java.to_string()
    } else if settings.auto_select_java {
        let rec = select_best_java(
            &profile.mc_version,
            required_java_major,
            &installed_javas,
            Some(&settings.java_path),
        );
        if let Some(best) = rec.selected {
            let level = if rec.status == "mismatch" {
                "warn"
            } else {
                "info"
            };
            emit_log(
                &app,
                level,
                format!(
                    "Автовыбор Java для MC {} (нужна Java {}): {} [{}]",
                    profile.mc_version, rec.required_major, rec.reason, best.path
                ),
            );
            best.path
        } else {
            emit_log(&app, "warn", rec.reason);
            if settings.java_path.trim().is_empty() {
                "java".to_string()
            } else {
                settings.java_path.clone()
            }
        }
    } else {
        let fallback = if settings.java_path.trim().is_empty() {
            "java".to_string()
        } else {
            settings.java_path.clone()
        };
        if let Some(req) = required_java_major {
            let check_path = fallback.clone();
            if let Ok(info) = tokio::task::spawn_blocking(move || check_java(&check_path)).await {
                if let Some(actual) = info.major_version {
                    if actual < req || (req == 8 && actual > 8) {
                        emit_log(
                            &app,
                            "warn",
                            format!(
                                "Внимание: для MC {} рекомендуется Java {}, но выбрана Java {} ({})",
                                profile.mc_version, req, actual, fallback
                            ),
                        );
                    }
                }
            }
        }
        fallback
    };

    // Validate Java binary early (before any NeoForge installer processors execute it)
    validate_java_binary_path(&java_bin)?;

    // 2. Prepare Client JAR, Asset Index, and Loader JSON in parallel!
    let client_jar_path = versions_dir
        .join(&profile.mc_version)
        .join(format!("{}.jar", profile.mc_version));
    let client_dl = vanilla_json
        .pointer("/downloads/client")
        .ok_or_else(|| "В манифесте отсутствует ссылка на клиентский JAR".to_string())?;
    let client_url = client_dl
        .get("url")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Некорректная ссылка на client.jar".to_string())?
        .to_string();
    let client_size = client_dl.get("size").and_then(|v| v.as_u64());
    let client_sha1 = if verify_hashes {
        client_dl.get("sha1").and_then(|v| v.as_str()).map(|s| s.to_string())
    } else {
        None
    };

    let asset_index_id = vanilla_json
        .pointer("/assetIndex/id")
        .and_then(|v| v.as_str())
        .unwrap_or("legacy")
        .to_string();
    let asset_index_url = vanilla_json
        .pointer("/assetIndex/url")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "В манифесте отсутствует assetIndex.url".to_string())?
        .to_string();
    let asset_index_size = vanilla_json
        .pointer("/assetIndex/size")
        .and_then(|v| v.as_u64());
    let asset_index_sha1 = if verify_hashes {
        vanilla_json
            .pointer("/assetIndex/sha1")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
    } else {
        None
    };
    let asset_index_path = assets_dir
        .join("indexes")
        .join(format!("{asset_index_id}.json"));

    emit_progress(&app, &profile_id, "Подготовка клиента и метаданных...", 0, 1);

    let client_task = DownloadTask {
        url: client_url,
        path: client_jar_path.clone(),
        expected_size: client_size,
        expected_sha1: client_sha1,
    };
    let asset_index_task = DownloadTask {
        url: asset_index_url,
        path: asset_index_path.clone(),
        expected_size: asset_index_size,
        expected_sha1: asset_index_sha1,
    };

    let loader_json: Option<Value> = match profile.loader {
        LoaderType::Fabric => {
            let fabric_fut = async {
                let loader_ver = match &profile.loader_version {
                    Some(v) if !v.is_empty() => v.clone(),
                    _ => {
                        let loaders = fetch_fabric_loaders(&client, &profile.mc_version).await?;
                        loaders
                            .into_iter()
                            .next()
                            .ok_or_else(|| {
                                format!("Нет доступного Fabric Loader для {}", profile.mc_version)
                            })?
                    }
                };

                let fabric_json_path = versions_dir
                    .join(format!("fabric-loader-{}-{}", loader_ver, profile.mc_version))
                    .join("fabric.json");

                let fj: Value = if fabric_json_path.exists() {
                    let txt = tokio::fs::read_to_string(&fabric_json_path)
                        .await
                        .map_err(|e| e.to_string())?;
                    serde_json::from_str(&txt).map_err(|e| e.to_string())?
                } else {
                    let url = format!(
                        "{FABRIC_META_BASE}/versions/loader/{}/{}/profile/json",
                        profile.mc_version, loader_ver
                    );
                    let resp = client
                        .get(&url)
                        .send()
                        .await
                        .map_err(|e| format!("Ошибка загрузки профиля Fabric: {e}"))?;
                    if !resp.status().is_success() {
                        return Err(format!(
                            "Fabric Meta вернул HTTP {} при загрузке профиля",
                            resp.status()
                        ));
                    }
                    let val: Value = resp
                        .json()
                        .await
                        .map_err(|e| format!("Ошибка разбора профиля Fabric: {e}"))?;

                    let pretty = serde_json::to_string_pretty(&val).map_err(|e| e.to_string())?;
                    write_atomic(&fabric_json_path, pretty.as_bytes())?;
                    val
                };
                Ok::<Value, String>(fj)
            };

            let (c_res, a_res, f_res) = tokio::join!(
                download_file(&client, &client_task),
                download_file(&client, &asset_index_task),
                fabric_fut
            );
            c_res?;
            a_res?;
            Some(f_res?)
        }
        LoaderType::Neoforge => {
            let (c_res, a_res) = tokio::join!(
                download_file(&client, &client_task),
                download_file(&client, &asset_index_task)
            );
            c_res?;
            a_res?;

            let nf_ver = match &profile.loader_version {
                Some(v) if !v.is_empty() => v.clone(),
                _ => {
                    let loaders = fetch_neoforge_loaders(&client, &profile.mc_version).await?;
                    loaders
                        .into_iter()
                        .next()
                        .ok_or_else(|| format!("Нет доступного NeoForge для {}", profile.mc_version))?
                }
            };
            let nj = install_and_load_neoforge(
                &app,
                &client,
                &profile_id,
                &profile.mc_version,
                &nf_ver,
                &versions_dir,
                &libraries_dir,
                &data_dir,
                &client_jar_path,
                &java_bin,
                concurrency,
                verify_hashes,
            )
            .await?;
            Some(nj)
        }
        LoaderType::Vanilla => {
            let (c_res, a_res) = tokio::join!(
                download_file(&client, &client_task),
                download_file(&client, &asset_index_task)
            );
            c_res?;
            a_res?;
            None
        }
    };
    emit_progress(&app, &profile_id, "Клиент и метаданные готовы", 1, 1);

    // 4. Collect Libraries (Mod loader first so its newer ASM/libs take priority when deduplicating)
    let mut lib_tasks: Vec<DownloadTask> = Vec::new();
    let mut native_jars: Vec<PathBuf> = Vec::new();
    let mut classpath_entries: Vec<PathBuf> = Vec::new();
    let mut seen_artifacts: HashSet<String> = HashSet::new();

    if let Some(lj) = &loader_json {
        if let Some(libs) = lj.get("libraries").and_then(|v| v.as_array()) {
            for lib in libs {
                let rules = lib.get("rules").and_then(|v| v.as_array());
                if !rules_allow(rules) {
                    continue;
                }

                let dedup_key = lib
                    .get("name")
                    .and_then(|v| v.as_str())
                    .and_then(|n| maven_to_path(n).map(|(_, k)| k));

                if let Some(artifact) = lib.pointer("/downloads/artifact") {
                    if let Some(path_str) = artifact.get("path").and_then(|v| v.as_str()) {
                        let should_add = match &dedup_key {
                            Some(k) => seen_artifacts.insert(k.clone()),
                            None => true,
                        };
                        if should_add {
                            let local_path = libraries_dir.join(path_str);
                            classpath_entries.push(local_path.clone());
                            let url_str = artifact
                                .get("url")
                                .and_then(|v| v.as_str())
                                .unwrap_or("");
                            if !url_str.is_empty() {
                                lib_tasks.push(DownloadTask {
                                    url: url_str.to_string(),
                                    path: local_path,
                                    expected_size: artifact.get("size").and_then(|v| v.as_u64()),
                                    expected_sha1: if verify_hashes {
                                        artifact.get("sha1").and_then(|v| v.as_str()).map(|s| s.to_string())
                                    } else {
                                        None
                                    },
                                });
                            }
                        }
                        continue;
                    }
                }

                if let Some(name) = lib.get("name").and_then(|v| v.as_str()) {
                    let default_maven = if profile.loader == LoaderType::Neoforge {
                        NEOFORGE_MAVEN_BASE
                    } else {
                        "https://maven.fabricmc.net/"
                    };
                    let base_url = lib
                        .get("url")
                        .and_then(|v| v.as_str())
                        .unwrap_or(default_maven);
                    if let Some((rel_path, key)) = maven_to_path(name) {
                        if seen_artifacts.insert(key) {
                            let full_url = format!("{}/{}", base_url.trim_end_matches('/'), rel_path);
                            let local_path = libraries_dir.join(&rel_path);
                            classpath_entries.push(local_path.clone());
                            lib_tasks.push(DownloadTask {
                                url: full_url,
                                path: local_path,
                                expected_size: None,
                                expected_sha1: None,
                            });
                        }
                    }
                }
            }
        }
    }

    if let Some(libs) = vanilla_json.get("libraries").and_then(|v| v.as_array()) {
        let os_key = current_os_name();
        for lib in libs {
            let rules = lib.get("rules").and_then(|v| v.as_array());
            if !rules_allow(rules) {
                continue;
            }

            let dedup_key = lib
                .get("name")
                .and_then(|v| v.as_str())
                .and_then(|n| maven_to_path(n).map(|(_, k)| k));

            if let Some(artifact) = lib.pointer("/downloads/artifact") {
                if let (Some(path_str), Some(url_str)) = (
                    artifact.get("path").and_then(|v| v.as_str()),
                    artifact.get("url").and_then(|v| v.as_str()),
                ) {
                    let should_add = match &dedup_key {
                        Some(k) => seen_artifacts.insert(k.clone()),
                        None => true,
                    };
                    if should_add {
                        let local_path = libraries_dir.join(path_str);
                        classpath_entries.push(local_path.clone());
                        lib_tasks.push(DownloadTask {
                            url: url_str.to_string(),
                            path: local_path,
                            expected_size: artifact.get("size").and_then(|v| v.as_u64()),
                            expected_sha1: if verify_hashes {
                                artifact.get("sha1").and_then(|v| v.as_str()).map(|s| s.to_string())
                            } else {
                                None
                            },
                        });
                    }
                }
            }

            // Native classifiers (mainly for older MC versions)
            if let Some(natives_map) = lib.get("natives").and_then(|v| v.as_object()) {
                if let Some(classifier_raw) = natives_map.get(os_key).and_then(|v| v.as_str()) {
                    let classifier = classifier_raw.replace("${arch}", "64");
                    if let Some(clf) = lib
                        .pointer(&format!("/downloads/classifiers/{classifier}"))
                    {
                        if let (Some(path_str), Some(url_str)) = (
                            clf.get("path").and_then(|v| v.as_str()),
                            clf.get("url").and_then(|v| v.as_str()),
                        ) {
                            let local_path = libraries_dir.join(path_str);
                            native_jars.push(local_path.clone());
                            lib_tasks.push(DownloadTask {
                                url: url_str.to_string(),
                                path: local_path,
                                expected_size: clf.get("size").and_then(|v| v.as_u64()),
                                expected_sha1: if verify_hashes {
                                    clf.get("sha1").and_then(|v| v.as_str()).map(|s| s.to_string())
                                } else {
                                    None
                                },
                            });
                        }
                    }
                }
            }
        }
    }

    emit_log(
        &app,
        "info",
        format!("Проверка и загрузка библиотек ({} шт.)...", lib_tasks.len()),
    );
    download_batch(
        &app,
        &client,
        &profile_id,
        "Загрузка библиотек...",
        lib_tasks,
        concurrency,
    )
    .await?;

    // Extract native DLLs off the async runtime (cached via stamp file to skip on repeat launches)
    if !native_jars.is_empty() {
        let nj_list = native_jars;
        let nd = natives_dir.clone();
        tokio::task::spawn_blocking(move || -> Result<(), String> {
            let mut sig_parts: Vec<String> = nj_list
                .iter()
                .map(|p| {
                    let len = fs::metadata(p).map(|m| m.len()).unwrap_or(0);
                    format!(
                        "{}:{len}",
                        p.file_name().and_then(|n| n.to_str()).unwrap_or("")
                    )
                })
                .collect();
            sig_parts.sort();
            let signature = sig_parts.join("|");
            let stamp_path = nd.join(".natives-ok");
            if fs::read_to_string(&stamp_path)
                .map(|s| s.trim() == signature)
                .unwrap_or(false)
            {
                return Ok(());
            }

            if nd.exists() {
                let _ = fs::remove_dir_all(&nd);
            }
            fs::create_dir_all(&nd).map_err(|e| format!("Failed to recreate natives dir: {e}"))?;

            for nj in &nj_list {
                if nj.exists() {
                    extract_native_jar(nj, &nd)?;
                }
            }
            let _ = fs::write(&stamp_path, signature);
            Ok(())
        })
        .await
        .map_err(|e| format!("Ошибка задачи извлечения natives: {e}"))??;
    }

    // Add vanilla client jar to classpath for Vanilla & Fabric.
    // NeoForge 1.20.2+ loads its own patched SRG/extra client JARs via BootstrapLauncher/FML;
    // putting vanilla <mc_version>.jar on -cp causes JPMS split-package ResolutionException crashes.
    if profile.loader != LoaderType::Neoforge {
        classpath_entries.push(client_jar_path);
    }

    // 5. Verify & Download Assets (parallel multi-core check)
    let asset_index_text = tokio::fs::read_to_string(&asset_index_path)
        .await
        .map_err(|e| e.to_string())?;
    let assets_dir_clone = assets_dir.clone();
    let asset_tasks: Vec<DownloadTask> = tokio::task::spawn_blocking(move || -> Result<Vec<DownloadTask>, String> {
        let asset_index_json: Value =
            serde_json::from_str(&asset_index_text).map_err(|e| e.to_string())?;

        let mut candidates: Vec<(String, PathBuf, Option<u64>, Option<String>)> = Vec::new();
        let mut seen_hashes: HashSet<String> = HashSet::new();
        if let Some(objects) = asset_index_json.get("objects").and_then(|v| v.as_object()) {
            let objects_dir = assets_dir_clone.join("objects");
            candidates.reserve(objects.len());
            for obj in objects.values() {
                let Some(hash) = obj.get("hash").and_then(|v| v.as_str()) else {
                    continue;
                };
                if hash.len() < 2 || !seen_hashes.insert(hash.to_string()) {
                    continue;
                }
                let prefix = &hash[0..2];
                let local_path = objects_dir.join(prefix).join(hash);
                let expected_size = obj.get("size").and_then(|v| v.as_u64());
                let expected_sha1 = if verify_hashes {
                    Some(hash.to_string())
                } else {
                    None
                };
                candidates.push((format!("{RESOURCES_BASE}/{prefix}/{hash}"), local_path, expected_size, expected_sha1));
            }
        }

        let threads = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4)
            .min(8);
        let chunk_size = (candidates.len() + threads - 1) / threads.max(1);
        let mut tasks: Vec<DownloadTask> = Vec::new();

        if chunk_size == 0 {
            return Ok(tasks);
        }

        std::thread::scope(|scope| {
            let handles: Vec<_> = candidates
                .chunks(chunk_size)
                .map(|chunk| {
                    scope.spawn(move || {
                        let mut miss = Vec::new();
                        for (url, local_path, expected_size, expected_sha1) in chunk {
                            let ok = fs::metadata(local_path)
                                .map(|m| expected_size.map(|s| m.len() == s).unwrap_or(m.len() > 0))
                                .unwrap_or(false);
                            if !ok {
                                miss.push(DownloadTask {
                                    url: url.clone(),
                                    path: local_path.clone(),
                                    expected_size: *expected_size,
                                    expected_sha1: expected_sha1.clone(),
                                });
                            }
                        }
                        miss
                    })
                })
                .collect();
            for h in handles {
                if let Ok(mut part) = h.join() {
                    tasks.append(&mut part);
                }
            }
        });

        Ok(tasks)
    })
    .await
    .map_err(|e| format!("Ошибка проверки ассетов: {e}"))??;

    if !asset_tasks.is_empty() {
        emit_log(
            &app,
            "info",
            format!("Загрузка ресурсов игры ({} файлов)...", asset_tasks.len()),
        );
        download_batch(
            &app,
            &client,
            &profile_id,
            "Загрузка ресурсов (ассетов)...",
            asset_tasks,
            concurrency,
        )
        .await?;
    } else {
        emit_log(&app, "info", "Все ресурсы игры уже на диске.");
    }

    // 6. Build JVM and Game arguments
    let cp_sep = if cfg!(target_os = "windows") { ";" } else { ":" };
    let classpath = classpath_entries
        .iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect::<Vec<_>>()
        .join(cp_sep);

    let username = sanitize_username(&settings.username);

    let offline_uuid = crate::security::minecraft_offline_uuid(&username);

    let version_name = loader_json
        .as_ref()
        .and_then(|f| f.get("id").and_then(|v| v.as_str()))
        .unwrap_or(&profile.mc_version)
        .to_string();

    let mut vars: HashMap<&str, String> = HashMap::new();
    vars.insert("auth_player_name", username.clone());
    vars.insert("version_name", version_name);
    vars.insert("game_directory", game_dir.to_string_lossy().to_string());
    vars.insert("assets_root", assets_dir.to_string_lossy().to_string());
    vars.insert("game_assets", assets_dir.to_string_lossy().to_string());
    vars.insert("assets_index_name", asset_index_id);
    vars.insert("auth_uuid", offline_uuid);
    vars.insert("auth_access_token", "0".to_string());
    vars.insert("auth_session", "0".to_string());
    vars.insert("user_type", "legacy".to_string());
    vars.insert("version_type", "Campfire".to_string());
    vars.insert(
        "natives_directory",
        natives_dir.to_string_lossy().to_string(),
    );
    vars.insert("launcher_name", "Campfire Launcher".to_string());
    vars.insert("launcher_version", env!("CARGO_PKG_VERSION").to_string());
    vars.insert("classpath", classpath);
    vars.insert("classpath_separator", cp_sep.to_string());
    vars.insert("library_directory", libraries_dir.to_string_lossy().to_string());
    vars.insert("clientid", "campfire".to_string());
    vars.insert("auth_xuid", "0".to_string());
    vars.insert("user_properties", "{}".to_string());

    let ram_mb = profile.ram_mb.unwrap_or(settings.ram_mb).max(1024);

    let raw_custom_jvm = profile
        .custom_jvm_args
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(&settings.custom_jvm_args);

    let (safe_custom_args, blocked_args) = sanitize_jvm_args(raw_custom_jvm);
    let user_has_gc = safe_custom_args.iter().any(|a| {
        let l = a.to_ascii_lowercase();
        l.starts_with("-xx:+use") && l.ends_with("gc")
    });
    let user_has_xms = safe_custom_args
        .iter()
        .any(|a| a.to_ascii_lowercase().starts_with("-xms"));

    let mut jvm_args: Vec<String> = vec![format!("-Xmx{ram_mb}M")];
    if !user_has_xms {
        jvm_args.push("-Xms512M".to_string());
    }
    if !user_has_gc {
        jvm_args.push("-XX:+UnlockExperimentalVMOptions".to_string());
        jvm_args.push("-XX:+UseG1GC".to_string());
    }

    if !blocked_args.is_empty() {
        emit_log(
            &app,
            "warn",
            format!(
                "Security Shield: blocked unsafe JVM flags: {}",
                blocked_args.join(", ")
            ),
        );
    }
    jvm_args.extend(safe_custom_args);

    if vanilla_json.pointer("/arguments/jvm").is_some() {
        collect_args(vanilla_json.pointer("/arguments/jvm"), &vars, &mut jvm_args);
    } else {
        jvm_args.push(format!(
            "-Djava.library.path={}",
            natives_dir.to_string_lossy()
        ));
        jvm_args.push("-cp".to_string());
        jvm_args.push(vars.get("classpath").cloned().unwrap_or_default());
    }

    if let Some(lj) = &loader_json {
        collect_args(lj.pointer("/arguments/jvm"), &vars, &mut jvm_args);
    }

    // Ensure NeoForge's -DignoreList also includes the vanilla <mc_version>.jar just in case
    if profile.loader == LoaderType::Neoforge {
        let vanilla_jar_name = format!("{}.jar", profile.mc_version);
        for arg in &mut jvm_args {
            if arg.starts_with("-DignoreList=") && !arg.contains(&vanilla_jar_name) {
                arg.push(',');
                arg.push_str(&vanilla_jar_name);
            }
        }
    }

    let main_class = loader_json
        .as_ref()
        .and_then(|f| f.get("mainClass").and_then(|v| v.as_str()))
        .or_else(|| vanilla_json.get("mainClass").and_then(|v| v.as_str()))
        .ok_or_else(|| "Main class not found for launch".to_string())?
        .to_string();

    let mut game_args: Vec<String> = Vec::new();
    if vanilla_json.pointer("/arguments/game").is_some() {
        collect_args(
            vanilla_json.pointer("/arguments/game"),
            &vars,
            &mut game_args,
        );
    } else if let Some(legacy) = vanilla_json
        .get("minecraftArguments")
        .and_then(|v| v.as_str())
    {
        for token in legacy.split_whitespace() {
            game_args.push(substitute_vars(token, &vars));
        }
    }

    if let Some(lj) = &loader_json {
        collect_args(lj.pointer("/arguments/game"), &vars, &mut game_args);
    }

    let eff_fullscreen = profile.fullscreen.unwrap_or(settings.fullscreen);
    let eff_width = profile.window_width.unwrap_or(settings.window_width);
    let eff_height = profile.window_height.unwrap_or(settings.window_height);
    if eff_fullscreen {
        game_args.push("--fullscreen".to_string());
    } else if eff_width >= 640 && eff_height >= 480 {
        game_args.push("--width".to_string());
        game_args.push(eff_width.to_string());
        game_args.push("--height".to_string());
        game_args.push(eff_height.to_string());
    }

    // 7. Validate Java binary & spawn process
    validate_java_binary_path(&java_bin)?;
    emit_progress(&app, &profile_id, "Launching Minecraft...", 1, 1);
    emit_log(
        &app,
        "info",
        format!("Launching Java: {java_bin} (RAM: {ram_mb} MB, Main: {main_class})"),
    );

    let mut cmd = Command::new(&java_bin);
    cmd.current_dir(&game_dir)
        .args(&jvm_args)
        .arg(&main_class)
        .args(&game_args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to start Java ({java_bin}): {e}"))?;

    let session_start = std::time::Instant::now();

    // Update last_played timestamp in cache and persist off the async lock
    let profiles_snapshot = {
        let mut profiles = profiles_state.write().await;
        if let Some(p) = profiles.iter_mut().find(|p| p.id == profile.id) {
            p.last_played = Some(Local::now().to_rfc3339());
            Some(profiles.clone())
        } else {
            None
        }
    };
    if let Some(snapshot) = profiles_snapshot {
        let app_save = app.clone();
        tokio::spawn(async move {
            if let Ok(Err(e)) = tokio::task::spawn_blocking(move || save_profiles(&snapshot)).await {
                emit_log(&app_save, "warn", format!("Failed to save launch timestamp: {e}"));
            }
        });
    }

    let pid = child.id();
    {
        let mut guard = running_game.lock().await;
        *guard = Some(RunningGame::Running {
            profile_id: profile_id.clone(),
            pid,
        });
    }

    emit_status(
        &app,
        Some(profile_id.clone()),
        "running",
        Some(format!("{} running", profile.name)),
    );

    if settings.close_on_launch {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.minimize();
        }
    }

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();

    let app_out = app.clone();
    if let Some(out) = stdout {
        tokio::spawn(async move {
            let mut reader = BufReader::new(out).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                let level = if line.contains("ERROR") || line.contains("Exception") {
                    "error"
                } else if line.contains("WARN") {
                    "warn"
                } else {
                    "info"
                };
                emit_log(&app_out, level, line);
            }
        });
    }

    let app_err = app.clone();
    if let Some(err) = stderr {
        tokio::spawn(async move {
            let mut reader = BufReader::new(err).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                emit_log(&app_err, "error", line);
            }
        });
    }

    let app_wait = app.clone();
    let running_clone = running_game.clone();
    let profiles_for_exit = profiles_state.clone();
    let pid_for_playtime = profile_id.clone();
    tokio::spawn(async move {
        let exit = child.wait().await;
        let elapsed_secs = session_start.elapsed().as_secs();
        {
            let mut guard = running_clone.lock().await;
            *guard = None;
        }
        if elapsed_secs > 0 {
            let snap = {
                let mut profs = profiles_for_exit.write().await;
                if let Some(p) = profs.iter_mut().find(|p| p.id == pid_for_playtime) {
                    p.playtime_seconds = p.playtime_seconds.saturating_add(elapsed_secs);
                    Some(profs.clone())
                } else {
                    None
                }
            };
            if let Some(s) = snap {
                let _ = tokio::task::spawn_blocking(move || save_profiles(&s)).await;
            }
        }
        match exit {
            Ok(status) => {
                emit_log(
                    &app_wait,
                    if status.success() { "info" } else { "warn" },
                    format!("Minecraft process exited (code: {:?})", status.code()),
                );
            }
            Err(e) => {
                emit_log(&app_wait, "error", format!("Process wait error: {e}"));
            }
        }
        emit_status(&app_wait, None, "idle", None);
    });

    Ok(())
}

pub async fn stop_running_game(
    app: &AppHandle,
    running_game: &Arc<Mutex<Option<RunningGame>>>,
) -> Result<(), String> {
    let pid_opt = {
        let guard = running_game.lock().await;
        match guard.as_ref() {
            Some(g) if g.is_preparing() => {
                return Err("Game is still preparing to launch".to_string());
            }
            Some(g) => g.pid(),
            None => None,
        }
    };

    let Some(pid) = pid_opt else {
        return Err("No running game instance".to_string());
    };

    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("taskkill");
        cmd.args(["/PID", &pid.to_string(), "/T", "/F"]);
        cmd.creation_flags(CREATE_NO_WINDOW);
        let _ = cmd.output().await;
    }
    #[cfg(not(target_os = "windows"))]
    {
        // Send graceful SIGTERM first, then escalate to SIGKILL if still alive after 1.5s
        let _ = Command::new("kill")
            .args(["-15", &pid.to_string()])
            .output()
            .await;
        tokio::time::sleep(std::time::Duration::from_millis(1500)).await;
        let still_running = running_game.lock().await.is_some();
        if still_running {
            let _ = Command::new("kill")
                .args(["-9", &pid.to_string()])
                .output()
                .await;
        }
    }

    emit_log(app, "warn", format!("Game process (PID {pid}) stopped by user."));
    Ok(())
}
