use base64::Engine;
use reqwest::Url;
use serde::{Deserialize, Serialize};
use sha1::{Digest as Sha1Digest, Sha1};
use sha2::{Sha256, Sha512};
use std::fs;
use std::io::Read;
use std::path::Path;

pub const MAX_ZIP_ENTRIES: usize = 2000;
pub const MAX_ZIP_TOTAL_BYTES: u64 = 256 * 1024 * 1024; // 256 MiB anti-zip-bomb limit

const ALLOWED_DOWNLOAD_HOSTS: &[&str] = &[
    "piston-meta.mojang.com",
    "piston-data.mojang.com",
    "launchermeta.mojang.com",
    "launcher.mojang.com",
    "libraries.minecraft.net",
    "resources.download.minecraft.net",
    "meta.fabricmc.net",
    "maven.fabricmc.net",
    "maven.neoforged.net",
    "maven.creeperhost.net",
    "bmclapi2.bangbang93.com",
    "repo1.maven.org",
    "maven.minecraftforge.net",
    "files.minecraftforge.net",
    "cdn.modrinth.com",
    "cdn-raw.modrinth.com",
    "api.modrinth.com",
];

const ALLOWED_UPDATE_HOSTS: &[&str] = &[
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
    "github-releases.githubusercontent.com",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SecurityStatus {
    pub csp_enabled: bool,
    pub strict_hash_verification: bool,
    pub https_only_enforced: bool,
    pub trusted_domains_count: usize,
    pub zip_slip_protection: bool,
    pub jvm_arg_sanitizer: bool,
    pub java_binary_validation: bool,
    pub encoded_updater_exec: bool,
    pub score: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModAuditEntry {
    pub file_name: String,
    pub name: String,
    pub status: String, // "verified" | "tampered" | "unverified"
    pub sha512_short: String,
    pub expected_sha512_short: Option<String>,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModAuditReport {
    pub profile_id: String,
    pub total: usize,
    pub verified: usize,
    pub unverified: usize,
    pub tampered: usize,
    pub entries: Vec<ModAuditEntry>,
}

pub fn sha1_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha1::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

pub fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

pub fn sha512_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha512::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

pub fn sha512_file(path: &Path) -> Result<String, String> {
    let mut file = fs::File::open(path).map_err(|e| format!("Failed to open {}: {e}", path.display()))?;
    let mut hasher = Sha512::new();
    let mut buf = [0u8; 65_536];
    loop {
        let n = file.read(&mut buf).map_err(|e| format!("Read error {}: {e}", path.display()))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

pub fn verify_sha1(bytes: &[u8], expected: &str) -> Result<(), String> {
    let actual = sha1_hex(bytes);
    if actual.eq_ignore_ascii_case(expected.trim()) {
        Ok(())
    } else {
        Err(format!(
            "SHA-1 integrity mismatch (expected {}, got {})",
            expected.trim(),
            actual
        ))
    }
}

pub fn verify_sha256(bytes: &[u8], expected: &str) -> Result<(), String> {
    let actual = sha256_hex(bytes);
    if actual.eq_ignore_ascii_case(expected.trim()) {
        Ok(())
    } else {
        Err(format!(
            "SHA-256 integrity mismatch (expected {}, got {})",
            expected.trim(),
            actual
        ))
    }
}

pub fn verify_sha512(bytes: &[u8], expected: &str) -> Result<(), String> {
    let actual = sha512_hex(bytes);
    if actual.eq_ignore_ascii_case(expected.trim()) {
        Ok(())
    } else {
        let exp_short: String = expected.trim().chars().take(16).collect();
        let act_short: String = actual.chars().take(16).collect();
        Err(format!(
            "SHA-512 integrity mismatch (expected {exp_short}, got {act_short})"
        ))
    }
}

/// Validates that an outbound download URL uses HTTPS and points to a trusted host.
pub fn validate_download_url(raw_url: &str) -> Result<Url, String> {
    let parsed = Url::parse(raw_url).map_err(|e| format!("Invalid URL '{raw_url}': {e}"))?;
    if parsed.scheme() != "https" {
        return Err(format!("Blocked insecure non-HTTPS URL: {raw_url}"));
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(format!("Blocked URL with embedded credentials: {raw_url}"));
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| format!("URL missing host: {raw_url}"))?
        .to_ascii_lowercase();

    let allowed = ALLOWED_DOWNLOAD_HOSTS
        .iter()
        .any(|h| host == *h || host.ends_with(&format!(".{h}")));
    if !allowed {
        return Err(format!("Blocked untrusted download host: {host}"));
    }
    Ok(parsed)
}

/// Validates that an auto-updater URL points strictly to official GitHub releases for this repo.
pub fn validate_update_url(raw_url: &str, expected_owner: &str, expected_repo: &str) -> Result<Url, String> {
    let parsed = Url::parse(raw_url).map_err(|e| format!("Invalid update URL: {e}"))?;
    if parsed.scheme() != "https" {
        return Err("Blocked insecure non-HTTPS update URL".to_string());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Blocked update URL with credentials".to_string());
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "Update URL missing host".to_string())?
        .to_ascii_lowercase();

    if !ALLOWED_UPDATE_HOSTS.iter().any(|h| host == *h) {
        return Err(format!("Blocked untrusted update host: {host}"));
    }

    if host == "github.com" {
        let required_prefix = format!(
            "/{}/{}/releases/",
            expected_owner.to_ascii_lowercase(),
            expected_repo.to_ascii_lowercase()
        );
        if !parsed.path().to_ascii_lowercase().starts_with(&required_prefix) {
            return Err("Blocked GitHub update URL outside official repository releases".to_string());
        }
    }
    Ok(parsed)
}

/// Validates a Minecraft or loader version identifier against path traversal & injection.
pub fn validate_version_id(ver: &str) -> Result<(), String> {
    let trimmed = ver.trim();
    if trimmed.is_empty() || trimmed.len() > 64 {
        return Err(format!("Invalid version identifier: '{ver}'"));
    }
    if trimmed.contains("..") || trimmed.starts_with('.') || trimmed.ends_with('.') {
        return Err(format!("Blocked unsafe version identifier: '{ver}'"));
    }
    let ok = trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | '+'));
    if !ok {
        return Err(format!("Invalid characters in version identifier: '{ver}'"));
    }
    Ok(())
}

/// Ensures a Java executable path actually points to a Java binary (blocks arbitrary exec).
pub fn validate_java_binary_path(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Java path is empty".to_string());
    }
    if trimmed.contains('\0') || trimmed.contains('\n') || trimmed.contains('\r') {
        return Err("Blocked malformed Java path".to_string());
    }
    let p = Path::new(trimmed);
    let file_name = p
        .file_name()
        .and_then(|n| n.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();

    let allowed_bin = matches!(file_name.as_str(), "java" | "java.exe" | "javaw" | "javaw.exe");
    if !allowed_bin {
        return Err(format!(
            "Security block: '{file_name}' is not a valid Java runtime executable (expected java/java.exe)"
        ));
    }
    Ok(trimmed.to_string())
}

/// Blocks storing launcher data inside critical OS directories.
pub fn validate_data_dir(dir: &Path) -> Result<(), String> {
    let s = dir.to_string_lossy().trim().to_string();
    if s.is_empty() || s.contains('\0') {
        return Err("Data directory path cannot be empty".to_string());
    }
    let lower = s.replace('/', "\\").trim_end_matches('\\').to_ascii_lowercase();
    let forbidden_exact = [
        "c:",
        "c:\\windows",
        "c:\\windows\\system32",
        "c:\\program files",
        "c:\\program files (x86)",
        "c:\\programdata",
        "",
        "\\",
    ];
    let forbidden_prefixes = [
        "c:\\windows\\",
        "c:\\program files\\",
        "c:\\program files (x86)\\",
    ];
    if forbidden_exact.iter().any(|f| lower == *f)
        || forbidden_prefixes.iter().any(|p| lower.starts_with(p))
    {
        return Err(format!(
            "Security block: cannot use protected system directory '{s}' as launcher data folder"
        ));
    }
    Ok(())
}

/// Sanitizes an offline Minecraft username to safe ASCII characters (1..16 chars).
pub fn sanitize_username(raw: &str) -> String {
    let filtered: String = raw
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.'))
        .take(16)
        .collect();
    if filtered.is_empty() {
        "Player".to_string()
    } else {
        filtered
    }
}

/// Filters user-supplied custom JVM flags to block RCE/agent-injection directives.
/// Returns (allowed_args, blocked_args).
pub fn sanitize_jvm_args(raw: &str) -> (Vec<String>, Vec<String>) {
    let mut allowed = Vec::new();
    let mut blocked = Vec::new();

    for token in raw.split_whitespace() {
        let lower = token.to_ascii_lowercase();
        let is_dangerous = lower.starts_with("-xx:onerror")
            || lower.starts_with("-xx:onoutofmemoryerror")
            || lower.starts_with("-xx:errorfile")
            || lower.starts_with("-javaagent")
            || lower.starts_with("-agentlib")
            || lower.starts_with("-agentpath")
            || lower.starts_with("-xbootclasspath")
            || lower.starts_with('@')
            || lower.contains('\0');

        if is_dangerous {
            blocked.push(token.to_string());
        } else {
            allowed.push(token.to_string());
        }
    }

    (allowed, blocked)
}

/// Encodes a PowerShell script as UTF-16LE Base64 for `-EncodedCommand` (immune to cmd.exe injection).
#[cfg(target_os = "windows")]
pub fn encode_powershell_command(script: &str) -> String {
    let utf16: Vec<u8> = script
        .encode_utf16()
        .flat_map(|unit| unit.to_le_bytes())
        .collect();
    base64::engine::general_purpose::STANDARD.encode(utf16)
}

pub fn build_security_status(strict_hash_verification: bool) -> SecurityStatus {
    let score = if strict_hash_verification { 100 } else { 85 };
    SecurityStatus {
        csp_enabled: true,
        strict_hash_verification,
        https_only_enforced: true,
        trusted_domains_count: ALLOWED_DOWNLOAD_HOSTS.len(),
        zip_slip_protection: true,
        jvm_arg_sanitizer: true,
        java_binary_validation: true,
        encoded_updater_exec: true,
        score,
    }
}
