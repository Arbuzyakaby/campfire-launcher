mod config;
mod extras;
mod java;
mod minecraft;
mod models;
mod modrinth;
mod security;
mod updater;

use chrono::Local;
use config::{
    cache_dir, instance_dir, load_profiles, load_settings, migrate_profile_folders, mods_dir,
    profile_folder_key, save_profiles, save_settings, unique_instance_folder_name, write_atomic,
};
use java::{check_java, detect_java_installations, select_best_java};
use minecraft::{
    emit_log, emit_status, fetch_fabric_loaders, fetch_mc_versions, fetch_neoforge_loaders,
    launch_profile, stop_running_game, RunningGame,
};
use models::{
    BackupInfo, ContentFileInfo, InstallModResult, InstalledMod, JavaInfo, JavaRecommendation,
    LauncherSettings, LoaderType, McVersionSummary, ModUpdateInfo, ModrinthSearchResponse, Profile,
    ProfilePatch, ScreenshotInfo, SystemInfo, WorldInfo,
};
use reqwest::Client;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State};
use tokio::sync::{Mutex, RwLock};
use uuid::Uuid;

const CACHE_TTL: Duration = Duration::from_secs(600);
const MODRINTH_CACHE_TTL: Duration = Duration::from_secs(180);

struct AppState {
    http: Client,
    running_game: Arc<Mutex<Option<RunningGame>>>,
    settings: Arc<RwLock<LauncherSettings>>,
    profiles: Arc<RwLock<Vec<Profile>>>,
    mc_versions_cache: Arc<RwLock<Option<(Instant, Vec<McVersionSummary>)>>>,
    fabric_loaders_cache: Arc<RwLock<HashMap<String, (Instant, Vec<String>)>>>,
    neoforge_loaders_cache: Arc<RwLock<HashMap<String, (Instant, Vec<String>)>>>,
    java_cache: Arc<RwLock<Option<Vec<JavaInfo>>>>,
    modrinth_search_cache: Arc<RwLock<HashMap<String, (Instant, ModrinthSearchResponse)>>>,
}

async fn get_or_detect_javas(state: &AppState, force: bool) -> Result<Vec<JavaInfo>, String> {
    if !force {
        let cache = state.java_cache.read().await;
        if let Some(list) = cache.as_ref() {
            return Ok(list.clone());
        }
    }
    let detected = tokio::task::spawn_blocking(detect_java_installations)
        .await
        .map_err(|e| e.to_string())?;
    *state.java_cache.write().await = Some(detected.clone());
    Ok(detected)
}

fn load_mc_versions_disk_cache() -> Option<Vec<McVersionSummary>> {
    let path = cache_dir().join("mc_versions.json");
    let text = fs::read_to_string(path).ok()?;
    serde_json::from_str(&text).ok()
}

fn save_mc_versions_disk_cache(list: &[McVersionSummary]) {
    let path = cache_dir().join("mc_versions.json");
    if let Ok(json) = serde_json::to_vec(list) {
        let _ = write_atomic(&path, &json);
    }
}

async fn resolve_folder_key(state: &AppState, profile_id: &str) -> Result<String, String> {
    let profiles = state.profiles.read().await;
    profiles
        .iter()
        .find(|p| p.id == profile_id)
        .map(|p| profile_folder_key(p).to_string())
        .ok_or_else(|| "Профиль не найден".to_string())
}

#[tauri::command]
async fn get_settings(state: State<'_, AppState>) -> Result<LauncherSettings, String> {
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
async fn update_settings(
    state: State<'_, AppState>,
    mut settings: LauncherSettings,
) -> Result<LauncherSettings, String> {
    settings.username = security::sanitize_username(&settings.username);
    settings.ram_mb = settings.ram_mb.clamp(1024, 65536);
    settings.download_concurrency = settings.download_concurrency.clamp(4, 64);
    settings.window_width = settings.window_width.clamp(640, 3840);
    settings.window_height = settings.window_height.clamp(480, 2160);
    security::validate_data_dir(std::path::Path::new(&settings.data_dir))?;
    if !settings.java_path.trim().is_empty() {
        security::validate_java_binary_path(&settings.java_path)?;
    }
    let to_save = settings.clone();
    tokio::task::spawn_blocking(move || save_settings(&to_save))
        .await
        .map_err(|e| e.to_string())??;
    *state.settings.write().await = settings.clone();
    Ok(settings)
}

#[tauri::command]
async fn get_profiles(state: State<'_, AppState>) -> Result<Vec<Profile>, String> {
    Ok(state.profiles.read().await.clone())
}

#[tauri::command]
async fn create_profile(
    state: State<'_, AppState>,
    name: String,
    mc_version: String,
    loader: LoaderType,
    loader_version: Option<String>,
    icon_color: String,
    ram_mb: Option<u32>,
    java_path: Option<String>,
) -> Result<Profile, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Название сборки не может быть пустым".to_string());
    }
    security::validate_version_id(&mc_version)?;
    if let Some(lv) = loader_version.as_deref().filter(|s| !s.is_empty()) {
        security::validate_version_id(lv)?;
    }

    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let mut profiles = state.profiles.write().await;
    let folder_name = unique_instance_folder_name(&data_dir, trimmed, &profiles);

    let clean_java = java_path
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    if let Some(jp) = clean_java.as_deref() {
        security::validate_java_binary_path(jp)?;
    }

    let profile = Profile {
        id: Uuid::new_v4().to_string(),
        name: trimmed.to_string(),
        folder_name: Some(folder_name.clone()),
        mc_version,
        loader,
        loader_version,
        icon_color,
        created_at: Local::now().to_rfc3339(),
        last_played: None,
        ram_mb: ram_mb.map(|r| r.clamp(1024, 65536)),
        java_path: clean_java,
        favorite: false,
        playtime_seconds: 0,
        custom_jvm_args: None,
        window_width: None,
        window_height: None,
        fullscreen: None,
        notes: None,
    };

    profiles.push(profile.clone());
    let snapshot = profiles.clone();
    drop(profiles);

    let m_dir = mods_dir(&data_dir, &folder_name);
    let _ = tokio::fs::create_dir_all(&m_dir).await;

    tokio::task::spawn_blocking(move || save_profiles(&snapshot))
        .await
        .map_err(|e| e.to_string())??;
    Ok(profile)
}

#[tauri::command]
async fn update_profile(
    state: State<'_, AppState>,
    profile_id: String,
    patch: ProfilePatch,
) -> Result<Profile, String> {
    if let Some(jp) = patch.java_path.as_deref().filter(|s| !s.trim().is_empty()) {
        security::validate_java_binary_path(jp)?;
    }

    let (updated, snapshot) = {
        let mut profiles = state.profiles.write().await;
        let p = profiles
            .iter_mut()
            .find(|p| p.id == profile_id)
            .ok_or_else(|| "Profile not found".to_string())?;

        if let Some(name) = patch.name {
            let trimmed = name.trim();
            if !trimmed.is_empty() {
                p.name = trimmed.to_string();
            }
        }
        if let Some(color) = patch.icon_color {
            if !color.trim().is_empty() {
                p.icon_color = color.trim().to_string();
            }
        }
        if patch.clear_ram.unwrap_or(false) {
            p.ram_mb = None;
        } else if let Some(ram) = patch.ram_mb {
            p.ram_mb = Some(ram.clamp(1024, 65536));
        }
        if patch.clear_java.unwrap_or(false) {
            p.java_path = None;
        } else if let Some(jp) = patch.java_path {
            let clean = jp.trim().to_string();
            p.java_path = if clean.is_empty() { None } else { Some(clean) };
        }
        if let Some(fav) = patch.favorite {
            p.favorite = fav;
        }
        if patch.clear_jvm_args.unwrap_or(false) {
            p.custom_jvm_args = None;
        } else if let Some(args) = patch.custom_jvm_args {
            let clean = args.trim().to_string();
            p.custom_jvm_args = if clean.is_empty() { None } else { Some(clean) };
        }
        if patch.clear_resolution.unwrap_or(false) {
            p.window_width = None;
            p.window_height = None;
            p.fullscreen = None;
        } else {
            if let Some(w) = patch.window_width {
                p.window_width = Some(w.clamp(640, 3840));
            }
            if let Some(h) = patch.window_height {
                p.window_height = Some(h.clamp(480, 2160));
            }
            if let Some(fs_flag) = patch.fullscreen {
                p.fullscreen = Some(fs_flag);
            }
        }
        if let Some(notes) = patch.notes {
            let clean = notes.trim().to_string();
            p.notes = if clean.is_empty() { None } else { Some(clean) };
        }

        let updated = p.clone();
        (updated, profiles.clone())
    };

    tokio::task::spawn_blocking(move || save_profiles(&snapshot))
        .await
        .map_err(|e| e.to_string())??;
    Ok(updated)
}

#[tauri::command]
async fn duplicate_profile(
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<Profile, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let (source_key, new_profile, snapshot) = {
        let mut profiles = state.profiles.write().await;
        let src = profiles
            .iter()
            .find(|p| p.id == profile_id)
            .cloned()
            .ok_or_else(|| "Profile not found".to_string())?;
        let new_name = format!("{} (Copy)", src.name);
        let new_folder = unique_instance_folder_name(&data_dir, &new_name, &profiles);
        let src_key = profile_folder_key(&src).to_string();
        let dup = Profile {
            id: Uuid::new_v4().to_string(),
            name: new_name,
            folder_name: Some(new_folder),
            mc_version: src.mc_version,
            loader: src.loader,
            loader_version: src.loader_version,
            icon_color: src.icon_color,
            created_at: Local::now().to_rfc3339(),
            last_played: None,
            ram_mb: src.ram_mb,
            java_path: src.java_path,
            favorite: false,
            playtime_seconds: 0,
            custom_jvm_args: src.custom_jvm_args,
            window_width: src.window_width,
            window_height: src.window_height,
            fullscreen: src.fullscreen,
            notes: src.notes,
        };
        profiles.push(dup.clone());
        (src_key, dup, profiles.clone())
    };

    let dest_key = profile_folder_key(&new_profile).to_string();
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        let src_inst = instance_dir(&data_dir, &source_key);
        let dst_inst = instance_dir(&data_dir, &dest_key);
        let _ = fs::create_dir_all(&dst_inst);
        for sub in ["mods", "config", "resourcepacks", "shaderpacks"] {
            let s = src_inst.join(sub);
            if s.is_dir() {
                copy_dir_recursive(&s, &dst_inst.join(sub));
            }
        }
        for file in ["options.txt", ".campfire-mods.json"] {
            let s = src_inst.join(file);
            if s.is_file() {
                let _ = fs::copy(&s, dst_inst.join(file));
            }
        }
        save_profiles(&snapshot)
    })
    .await
    .map_err(|e| e.to_string())??;

    Ok(new_profile)
}

fn copy_dir_recursive(src: &std::path::Path, dst: &std::path::Path) {
    let _ = fs::create_dir_all(dst);
    let Ok(entries) = fs::read_dir(src) else {
        return;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        let target = dst.join(entry.file_name());
        if p.is_dir() {
            copy_dir_recursive(&p, &target);
        } else if p.is_file() {
            let _ = fs::copy(&p, &target);
        }
    }
}

#[tauri::command]
async fn delete_profile(
    state: State<'_, AppState>,
    profile_id: String,
    delete_files: bool,
) -> Result<(), String> {
    {
        let running = state.running_game.lock().await;
        if let Some(rg) = running.as_ref() {
            let active_id = match rg {
                RunningGame::Preparing { profile_id } | RunningGame::Running { profile_id, .. } => {
                    profile_id
                }
            };
            if active_id == &profile_id {
                return Err("Нельзя удалить профиль, пока он запускается или запущен".to_string());
            }
        }
    }

    let (snapshot, folder_key) = {
        let mut profiles = state.profiles.write().await;
        let folder_key = profiles
            .iter()
            .find(|p| p.id == profile_id)
            .map(|p| profile_folder_key(p).to_string())
            .ok_or_else(|| "Профиль не найден".to_string())?;
        profiles.retain(|p| p.id != profile_id);
        (profiles.clone(), folder_key)
    };

    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        save_profiles(&snapshot)?;
        if delete_files {
            let dir = instance_dir(&data_dir, &folder_key);
            if dir.exists() {
                let _ = fs::remove_dir_all(dir);
            }
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())??;

    Ok(())
}

#[tauri::command]
async fn get_mc_versions(state: State<'_, AppState>) -> Result<Vec<McVersionSummary>, String> {
    {
        let cache = state.mc_versions_cache.read().await;
        if let Some((ts, list)) = cache.as_ref() {
            if ts.elapsed() < CACHE_TTL {
                return Ok(list.clone());
            }
        }
    }
    // Try fast disk cache first (stale-while-revalidate)
    if let Ok(Some(disk_list)) = tokio::task::spawn_blocking(load_mc_versions_disk_cache).await {
        if !disk_list.is_empty() {
            *state.mc_versions_cache.write().await = Some((Instant::now(), disk_list.clone()));
            let http = state.http.clone();
            let cache_arc = state.mc_versions_cache.clone();
            tokio::spawn(async move {
                if let Ok(fresh) = fetch_mc_versions(&http).await {
                    *cache_arc.write().await = Some((Instant::now(), fresh.clone()));
                    let _ = tokio::task::spawn_blocking(move || save_mc_versions_disk_cache(&fresh)).await;
                }
            });
            return Ok(disk_list);
        }
    }
    let list = fetch_mc_versions(&state.http).await?;
    *state.mc_versions_cache.write().await = Some((Instant::now(), list.clone()));
    let to_save = list.clone();
    tokio::spawn(async move {
        let _ = tokio::task::spawn_blocking(move || save_mc_versions_disk_cache(&to_save)).await;
    });
    Ok(list)
}

#[tauri::command]
async fn get_fabric_loaders(
    state: State<'_, AppState>,
    mc_version: String,
) -> Result<Vec<String>, String> {
    security::validate_version_id(&mc_version)?;
    {
        let cache = state.fabric_loaders_cache.read().await;
        if let Some((ts, list)) = cache.get(&mc_version) {
            if ts.elapsed() < CACHE_TTL {
                return Ok(list.clone());
            }
        }
    }
    let list = fetch_fabric_loaders(&state.http, &mc_version).await?;
    if !list.is_empty() {
        state
            .fabric_loaders_cache
            .write()
            .await
            .insert(mc_version, (Instant::now(), list.clone()));
    }
    Ok(list)
}

#[tauri::command]
async fn get_neoforge_loaders(
    state: State<'_, AppState>,
    mc_version: String,
) -> Result<Vec<String>, String> {
    security::validate_version_id(&mc_version)?;
    {
        let cache = state.neoforge_loaders_cache.read().await;
        if let Some((ts, list)) = cache.get(&mc_version) {
            if ts.elapsed() < CACHE_TTL {
                return Ok(list.clone());
            }
        }
    }
    let list = fetch_neoforge_loaders(&state.http, &mc_version).await?;
    if !list.is_empty() {
        state
            .neoforge_loaders_cache
            .write()
            .await
            .insert(mc_version, (Instant::now(), list.clone()));
    }
    Ok(list)
}

#[tauri::command]
async fn detect_java(
    state: State<'_, AppState>,
    force: Option<bool>,
) -> Result<Vec<JavaInfo>, String> {
    get_or_detect_javas(&state, force.unwrap_or(false)).await
}

#[tauri::command]
async fn verify_java(path: String) -> Result<JavaInfo, String> {
    tokio::task::spawn_blocking(move || check_java(&path))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn recommend_java_for_version(
    state: State<'_, AppState>,
    mc_version: String,
) -> Result<JavaRecommendation, String> {
    security::validate_version_id(&mc_version)?;
    let javas = get_or_detect_javas(&state, false).await?;
    let preferred = state.settings.read().await.java_path.clone();
    Ok(select_best_java(
        &mc_version,
        None,
        &javas,
        Some(&preferred),
    ))
}

#[tauri::command]
async fn launch_game(
    app: AppHandle,
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<(), String> {
    let profile = {
        let profiles = state.profiles.read().await;
        profiles
            .iter()
            .find(|p| p.id == profile_id)
            .cloned()
            .ok_or_else(|| "Profile not found".to_string())?
    };

    // Atomically reserve launch slot before spawning to prevent double-launch races
    {
        let mut guard = state.running_game.lock().await;
        if guard.is_some() {
            return Err("Game is already launching or running.".to_string());
        }
        *guard = Some(RunningGame::Preparing {
            profile_id: profile.id.clone(),
        });
    }

    let settings = state.settings.read().await.clone();
    let installed_javas = get_or_detect_javas(&state, false).await.unwrap_or_default();
    let http = state.http.clone();
    let running = state.running_game.clone();
    let profiles_state = state.profiles.clone();
    let app_clone = app.clone();

    tokio::spawn(async move {
        if let Err(err) = launch_profile(
            app_clone.clone(),
            http,
            running.clone(),
            profiles_state,
            profile,
            settings,
            installed_javas,
        )
        .await
        {
            // Release preparing lock on failure
            {
                let mut guard = running.lock().await;
                if matches!(guard.as_ref(), Some(RunningGame::Preparing { .. })) {
                    *guard = None;
                }
            }
            emit_log(&app_clone, "error", format!("Launch error: {err}"));
            emit_status(&app_clone, None, "idle", Some(err));
        }
    });

    Ok(())
}

#[tauri::command]
async fn stop_game(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    stop_running_game(&app, &state.running_game).await
}

#[tauri::command]
async fn search_modrinth(
    state: State<'_, AppState>,
    query: String,
    mc_version: String,
    loader: Option<String>,
    sort: String,
    offset: u64,
    limit: u64,
    project_type: Option<String>,
) -> Result<ModrinthSearchResponse, String> {
    let loader_str = loader.as_deref().unwrap_or("");
    let ptype_str = project_type.as_deref().unwrap_or("mod");
    let cache_key = format!("{ptype_str}|{query}|{mc_version}|{loader_str}|{sort}|{offset}|{limit}");
    {
        let cache = state.modrinth_search_cache.read().await;
        if let Some((ts, resp)) = cache.get(&cache_key) {
            if ts.elapsed() < MODRINTH_CACHE_TTL {
                return Ok(resp.clone());
            }
        }
    }
    let resp = modrinth::search_mods(
        &state.http,
        &query,
        &mc_version,
        loader_str,
        &sort,
        offset,
        limit,
        ptype_str,
    )
    .await?;
    {
        let mut cache = state.modrinth_search_cache.write().await;
        if cache.len() > 80 {
            cache.retain(|_, (ts, _)| ts.elapsed() < MODRINTH_CACHE_TTL);
            if cache.len() > 100 {
                if let Some(oldest_key) = cache
                    .iter()
                    .min_by_key(|(_, (ts, _))| *ts)
                    .map(|(k, _)| k.clone())
                {
                    cache.remove(&oldest_key);
                }
            }
        }
        cache.insert(cache_key, (Instant::now(), resp.clone()));
    }
    Ok(resp)
}

#[tauri::command]
async fn install_modrinth_mod(
    state: State<'_, AppState>,
    profile_id: String,
    project_id: String,
    force_update: Option<bool>,
) -> Result<InstallModResult, String> {
    let profile = {
        let profiles = state.profiles.read().await;
        profiles
            .iter()
            .find(|p| p.id == profile_id)
            .cloned()
            .ok_or_else(|| "Profile not found".to_string())?
    };

    if profile.loader != LoaderType::Fabric && profile.loader != LoaderType::Neoforge {
        return Err(
            "Mod installation is supported for Fabric and NeoForge profiles".to_string(),
        );
    }

    let (data_dir, strict_hash) = {
        let s = state.settings.read().await;
        (PathBuf::from(&s.data_dir), s.strict_hash_verification)
    };
    let folder_key = profile_folder_key(&profile).to_string();
    modrinth::install_mod_with_deps(
        &state.http,
        &data_dir,
        &folder_key,
        &profile.mc_version,
        profile.loader.as_str(),
        &project_id,
        strict_hash,
        force_update.unwrap_or(false),
    )
    .await
}

#[tauri::command]
async fn check_mod_updates(
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<Vec<ModUpdateInfo>, String> {
    let profile = {
        let profiles = state.profiles.read().await;
        profiles
            .iter()
            .find(|p| p.id == profile_id)
            .cloned()
            .ok_or_else(|| "Profile not found".to_string())?
    };
    if profile.loader != LoaderType::Fabric && profile.loader != LoaderType::Neoforge {
        return Ok(Vec::new());
    }
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = profile_folder_key(&profile).to_string();
    modrinth::check_mod_updates(
        &state.http,
        &data_dir,
        &folder_key,
        &profile.mc_version,
        profile.loader.as_str(),
    )
    .await
}

#[tauri::command]
async fn install_modrinth_content(
    state: State<'_, AppState>,
    profile_id: String,
    project_id: String,
    content_type: String,
) -> Result<String, String> {
    let profile = {
        let profiles = state.profiles.read().await;
        profiles
            .iter()
            .find(|p| p.id == profile_id)
            .cloned()
            .ok_or_else(|| "Profile not found".to_string())?
    };
    let (data_dir, strict_hash) = {
        let s = state.settings.read().await;
        (PathBuf::from(&s.data_dir), s.strict_hash_verification)
    };
    let folder_key = profile_folder_key(&profile).to_string();
    modrinth::install_content_pack(
        &state.http,
        &data_dir,
        &folder_key,
        &profile.mc_version,
        &project_id,
        &content_type,
        strict_hash,
    )
    .await
}

#[tauri::command]
async fn get_installed_mods(
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<Vec<InstalledMod>, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || modrinth::list_installed_mods(&data_dir, &folder_key))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn toggle_installed_mod(
    state: State<'_, AppState>,
    profile_id: String,
    file_name: String,
) -> Result<bool, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || modrinth::toggle_mod(&data_dir, &folder_key, &file_name))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn delete_installed_mod(
    state: State<'_, AppState>,
    profile_id: String,
    file_name: String,
) -> Result<(), String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || modrinth::delete_mod(&data_dir, &folder_key, &file_name))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn list_content_files(
    state: State<'_, AppState>,
    profile_id: String,
    content_type: String,
) -> Result<Vec<ContentFileInfo>, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || extras::list_content_files(&data_dir, &folder_key, &content_type))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn toggle_content_file(
    state: State<'_, AppState>,
    profile_id: String,
    content_type: String,
    file_name: String,
) -> Result<bool, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || extras::toggle_content_file(&data_dir, &folder_key, &content_type, &file_name))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn delete_content_file(
    state: State<'_, AppState>,
    profile_id: String,
    content_type: String,
    file_name: String,
) -> Result<(), String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || extras::delete_content_file(&data_dir, &folder_key, &content_type, &file_name))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_system_info() -> Result<SystemInfo, String> {
    tokio::task::spawn_blocking(extras::get_system_info)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_worlds(
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<Vec<WorldInfo>, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || extras::list_worlds(&data_dir, &folder_key))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn backup_world(
    state: State<'_, AppState>,
    profile_id: String,
    world_folder: String,
) -> Result<BackupInfo, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || extras::backup_world(&data_dir, &folder_key, &world_folder))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn list_backups(
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<Vec<BackupInfo>, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || extras::list_backups(&data_dir, &folder_key))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn restore_backup(
    state: State<'_, AppState>,
    profile_id: String,
    file_name: String,
) -> Result<(), String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || extras::restore_backup(&data_dir, &folder_key, &file_name))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn delete_backup(
    state: State<'_, AppState>,
    profile_id: String,
    file_name: String,
) -> Result<(), String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || extras::delete_backup(&data_dir, &folder_key, &file_name))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn list_screenshots(
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<Vec<ScreenshotInfo>, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || extras::list_screenshots(&data_dir, &folder_key))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn delete_screenshot(
    state: State<'_, AppState>,
    profile_id: String,
    file_name: String,
) -> Result<(), String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    tokio::task::spawn_blocking(move || extras::delete_screenshot(&data_dir, &folder_key, &file_name))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn save_logs_file(
    state: State<'_, AppState>,
    content: String,
) -> Result<String, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    tokio::task::spawn_blocking(move || extras::save_logs_to_file(&data_dir, &content))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn export_profile(
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<String, String> {
    let profile = {
        let profiles = state.profiles.read().await;
        profiles
            .iter()
            .find(|p| p.id == profile_id)
            .cloned()
            .ok_or_else(|| "Profile not found".to_string())?
    };
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = profile_folder_key(&profile).to_string();
    let name = profile.name.clone();
    tokio::task::spawn_blocking(move || extras::export_instance_backup(&data_dir, &folder_key, &name))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn open_folder(
    state: State<'_, AppState>,
    target: String,
    profile_id: Option<String>,
) -> Result<(), String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = match profile_id {
        Some(pid) => Some(resolve_folder_key(&state, &pid).await?),
        None => None,
    };
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        let path = match (target.as_str(), folder_key) {
            ("mods", Some(fk)) => mods_dir(&data_dir, &fk),
            ("resourcepacks", Some(fk)) => instance_dir(&data_dir, &fk).join("resourcepacks"),
            ("shaderpacks", Some(fk)) => instance_dir(&data_dir, &fk).join("shaderpacks"),
            ("datapacks", Some(fk)) => instance_dir(&data_dir, &fk).join("datapacks"),
            ("backups", Some(fk)) => instance_dir(&data_dir, &fk).join("backups"),
            ("screenshots", Some(fk)) => instance_dir(&data_dir, &fk).join("screenshots"),
            ("saves", Some(fk)) => instance_dir(&data_dir, &fk).join("saves"),
            ("instance", Some(fk)) => instance_dir(&data_dir, &fk),
            ("logs", _) => data_dir.join("logs"),
            ("exports", _) => data_dir.join("exports"),
            _ => data_dir,
        };
        fs::create_dir_all(&path).map_err(|e| e.to_string())?;

        #[cfg(target_os = "windows")]
        {
            std::process::Command::new("explorer")
                .arg(&path)
                .spawn()
                .map_err(|e| format!("Failed to open Explorer: {e}"))?;
        }
        #[cfg(target_os = "macos")]
        {
            std::process::Command::new("open")
                .arg(&path)
                .spawn()
                .map_err(|e| e.to_string())?;
        }
        #[cfg(target_os = "linux")]
        {
            std::process::Command::new("xdg-open")
                .arg(&path)
                .spawn()
                .map_err(|e| e.to_string())?;
        }

        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn get_app_version() -> String {
    updater::CURRENT_VERSION.to_string()
}

#[tauri::command]
async fn check_for_updates(state: State<'_, AppState>) -> Result<updater::UpdateInfo, String> {
    updater::check_for_updates(&state.http).await
}

#[tauri::command]
async fn install_update(
    app: AppHandle,
    state: State<'_, AppState>,
    download_url: String,
    asset_name: String,
    checksums_url: Option<String>,
) -> Result<(), String> {
    updater::download_and_install_update(
        app,
        state.http.clone(),
        download_url,
        asset_name,
        checksums_url,
    )
    .await
}

#[tauri::command]
async fn get_security_status(state: State<'_, AppState>) -> Result<security::SecurityStatus, String> {
    let strict = state.settings.read().await.strict_hash_verification;
    Ok(security::build_security_status(strict))
}

#[tauri::command]
async fn audit_profile_mods(
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<security::ModAuditReport, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let folder_key = resolve_folder_key(&state, &profile_id).await?;
    let pid = profile_id.clone();
    tokio::task::spawn_blocking(move || modrinth::audit_profile_mods(&data_dir, &folder_key, &pid))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let redirect_policy = reqwest::redirect::Policy::custom(|attempt| {
        if attempt.previous().len() >= 5 {
            return attempt.error("Too many redirects");
        }
        if !security::is_allowed_redirect_url(attempt.url()) {
            let blocked_url = attempt.url().to_string();
            return attempt.error(format!(
                "Security block: redirect to untrusted URL blocked: {blocked_url}"
            ));
        }
        attempt.follow()
    });

    let http = Client::builder()
        .user_agent(concat!(
            "CampfireLauncher/",
            env!("CARGO_PKG_VERSION"),
            " (https://github.com/Arbuzyakaby/campfire-launcher)"
        ))
        .redirect(redirect_policy)
        .connect_timeout(Duration::from_secs(6))
        .read_timeout(Duration::from_secs(30))
        .pool_max_idle_per_host(64)
        .http2_adaptive_window(true)
        .tcp_nodelay(true)
        .build()
        .expect("Failed to initialize HTTP client");

    let initial_settings = load_settings();
    let mut initial_profiles = load_profiles();
    if migrate_profile_folders(&PathBuf::from(&initial_settings.data_dir), &mut initial_profiles) {
        let _ = save_profiles(&initial_profiles);
    }

    let state = AppState {
        http,
        running_game: Arc::new(Mutex::new(None)),
        settings: Arc::new(RwLock::new(initial_settings)),
        profiles: Arc::new(RwLock::new(initial_profiles)),
        mc_versions_cache: Arc::new(RwLock::new(None)),
        fabric_loaders_cache: Arc::new(RwLock::new(HashMap::new())),
        neoforge_loaders_cache: Arc::new(RwLock::new(HashMap::new())),
        java_cache: Arc::new(RwLock::new(None)),
        modrinth_search_cache: Arc::new(RwLock::new(HashMap::new())),
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(state)
        .setup(|app| {
            // Warm up Java detection and Minecraft version manifest in background right after window opens
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let st = handle.state::<AppState>();
                let java_cache = st.java_cache.clone();
                let settings_arc = st.settings.clone();
                let mc_cache = st.mc_versions_cache.clone();
                let http = st.http.clone();

                // Background Java discovery (never overwrite a user-chosen path)
                tauri::async_runtime::spawn(async move {
                    if let Ok(found) = tokio::task::spawn_blocking(detect_java_installations).await {
                        if let Some(first) = found.first() {
                            let mut s = settings_arc.write().await;
                            if s.java_path.trim().is_empty() {
                                s.java_path = first.path.clone();
                                let snapshot = s.clone();
                                drop(s);
                                let _ = tokio::task::spawn_blocking(move || save_settings(&snapshot)).await;
                            }
                        }
                        *java_cache.write().await = Some(found);
                    }
                });

                // Background MC version manifest warmup (disk first, then network)
                tauri::async_runtime::spawn(async move {
                    if let Ok(Some(disk)) = tokio::task::spawn_blocking(load_mc_versions_disk_cache).await {
                        if !disk.is_empty() {
                            *mc_cache.write().await = Some((Instant::now(), disk));
                        }
                    }
                    if let Ok(fresh) = fetch_mc_versions(&http).await {
                        *mc_cache.write().await = Some((Instant::now(), fresh.clone()));
                        let _ = tokio::task::spawn_blocking(move || save_mc_versions_disk_cache(&fresh)).await;
                    }
                });
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            update_settings,
            get_profiles,
            create_profile,
            update_profile,
            duplicate_profile,
            delete_profile,
            get_mc_versions,
            get_fabric_loaders,
            get_neoforge_loaders,
            detect_java,
            verify_java,
            recommend_java_for_version,
            launch_game,
            stop_game,
            search_modrinth,
            install_modrinth_mod,
            check_mod_updates,
            install_modrinth_content,
            get_installed_mods,
            toggle_installed_mod,
            delete_installed_mod,
            list_content_files,
            toggle_content_file,
            delete_content_file,
            get_system_info,
            list_worlds,
            backup_world,
            list_backups,
            restore_backup,
            delete_backup,
            list_screenshots,
            delete_screenshot,
            save_logs_file,
            export_profile,
            open_folder,
            get_app_version,
            check_for_updates,
            install_update,
            get_security_status,
            audit_profile_mods,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Campfire Launcher");
}
