mod config;
mod java;
mod minecraft;
mod models;
mod modrinth;

use chrono::Local;
use config::{instance_dir, load_profiles, load_settings, mods_dir, save_profiles, save_settings};
use java::{check_java, detect_java_installations};
use minecraft::{
    emit_log, emit_status, fetch_fabric_loaders, fetch_mc_versions, fetch_neoforge_loaders,
    launch_profile, stop_running_game, RunningGame,
};
use models::{
    InstallModResult, InstalledMod, JavaInfo, LauncherSettings, LoaderType, McVersionSummary,
    ModrinthSearchResponse, Profile,
};
use reqwest::Client;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, State};
use tokio::sync::{Mutex, RwLock};
use uuid::Uuid;

const CACHE_TTL: Duration = Duration::from_secs(600);

struct AppState {
    http: Client,
    running_game: Arc<Mutex<Option<RunningGame>>>,
    settings: Arc<RwLock<LauncherSettings>>,
    profiles: Arc<RwLock<Vec<Profile>>>,
    mc_versions_cache: Arc<RwLock<Option<(Instant, Vec<McVersionSummary>)>>>,
    fabric_loaders_cache: Arc<RwLock<HashMap<String, (Instant, Vec<String>)>>>,
    neoforge_loaders_cache: Arc<RwLock<HashMap<String, (Instant, Vec<String>)>>>,
}

#[tauri::command]
async fn get_settings(state: State<'_, AppState>) -> Result<LauncherSettings, String> {
    Ok(state.settings.read().await.clone())
}

#[tauri::command]
async fn update_settings(
    state: State<'_, AppState>,
    settings: LauncherSettings,
) -> Result<LauncherSettings, String> {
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
) -> Result<Profile, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Название сборки не может быть пустым".to_string());
    }

    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    let profile = Profile {
        id: Uuid::new_v4().to_string(),
        name: trimmed.to_string(),
        mc_version,
        loader,
        loader_version,
        icon_color,
        created_at: Local::now().to_rfc3339(),
        last_played: None,
        ram_mb: None,
    };

    let m_dir = mods_dir(&data_dir, &profile.id);
    let _ = tokio::fs::create_dir_all(&m_dir).await;

    let mut profiles = state.profiles.write().await;
    profiles.push(profile.clone());
    let snapshot = profiles.clone();
    drop(profiles);

    tokio::task::spawn_blocking(move || save_profiles(&snapshot))
        .await
        .map_err(|e| e.to_string())??;
    Ok(profile)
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

    let snapshot = {
        let mut profiles = state.profiles.write().await;
        profiles.retain(|p| p.id != profile_id);
        profiles.clone()
    };

    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        save_profiles(&snapshot)?;
        if delete_files {
            let dir = instance_dir(&data_dir, &profile_id);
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
    let list = fetch_mc_versions(&state.http).await?;
    *state.mc_versions_cache.write().await = Some((Instant::now(), list.clone()));
    Ok(list)
}

#[tauri::command]
async fn get_fabric_loaders(
    state: State<'_, AppState>,
    mc_version: String,
) -> Result<Vec<String>, String> {
    {
        let cache = state.fabric_loaders_cache.read().await;
        if let Some((ts, list)) = cache.get(&mc_version) {
            if ts.elapsed() < CACHE_TTL {
                return Ok(list.clone());
            }
        }
    }
    let list = fetch_fabric_loaders(&state.http, &mc_version).await?;
    state
        .fabric_loaders_cache
        .write()
        .await
        .insert(mc_version, (Instant::now(), list.clone()));
    Ok(list)
}

#[tauri::command]
async fn get_neoforge_loaders(
    state: State<'_, AppState>,
    mc_version: String,
) -> Result<Vec<String>, String> {
    {
        let cache = state.neoforge_loaders_cache.read().await;
        if let Some((ts, list)) = cache.get(&mc_version) {
            if ts.elapsed() < CACHE_TTL {
                return Ok(list.clone());
            }
        }
    }
    let list = fetch_neoforge_loaders(&state.http, &mc_version).await?;
    state
        .neoforge_loaders_cache
        .write()
        .await
        .insert(mc_version, (Instant::now(), list.clone()));
    Ok(list)
}

#[tauri::command]
async fn detect_java() -> Result<Vec<JavaInfo>, String> {
    tokio::task::spawn_blocking(detect_java_installations)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn verify_java(path: String) -> Result<JavaInfo, String> {
    tokio::task::spawn_blocking(move || check_java(&path))
        .await
        .map_err(|e| e.to_string())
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
            .ok_or_else(|| "Профиль не найден".to_string())?
    };

    // Atomically reserve launch slot before spawning to prevent double-launch races
    {
        let mut guard = state.running_game.lock().await;
        if guard.is_some() {
            return Err("Игра уже запускается или запущена. Сначала закройте текущий экземпляр.".to_string());
        }
        *guard = Some(RunningGame::Preparing {
            profile_id: profile.id.clone(),
        });
    }

    let settings = state.settings.read().await.clone();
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
            emit_log(&app_clone, "error", format!("Ошибка запуска: {err}"));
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
) -> Result<ModrinthSearchResponse, String> {
    let loader_str = loader.as_deref().unwrap_or("fabric");
    modrinth::search_mods(
        &state.http,
        &query,
        &mc_version,
        loader_str,
        &sort,
        offset,
        limit,
    )
    .await
}

#[tauri::command]
async fn install_modrinth_mod(
    state: State<'_, AppState>,
    profile_id: String,
    project_id: String,
) -> Result<InstallModResult, String> {
    let profile = {
        let profiles = state.profiles.read().await;
        profiles
            .iter()
            .find(|p| p.id == profile_id)
            .cloned()
            .ok_or_else(|| "Профиль не найден".to_string())?
    };

    if profile.loader != LoaderType::Fabric && profile.loader != LoaderType::Neoforge {
        return Err(
            "Установка модов поддерживается только для профилей Fabric и NeoForge".to_string(),
        );
    }

    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    modrinth::install_mod_with_deps(
        &state.http,
        &data_dir,
        &profile.id,
        &profile.mc_version,
        profile.loader.as_str(),
        &project_id,
    )
    .await
}

#[tauri::command]
async fn get_installed_mods(
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<Vec<InstalledMod>, String> {
    let data_dir = PathBuf::from(&state.settings.read().await.data_dir);
    tokio::task::spawn_blocking(move || modrinth::list_installed_mods(&data_dir, &profile_id))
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
    tokio::task::spawn_blocking(move || modrinth::toggle_mod(&data_dir, &profile_id, &file_name))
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
    tokio::task::spawn_blocking(move || modrinth::delete_mod(&data_dir, &profile_id, &file_name))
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
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        let path = match (target.as_str(), profile_id) {
            ("mods", Some(pid)) => mods_dir(&data_dir, &pid),
            ("instance", Some(pid)) => instance_dir(&data_dir, &pid),
            _ => data_dir,
        };
        fs::create_dir_all(&path).map_err(|e| e.to_string())?;

        #[cfg(target_os = "windows")]
        {
            std::process::Command::new("explorer")
                .arg(&path)
                .spawn()
                .map_err(|e| format!("Не удалось открыть проводник: {e}"))?;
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let http = Client::builder()
        .user_agent("CampfireLauncher/1.1.0 (https://github.com/campfire-launcher)")
        .connect_timeout(Duration::from_secs(8))
        .read_timeout(Duration::from_secs(30))
        .pool_max_idle_per_host(32)
        .tcp_nodelay(true)
        .build()
        .expect("Failed to initialize HTTP client");

    let initial_settings = load_settings();
    let initial_profiles = load_profiles();

    let state = AppState {
        http,
        running_game: Arc::new(Mutex::new(None)),
        settings: Arc::new(RwLock::new(initial_settings)),
        profiles: Arc::new(RwLock::new(initial_profiles)),
        mc_versions_cache: Arc::new(RwLock::new(None)),
        fabric_loaders_cache: Arc::new(RwLock::new(HashMap::new())),
        neoforge_loaders_cache: Arc::new(RwLock::new(HashMap::new())),
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            get_settings,
            update_settings,
            get_profiles,
            create_profile,
            delete_profile,
            get_mc_versions,
            get_fabric_loaders,
            get_neoforge_loaders,
            detect_java,
            verify_java,
            launch_game,
            stop_game,
            search_modrinth,
            install_modrinth_mod,
            get_installed_mods,
            toggle_installed_mod,
            delete_installed_mod,
            open_folder,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Campfire Launcher");
}
