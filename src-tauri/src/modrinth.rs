use crate::config::{instance_dir, mods_dir, write_atomic};
use crate::models::{
    InstallModResult, InstalledMod, ModMetaEntry, ModrinthHit, ModrinthSearchResponse,
};
use crate::security::{
    sha512_file, sha512_hex, validate_download_url, verify_sha1, verify_sha512, ModAuditEntry,
    ModAuditReport,
};
use reqwest::Client;
use serde::Deserialize;
use std::collections::{HashMap, HashSet, VecDeque};
use std::fs;
use std::path::{Component, Path, PathBuf};
use uuid::Uuid;

fn validate_file_name(file_name: &str) -> Result<(), String> {
    let mut comps = Path::new(file_name).components();
    match (comps.next(), comps.next()) {
        (Some(Component::Normal(_)), None) if !file_name.is_empty() => Ok(()),
        _ => Err(format!("Некорректное имя файла: {file_name}")),
    }
}

fn validate_project_id(id: &str) -> Result<(), String> {
    let trimmed = id.trim();
    if trimmed.is_empty()
        || trimmed.len() > 64
        || !trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
    {
        return Err(format!("Некорректный идентификатор проекта Modrinth: {id}"));
    }
    Ok(())
}

const MODRINTH_API: &str = "https://api.modrinth.com/v2";

#[derive(Deserialize)]
struct RawSearchResponse {
    hits: Vec<RawSearchHit>,
    total_hits: u64,
    offset: u64,
    limit: u64,
}

#[derive(Deserialize)]
struct RawSearchHit {
    project_id: String,
    slug: String,
    title: String,
    description: String,
    author: String,
    downloads: u64,
    icon_url: Option<String>,
    categories: Vec<String>,
    versions: Vec<String>,
}

#[derive(Deserialize)]
struct RawProject {
    id: String,
    title: String,
    description: String,
    icon_url: Option<String>,
}

#[derive(Deserialize)]
struct RawVersion {
    id: String,
    project_id: String,
    version_number: String,
    #[serde(default)]
    version_type: Option<String>,
    files: Vec<RawVersionFile>,
    dependencies: Vec<RawDependency>,
}

#[derive(Deserialize)]
struct RawFileHashes {
    #[serde(default)]
    sha512: Option<String>,
    #[serde(default)]
    sha1: Option<String>,
}

#[derive(Deserialize)]
struct RawVersionFile {
    url: String,
    filename: String,
    primary: bool,
    #[serde(default)]
    hashes: Option<RawFileHashes>,
}

#[derive(Deserialize)]
struct RawDependency {
    project_id: Option<String>,
    version_id: Option<String>,
    dependency_type: String,
}

fn meta_path(data_dir: &Path, profile_id: &str) -> PathBuf {
    instance_dir(data_dir, profile_id).join(".campfire-mods.json")
}

fn load_mod_meta(data_dir: &Path, profile_id: &str) -> Vec<ModMetaEntry> {
    let path = meta_path(data_dir, profile_id);
    if let Ok(txt) = fs::read_to_string(path) {
        if let Ok(entries) = serde_json::from_str::<Vec<ModMetaEntry>>(&txt) {
            return entries;
        }
    }
    Vec::new()
}

fn save_mod_meta(data_dir: &Path, profile_id: &str, entries: &[ModMetaEntry]) -> Result<(), String> {
    let path = meta_path(data_dir, profile_id);
    let json = serde_json::to_string_pretty(entries).map_err(|e| e.to_string())?;
    write_atomic(&path, json.as_bytes())
}

pub async fn search_mods(
    client: &Client,
    query: &str,
    mc_version: &str,
    loader: &str,
    sort: &str,
    offset: u64,
    limit: u64,
    project_type: &str,
) -> Result<ModrinthSearchResponse, String> {
    let ptype = match project_type {
        "resourcepack" | "shader" | "datapack" => project_type,
        _ => "mod",
    };

    let mut facet_list: Vec<Vec<String>> = vec![vec![format!("project_type:{ptype}")]];
    if !mc_version.trim().is_empty() {
        facet_list.push(vec![format!("versions:{mc_version}")]);
    }
    if ptype == "mod" {
        match loader {
            "neoforge" | "fabric" | "forge" | "quilt" => {
                facet_list.push(vec![format!("categories:{loader}")]);
            }
            _ => {}
        }
    }
    let facets = serde_json::to_string(&facet_list).map_err(|e| e.to_string())?;

    let index = match sort {
        "downloads" | "follows" | "newest" | "updated" | "relevance" => sort,
        _ => "relevance",
    };

    let resp = client
        .get(format!("{MODRINTH_API}/search"))
        .query(&[
            ("query", query),
            ("facets", &facets),
            ("index", index),
            ("offset", &offset.to_string()),
            ("limit", &limit.to_string()),
        ])
        .send()
        .await
        .map_err(|e| format!("Modrinth API request error: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Modrinth API returned HTTP {}", resp.status()));
    }

    let raw: RawSearchResponse = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Modrinth response: {e}"))?;

    Ok(ModrinthSearchResponse {
        hits: raw
            .hits
            .into_iter()
            .map(|h| ModrinthHit {
                project_id: h.project_id,
                slug: h.slug,
                title: h.title,
                description: h.description,
                author: h.author,
                downloads: h.downloads,
                icon_url: h.icon_url,
                categories: h.categories,
                versions: h.versions,
            })
            .collect(),
        total_hits: raw.total_hits,
        offset: raw.offset,
        limit: raw.limit,
    })
}

const MAX_MOD_FILE_BYTES: u64 = 128 * 1024 * 1024;

pub async fn install_mod_with_deps(
    client: &Client,
    data_dir: &Path,
    profile_id: &str,
    mc_version: &str,
    loader: &str,
    project_id: &str,
    strict_hash: bool,
    force_update: bool,
) -> Result<InstallModResult, String> {
    let loader_slug = match loader {
        "neoforge" => "neoforge",
        "fabric" => "fabric",
        "forge" => "forge",
        "quilt" => "quilt",
        other => return Err(format!("Unsupported mod loader: {other}")),
    };
    let loader_display = match loader_slug {
        "neoforge" => "NeoForge",
        "fabric" => "Fabric",
        "forge" => "Forge",
        "quilt" => "Quilt",
        _ => loader_slug,
    };
    let m_dir = mods_dir(data_dir, profile_id);
    fs::create_dir_all(&m_dir).map_err(|e| format!("Failed to create mods folder: {e}"))?;

    let mut meta = load_mod_meta(data_dir, profile_id);
    let mut installed_projects: HashSet<String> = meta
        .iter()
        .filter(|e| {
            m_dir.join(&e.file_name).exists()
                || m_dir.join(format!("{}.disabled", e.file_name)).exists()
        })
        .map(|e| e.project_id.clone())
        .collect();

    let mut queue: VecDeque<String> = VecDeque::new();
    let mut visited: HashSet<String> = HashSet::new();
    queue.push_back(project_id.to_string());

    let mut installed_names = Vec::new();
    let mut skipped_names = Vec::new();

    while let Some(pid) = queue.pop_front() {
        validate_project_id(&pid)?;
        if !visited.insert(pid.clone()) {
            continue;
        }
        let is_root = pid == project_id;
        if !(force_update && is_root) && installed_projects.contains(&pid) {
            if let Some(existing) = meta.iter().find(|m| m.project_id == pid) {
                skipped_names.push(existing.name.clone());
            }
            continue;
        }

        // Fetch project info and compatible versions in parallel
        let loaders_param = serde_json::to_string(&[loader_slug]).map_err(|e| e.to_string())?;
        let versions_param = serde_json::to_string(&[mc_version]).map_err(|e| e.to_string())?;
        let proj_fut = client.get(format!("{MODRINTH_API}/project/{pid}")).send();
        let ver_fut = client
            .get(format!("{MODRINTH_API}/project/{pid}/version"))
            .query(&[
                ("loaders", loaders_param.as_str()),
                ("game_versions", versions_param.as_str()),
            ])
            .send();

        let (proj_res, ver_res) = tokio::join!(proj_fut, ver_fut);

        let proj_resp =
            proj_res.map_err(|e| format!("Не удалось получить данные проекта {pid}: {e}"))?;
        if !proj_resp.status().is_success() {
            return Err(format!(
                "Modrinth вернул HTTP {} для проекта {pid}",
                proj_resp.status()
            ));
        }

        let ver_resp =
            ver_res.map_err(|e| format!("Не удалось получить версии мода {pid}: {e}"))?;
        if !ver_resp.status().is_success() {
            return Err(format!(
                "Modrinth вернул HTTP {} для версий {pid}",
                ver_resp.status()
            ));
        }

        let (project_res, versions_res) =
            tokio::join!(proj_resp.json::<RawProject>(), ver_resp.json::<Vec<RawVersion>>());

        let project =
            project_res.map_err(|e| format!("Ошибка JSON проекта {pid}: {e}"))?;
        let versions =
            versions_res.map_err(|e| format!("Ошибка JSON версий {}: {e}", project.title))?;

        // Prefer stable "release" build if available, otherwise newest compatible version
        let chosen = {
            let release_idx = versions
                .iter()
                .position(|v| v.version_type.as_deref() == Some("release"));
            match release_idx {
                Some(idx) => versions.into_iter().nth(idx),
                None => versions.into_iter().next(),
            }
        }
        .ok_or_else(|| {
            format!(
                "Не найдена совместимая версия мода «{}» для {loader_display} {mc_version}",
                project.title
            )
        })?;

        let file = chosen
            .files
            .iter()
            .find(|f| f.primary)
            .or_else(|| chosen.files.first())
            .ok_or_else(|| format!("У версии мода «{}» нет файлов", project.title))?;

        validate_file_name(&file.filename)?;
        validate_download_url(&file.url)?;

        let dl_resp = client
            .get(&file.url)
            .send()
            .await
            .map_err(|e| format!("Download failed for {}: {e}", file.filename))?;
        if !dl_resp.status().is_success() {
            return Err(format!(
                "Download failed for {} (HTTP {})",
                file.filename,
                dl_resp.status()
            ));
        }
        if let Some(len) = dl_resp.content_length() {
            if len > MAX_MOD_FILE_BYTES {
                return Err(format!(
                    "Security block: {} exceeds 128 MiB safety limit",
                    file.filename
                ));
            }
        }
        let bytes = dl_resp
            .bytes()
            .await
            .map_err(|e| format!("Read failed for {}: {e}", file.filename))?;
        if bytes.len() as u64 > MAX_MOD_FILE_BYTES {
            return Err(format!(
                "Security block: {} exceeds 128 MiB safety limit",
                file.filename
            ));
        }

        // Cryptographic SHA-512 / SHA-1 verification before writing to disk
        let mut verified_any_hash = false;
        if let Some(hashes) = &file.hashes {
            if let Some(expected_512) = hashes.sha512.as_deref().filter(|s| !s.is_empty()) {
                verify_sha512(&bytes, expected_512)
                    .map_err(|e| format!("Security block ({}): {e}", file.filename))?;
                verified_any_hash = true;
            } else if let Some(expected_1) = hashes.sha1.as_deref().filter(|s| !s.is_empty()) {
                verify_sha1(&bytes, expected_1)
                    .map_err(|e| format!("Security block ({}): {e}", file.filename))?;
                verified_any_hash = true;
            }
        }
        if strict_hash && !verified_any_hash {
            return Err(format!(
                "Security block: Modrinth did not provide a cryptographic hash for {}",
                file.filename
            ));
        }
        let computed_sha512 = sha512_hex(&bytes);

        // Remove stale old JAR(s) for the same project_id to avoid duplicate-mod crashes
        let old_files: Vec<String> = meta
            .iter()
            .filter(|m| m.project_id == project.id && m.file_name != file.filename)
            .map(|m| m.file_name.clone())
            .collect();
        for old_name in old_files {
            if validate_file_name(&old_name).is_ok() {
                let _ = tokio::fs::remove_file(m_dir.join(&old_name)).await;
                let _ = tokio::fs::remove_file(m_dir.join(format!("{old_name}.disabled"))).await;
            }
        }

        let target_path = m_dir.join(&file.filename);
        let tmp_path = m_dir.join(format!("{}.{}.part", file.filename, Uuid::new_v4().simple()));
        if let Err(e) = tokio::fs::write(&tmp_path, &bytes).await {
            let _ = tokio::fs::remove_file(&tmp_path).await;
            return Err(format!("Failed to save {}: {e}", tmp_path.display()));
        }
        #[cfg(target_os = "windows")]
        if target_path.exists() {
            let bak_path = m_dir.join(format!("{}.bak", file.filename));
            let _ = tokio::fs::remove_file(&bak_path).await;
            let _ = tokio::fs::rename(&target_path, &bak_path).await;
            if let Err(e) = tokio::fs::rename(&tmp_path, &target_path).await {
                let _ = tokio::fs::rename(&bak_path, &target_path).await;
                let _ = tokio::fs::remove_file(&tmp_path).await;
                return Err(format!("Failed to save {}: {e}", target_path.display()));
            }
            let _ = tokio::fs::remove_file(&bak_path).await;
        } else if let Err(e) = tokio::fs::rename(&tmp_path, &target_path).await {
            let _ = tokio::fs::remove_file(&tmp_path).await;
            return Err(format!("Failed to save {}: {e}", target_path.display()));
        }
        #[cfg(not(target_os = "windows"))]
        if let Err(e) = tokio::fs::rename(&tmp_path, &target_path).await {
            let _ = tokio::fs::remove_file(&tmp_path).await;
            return Err(format!("Failed to save {}: {e}", target_path.display()));
        }

        // Remove stale meta entry for same project or filename
        meta.retain(|m| m.project_id != project.id && m.file_name != file.filename);
        meta.push(ModMetaEntry {
            file_name: file.filename.clone(),
            project_id: project.id.clone(),
            version_id: chosen.id.clone(),
            name: project.title.clone(),
            version_number: chosen.version_number.clone(),
            icon_url: project.icon_url.clone(),
            description: Some(project.description.clone()),
            sha512: Some(computed_sha512),
        });

        // Persist metadata incrementally so partial installs are not lost if a dependency fails
        let _ = save_mod_meta(data_dir, profile_id, &meta);

        installed_projects.insert(project.id);
        installed_names.push(project.title);

        // Enqueue required dependencies
        for dep in chosen.dependencies {
            if dep.dependency_type == "required" {
                if let Some(dep_pid) = dep.project_id {
                    if !visited.contains(&dep_pid) {
                        queue.push_back(dep_pid);
                    }
                } else if let Some(dep_vid) = dep.version_id {
                    if let Ok(resp) = client
                        .get(format!("{MODRINTH_API}/version/{dep_vid}"))
                        .send()
                        .await
                    {
                        if resp.status().is_success() {
                            if let Ok(v) = resp.json::<RawVersion>().await {
                                if !visited.contains(&v.project_id) {
                                    queue.push_back(v.project_id);
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    save_mod_meta(data_dir, profile_id, &meta)?;

    Ok(InstallModResult {
        installed: installed_names,
        skipped: skipped_names,
    })
}

pub async fn install_content_pack(
    client: &Client,
    data_dir: &Path,
    profile_id: &str,
    mc_version: &str,
    project_id: &str,
    content_type: &str, // "resourcepack" | "shader" | "datapack"
    strict_hash: bool,
) -> Result<String, String> {
    validate_project_id(project_id)?;
    let folder = match content_type {
        "resourcepack" => "resourcepacks",
        "shader" => "shaderpacks",
        "datapack" => "datapacks",
        _ => return Err(format!("Unsupported content type: {content_type}")),
    };
    let target_dir = instance_dir(data_dir, profile_id).join(folder);
    fs::create_dir_all(&target_dir).map_err(|e| format!("Failed to create {folder}: {e}"))?;

    let versions_param = serde_json::to_string(&[mc_version]).map_err(|e| e.to_string())?;
    let ver_resp = client
        .get(format!("{MODRINTH_API}/project/{project_id}/version"))
        .query(&[("game_versions", versions_param.as_str())])
        .send()
        .await
        .map_err(|e| format!("Modrinth request failed: {e}"))?;
    if !ver_resp.status().is_success() {
        return Err(format!("Modrinth returned HTTP {}", ver_resp.status()));
    }
    let versions: Vec<RawVersion> = ver_resp.json().await.map_err(|e| e.to_string())?;
    let chosen = versions
        .into_iter()
        .next()
        .ok_or_else(|| format!("No compatible version found for Minecraft {mc_version}"))?;
    let file = chosen
        .files
        .iter()
        .find(|f| f.primary)
        .or_else(|| chosen.files.first())
        .ok_or_else(|| "Selected version has no downloadable files".to_string())?;
    validate_file_name(&file.filename)?;
    validate_download_url(&file.url)?;

    let dl_resp = client.get(&file.url).send().await.map_err(|e| e.to_string())?;
    if !dl_resp.status().is_success() {
        return Err(format!("Download failed (HTTP {})", dl_resp.status()));
    }
    let bytes = dl_resp.bytes().await.map_err(|e| e.to_string())?;
    if bytes.len() as u64 > MAX_MOD_FILE_BYTES {
        return Err("File exceeds 128 MiB safety limit".to_string());
    }
    let mut verified = false;
    if let Some(hashes) = &file.hashes {
        if let Some(s512) = hashes.sha512.as_deref().filter(|s| !s.is_empty()) {
            verify_sha512(&bytes, s512)?;
            verified = true;
        } else if let Some(s1) = hashes.sha1.as_deref().filter(|s| !s.is_empty()) {
            verify_sha1(&bytes, s1)?;
            verified = true;
        }
    }
    if strict_hash && !verified {
        return Err(format!("Missing hash for {}", file.filename));
    }

    let out_path = target_dir.join(&file.filename);
    write_atomic(&out_path, &bytes)?;
    Ok(file.filename.clone())
}

pub async fn check_mod_updates(
    client: &Client,
    data_dir: &Path,
    folder_key: &str,
    mc_version: &str,
    loader: &str,
) -> Result<Vec<crate::models::ModUpdateInfo>, String> {
    let meta = load_mod_meta(data_dir, folder_key);
    let m_dir = mods_dir(data_dir, folder_key);
    let mut hash_to_meta: HashMap<String, ModMetaEntry> = HashMap::new();
    for entry in meta {
        let exists = m_dir.join(&entry.file_name).exists()
            || m_dir.join(format!("{}.disabled", entry.file_name)).exists();
        if !exists {
            continue;
        }
        if let Some(h) = entry.sha512.as_ref().filter(|s| !s.is_empty()) {
            hash_to_meta.insert(h.to_ascii_lowercase(), entry);
        }
    }
    if hash_to_meta.is_empty() {
        return Ok(Vec::new());
    }

    let hashes: Vec<String> = hash_to_meta.keys().cloned().collect();
    let payload = serde_json::json!({
        "hashes": hashes,
        "algorithm": "sha512",
        "loaders": [loader],
        "game_versions": [mc_version],
    });

    let resp = client
        .post(format!("{MODRINTH_API}/version_files/update"))
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Failed to check mod updates: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Modrinth update API returned HTTP {}", resp.status()));
    }

    let map: HashMap<String, RawVersion> = resp.json().await.map_err(|e| e.to_string())?;
    let mut updates = Vec::new();
    for (hash, latest) in map {
        if let Some(cur) = hash_to_meta.get(&hash.to_ascii_lowercase()) {
            if latest.id != cur.version_id {
                updates.push(crate::models::ModUpdateInfo {
                    project_id: cur.project_id.clone(),
                    file_name: cur.file_name.clone(),
                    name: cur.name.clone(),
                    current_version: cur.version_number.clone(),
                    latest_version_id: latest.id,
                    latest_version_number: latest.version_number,
                });
            }
        }
    }
    updates.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(updates)
}

pub fn list_installed_mods(data_dir: &Path, profile_id: &str) -> Result<Vec<InstalledMod>, String> {
    let m_dir = mods_dir(data_dir, profile_id);
    if !m_dir.exists() {
        return Ok(Vec::new());
    }

    let meta = load_mod_meta(data_dir, profile_id);
    let mut meta_by_file: HashMap<String, ModMetaEntry> = HashMap::new();
    for entry in meta {
        meta_by_file.insert(entry.file_name.clone(), entry);
    }

    let mut mods = Vec::new();
    let entries = fs::read_dir(&m_dir).map_err(|e| format!("Failed to read mods folder: {e}"))?;

    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(raw_name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let (enabled, base_jar_name) = if raw_name.ends_with(".jar") {
            (true, raw_name.to_string())
        } else if let Some(stripped) = raw_name.strip_suffix(".disabled") {
            if stripped.ends_with(".jar") {
                (false, stripped.to_string())
            } else {
                continue;
            }
        } else {
            continue;
        };

        let size_bytes = entry.metadata().map(|m| m.len()).unwrap_or(0);
        let found_meta = meta_by_file.get(&base_jar_name);

        let fallback_name = base_jar_name
            .strip_suffix(".jar")
            .unwrap_or(&base_jar_name)
            .to_string();

        mods.push(InstalledMod {
            file_name: raw_name.to_string(),
            enabled,
            size_bytes,
            project_id: found_meta.map(|m| m.project_id.clone()),
            version_id: found_meta.map(|m| m.version_id.clone()),
            name: found_meta
                .map(|m| m.name.clone())
                .unwrap_or(fallback_name),
            version_number: found_meta.map(|m| m.version_number.clone()),
            icon_url: found_meta.and_then(|m| m.icon_url.clone()),
            description: found_meta.and_then(|m| m.description.clone()),
        });
    }

    mods.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(mods)
}

pub fn toggle_mod(data_dir: &Path, profile_id: &str, file_name: &str) -> Result<bool, String> {
    validate_file_name(file_name)?;
    let m_dir = mods_dir(data_dir, profile_id);
    let current_path = m_dir.join(file_name);
    if !current_path.exists() {
        return Err(format!("Mod file {file_name} not found"));
    }

    let (new_name, new_enabled) = if let Some(stripped) = file_name.strip_suffix(".disabled") {
        (stripped.to_string(), true)
    } else {
        (format!("{file_name}.disabled"), false)
    };

    let target_path = m_dir.join(&new_name);
    if target_path.exists() {
        return Err(format!(
            "Cannot toggle {file_name}: {new_name} already exists in mods folder"
        ));
    }
    fs::rename(&current_path, &target_path)
        .map_err(|e| format!("Failed to rename mod: {e}"))?;

    Ok(new_enabled)
}

pub fn delete_mod(data_dir: &Path, profile_id: &str, file_name: &str) -> Result<(), String> {
    validate_file_name(file_name)?;
    let m_dir = mods_dir(data_dir, profile_id);
    let target_path = m_dir.join(file_name);
    if target_path.exists() {
        fs::remove_file(&target_path).map_err(|e| format!("Failed to delete mod: {e}"))?;
    }

    let base_jar = file_name.strip_suffix(".disabled").unwrap_or(file_name);
    let mut meta = load_mod_meta(data_dir, profile_id);
    meta.retain(|m| m.file_name != base_jar);
    save_mod_meta(data_dir, profile_id, &meta)?;

    Ok(())
}

pub fn audit_profile_mods(
    data_dir: &Path,
    folder_key: &str,
    profile_id: &str,
) -> Result<ModAuditReport, String> {
    let m_dir = mods_dir(data_dir, folder_key);
    if !m_dir.exists() {
        return Ok(ModAuditReport {
            profile_id: profile_id.to_string(),
            total: 0,
            verified: 0,
            unverified: 0,
            tampered: 0,
            entries: Vec::new(),
        });
    }

    let meta = load_mod_meta(data_dir, folder_key);
    let meta_by_file: HashMap<String, ModMetaEntry> = meta
        .into_iter()
        .map(|m| (m.file_name.clone(), m))
        .collect();

    let mut entries = Vec::new();
    let mut verified = 0usize;
    let mut unverified = 0usize;
    let mut tampered = 0usize;

    let read_dir = fs::read_dir(&m_dir).map_err(|e| format!("Failed to read mods folder: {e}"))?;
    for item in read_dir.flatten() {
        let path = item.path();
        if !path.is_file() {
            continue;
        }
        let Some(raw_name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let base_jar = if raw_name.ends_with(".jar") {
            raw_name
        } else if let Some(stripped) = raw_name.strip_suffix(".disabled") {
            if stripped.ends_with(".jar") {
                stripped
            } else {
                continue;
            }
        } else {
            continue;
        };

        let size_bytes = item.metadata().map(|m| m.len()).unwrap_or(0);
        let Ok(actual_hash) = sha512_file(&path) else {
            unverified += 1;
            entries.push(ModAuditEntry {
                file_name: raw_name.to_string(),
                name: base_jar.strip_suffix(".jar").unwrap_or(base_jar).to_string(),
                status: "unverified".to_string(),
                sha512_short: "unreadable".to_string(),
                expected_sha512_short: None,
                size_bytes,
            });
            continue;
        };
        let sha512_short: String = actual_hash.chars().take(16).collect();

        let (name, status, expected_sha512_short) = match meta_by_file.get(base_jar) {
            Some(m) => {
                if let Some(expected) = m.sha512.as_deref().filter(|s| !s.is_empty()) {
                    let exp_short: String = expected.chars().take(16).collect();
                    if actual_hash.eq_ignore_ascii_case(expected) {
                        verified += 1;
                        (m.name.clone(), "verified".to_string(), Some(exp_short))
                    } else {
                        tampered += 1;
                        (m.name.clone(), "tampered".to_string(), Some(exp_short))
                    }
                } else {
                    unverified += 1;
                    (m.name.clone(), "unverified".to_string(), None)
                }
            }
            None => {
                unverified += 1;
                (
                    base_jar.strip_suffix(".jar").unwrap_or(base_jar).to_string(),
                    "unverified".to_string(),
                    None,
                )
            }
        };

        entries.push(ModAuditEntry {
            file_name: raw_name.to_string(),
            name,
            status,
            sha512_short,
            expected_sha512_short,
            size_bytes,
        });
    }

    entries.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

    Ok(ModAuditReport {
        profile_id: profile_id.to_string(),
        total: entries.len(),
        verified,
        unverified,
        tampered,
        entries,
    })
}
