use serde::{Deserialize, Serialize};

fn default_window_width() -> u32 {
    1280
}
fn default_window_height() -> u32 {
    720
}
fn default_download_concurrency() -> usize {
    24
}
fn default_auto_select_java() -> bool {
    true
}
fn default_language() -> String {
    "auto".to_string()
}
fn default_strict_hash_verification() -> bool {
    true
}
fn default_ember_intensity() -> String {
    "normal".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum LoaderType {
    Vanilla,
    Fabric,
    Neoforge,
}

impl LoaderType {
    pub fn as_str(&self) -> &'static str {
        match self {
            LoaderType::Vanilla => "vanilla",
            LoaderType::Fabric => "fabric",
            LoaderType::Neoforge => "neoforge",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherSettings {
    pub username: String,
    pub ram_mb: u32,
    pub java_path: String,
    pub theme: String, // "dark" | "light"
    pub data_dir: String,
    #[serde(default)]
    pub close_on_launch: bool,
    #[serde(default = "default_window_width")]
    pub window_width: u32,
    #[serde(default = "default_window_height")]
    pub window_height: u32,
    #[serde(default)]
    pub fullscreen: bool,
    #[serde(default)]
    pub custom_jvm_args: String,
    #[serde(default = "default_download_concurrency")]
    pub download_concurrency: usize,
    #[serde(default)]
    pub open_console_on_launch: bool,
    #[serde(default)]
    pub onboarding_completed: bool,
    #[serde(default = "default_auto_select_java")]
    pub auto_select_java: bool,
    #[serde(default = "default_language")]
    pub language: String, // "auto" | "en" | "ru"
    #[serde(default = "default_strict_hash_verification")]
    pub strict_hash_verification: bool,
    #[serde(default)]
    pub reduced_motion: bool,
    #[serde(default = "default_ember_intensity")]
    pub ember_intensity: String, // "off" | "subtle" | "normal"
    #[serde(default)]
    pub auto_backup_on_launch: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub folder_name: Option<String>,
    pub mc_version: String,
    pub loader: LoaderType,
    pub loader_version: Option<String>,
    pub icon_color: String,
    pub created_at: String,
    pub last_played: Option<String>,
    pub ram_mb: Option<u32>,
    #[serde(default)]
    pub java_path: Option<String>,
    #[serde(default)]
    pub favorite: bool,
    #[serde(default)]
    pub playtime_seconds: u64,
    #[serde(default)]
    pub custom_jvm_args: Option<String>,
    #[serde(default)]
    pub window_width: Option<u32>,
    #[serde(default)]
    pub window_height: Option<u32>,
    #[serde(default)]
    pub fullscreen: Option<bool>,
    #[serde(default)]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McVersionSummary {
    pub id: String,
    pub version_type: String,
    pub release_time: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JavaInfo {
    pub path: String,
    pub version: String,
    pub valid: bool,
    #[serde(default)]
    pub major_version: Option<u32>,
    #[serde(default)]
    pub vendor: String,
    #[serde(default)]
    pub arch: String,
    #[serde(default)]
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JavaRecommendation {
    pub mc_version: String,
    pub required_major: u32,
    pub selected: Option<JavaInfo>,
    pub status: String, // "exact" | "compatible" | "mismatch" | "missing"
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchProgress {
    pub profile_id: String,
    pub stage: String,
    pub current: usize,
    pub total: usize,
    pub percent: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameLogEvent {
    pub timestamp: String,
    pub level: String,
    pub line: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameStatusEvent {
    pub profile_id: Option<String>,
    pub status: String,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledMod {
    pub file_name: String,
    pub enabled: bool,
    pub size_bytes: u64,
    pub project_id: Option<String>,
    pub version_id: Option<String>,
    pub name: String,
    pub version_number: Option<String>,
    pub icon_url: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModMetaEntry {
    pub file_name: String,
    pub project_id: String,
    pub version_id: String,
    pub name: String,
    pub version_number: String,
    pub icon_url: Option<String>,
    pub description: Option<String>,
    #[serde(default)]
    pub sha512: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModrinthHit {
    pub project_id: String,
    pub slug: String,
    pub title: String,
    pub description: String,
    pub author: String,
    pub downloads: u64,
    pub icon_url: Option<String>,
    pub categories: Vec<String>,
    pub versions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModrinthSearchResponse {
    pub hits: Vec<ModrinthHit>,
    pub total_hits: u64,
    pub offset: u64,
    pub limit: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallModResult {
    pub installed: Vec<String>,
    pub skipped: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModUpdateInfo {
    pub project_id: String,
    pub file_name: String,
    pub name: String,
    pub current_version: String,
    pub latest_version_id: String,
    pub latest_version_number: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfo {
    pub total_ram_mb: u64,
    pub recommended_ram_mb: u32,
    pub os_name: String,
    pub arch: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorldInfo {
    pub folder_name: String,
    pub name: String,
    pub size_bytes: u64,
    pub last_modified: Option<String>,
    pub icon_base64: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupInfo {
    pub file_name: String,
    pub world_name: String,
    pub size_bytes: u64,
    pub created_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotInfo {
    pub file_name: String,
    pub size_bytes: u64,
    pub created_at: Option<String>,
    pub data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentFileInfo {
    pub file_name: String,
    pub enabled: bool,
    pub size_bytes: u64,
    pub content_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportMrpackResult {
    pub profile: Profile,
    pub installed_count: usize,
    pub failed_files: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfilePatch {
    pub name: Option<String>,
    pub icon_color: Option<String>,
    pub ram_mb: Option<u32>,
    pub clear_ram: Option<bool>,
    pub java_path: Option<String>,
    pub clear_java: Option<bool>,
    pub favorite: Option<bool>,
    pub custom_jvm_args: Option<String>,
    pub clear_jvm_args: Option<bool>,
    pub window_width: Option<u32>,
    pub window_height: Option<u32>,
    pub fullscreen: Option<bool>,
    pub clear_resolution: Option<bool>,
    pub notes: Option<String>,
}
