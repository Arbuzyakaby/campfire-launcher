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

pub fn sha1_file(path: &Path) -> Result<String, String> {
    let mut file = fs::File::open(path).map_err(|e| format!("Failed to open {}: {e}", path.display()))?;
    let mut hasher = Sha1::new();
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

/// Validates a redirect target URL against both download and update allowlists.
pub fn is_allowed_redirect_url(url: &Url) -> bool {
    if url.scheme() != "https" || !url.username().is_empty() || url.password().is_some() {
        return false;
    }
    let Some(host) = url.host_str().map(|h| h.to_ascii_lowercase()) else {
        return false;
    };
    ALLOWED_DOWNLOAD_HOSTS
        .iter()
        .any(|h| host == *h || host.ends_with(&format!(".{h}")))
        || ALLOWED_UPDATE_HOSTS.iter().any(|h| host == *h)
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

/// Blocks storing launcher data inside critical OS directories (Windows, macOS, Linux).
pub fn validate_data_dir(dir: &Path) -> Result<(), String> {
    let s = dir.to_string_lossy().trim().to_string();
    if s.is_empty() || s.contains('\0') {
        return Err("Data directory path cannot be empty".to_string());
    }
    if dir
        .components()
        .any(|c| matches!(c, std::path::Component::ParentDir))
    {
        return Err(format!(
            "Security block: data directory path must not contain '..' traversal: '{s}'"
        ));
    }

    let lower_win = s.replace('/', "\\").trim_end_matches('\\').to_ascii_lowercase();
    // Block Windows bare drive roots like "C:", "D:", etc.
    if lower_win.len() == 2
        && lower_win.as_bytes()[0].is_ascii_alphabetic()
        && lower_win.as_bytes()[1] == b':'
    {
        return Err(format!(
            "Security block: cannot use bare drive root '{s}' as launcher data folder"
        ));
    }
    let forbidden_win_exact = [
        "c:\\windows",
        "c:\\windows\\system32",
        "c:\\program files",
        "c:\\program files (x86)",
        "c:\\programdata",
        "",
        "\\",
    ];
    let forbidden_win_prefixes = [
        "c:\\windows\\",
        "c:\\program files\\",
        "c:\\program files (x86)\\",
    ];
    if forbidden_win_exact.iter().any(|f| lower_win == *f)
        || forbidden_win_prefixes.iter().any(|p| lower_win.starts_with(p))
    {
        return Err(format!(
            "Security block: cannot use protected system directory '{s}' as launcher data folder"
        ));
    }

    let lower_unix = s.replace('\\', "/").trim_end_matches('/').to_ascii_lowercase();
    let forbidden_unix_exact = [
        "", "/", "/bin", "/boot", "/dev", "/etc", "/lib", "/lib64", "/proc", "/root", "/run",
        "/sbin", "/sys", "/usr", "/var", "/system", "/library", "/applications",
    ];
    let forbidden_unix_prefixes = [
        "/bin/", "/boot/", "/dev/", "/etc/", "/lib/", "/lib64/", "/proc/", "/sbin/", "/sys/",
        "/usr/", "/system/",
    ];
    if forbidden_unix_exact.iter().any(|f| lower_unix == *f)
        || forbidden_unix_prefixes.iter().any(|p| lower_unix.starts_with(p))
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

/// Splits a command-line string respecting single and double quotes.
fn split_quoted_args(raw: &str) -> Vec<String> {
    let mut args = Vec::new();
    let mut current = String::new();
    let mut quote: Option<char> = None;
    let mut escaped = false;

    for ch in raw.chars() {
        if escaped {
            current.push(ch);
            escaped = false;
            continue;
        }
        if ch == '\\' && quote == Some('"') {
            escaped = true;
            continue;
        }
        if let Some(q) = quote {
            if ch == q {
                quote = None;
            } else {
                current.push(ch);
            }
        } else if ch == '"' || ch == '\'' {
            quote = Some(ch);
        } else if ch.is_whitespace() {
            if !current.is_empty() {
                args.push(std::mem::take(&mut current));
            }
        } else {
            current.push(ch);
        }
    }
    if !current.is_empty() {
        args.push(current);
    }
    args
}

/// Filters user-supplied custom JVM flags to block RCE/agent-injection directives.
/// Returns (allowed_args, blocked_args).
pub fn sanitize_jvm_args(raw: &str) -> (Vec<String>, Vec<String>) {
    let mut allowed = Vec::new();
    let mut blocked = Vec::new();

    for token in split_quoted_args(raw) {
        let lower = token.to_ascii_lowercase();
        let is_dangerous = lower.starts_with("-xx:onerror")
            || lower.starts_with("-xx:onoutofmemoryerror")
            || lower.starts_with("-xx:errorfile")
            || lower.starts_with("-xx:flags=")
            || lower.starts_with("-xx:compilecommandfile=")
            || lower.starts_with("-javaagent")
            || lower.starts_with("-agentlib")
            || lower.starts_with("-agentpath")
            || lower.starts_with("-xbootclasspath")
            || lower.starts_with("-djava.system.class.loader=")
            || lower.starts_with("-djava.library.path=")
            || lower.starts_with("--patch-module")
            || lower.starts_with('@')
            || lower.contains('\0');

        if is_dangerous {
            blocked.push(token);
        } else {
            allowed.push(token);
        }
    }

    (allowed, blocked)
}

/// Standard Minecraft offline UUID: UUID v3 computed from raw MD5("OfflinePlayer:<username>").
pub fn minecraft_offline_uuid(username: &str) -> String {
    let input = format!("OfflinePlayer:{username}");
    let mut digest = md5_digest(input.as_bytes());
    // RFC 4122 version 3 (MD5) and variant 1 (10xx)
    digest[6] = (digest[6] & 0x0f) | 0x30;
    digest[8] = (digest[8] & 0x3f) | 0x80;
    uuid::Uuid::from_bytes(digest).to_string()
}

/// Pure-Rust RFC 1321 MD5 implementation (used solely for standard Minecraft offline UUIDs).
fn md5_digest(data: &[u8]) -> [u8; 16] {
    const S: [u32; 64] = [
        7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
        5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
        6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
    ];
    const K: [u32; 64] = [
        0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
        0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
        0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
        0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
        0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
        0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
        0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
        0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
    ];

    let mut msg = data.to_vec();
    let bit_len = (data.len() as u64).wrapping_mul(8);
    msg.push(0x80);
    while msg.len() % 64 != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_le_bytes());

    let mut a0: u32 = 0x67452301;
    let mut b0: u32 = 0xefcdab89;
    let mut c0: u32 = 0x98badcfe;
    let mut d0: u32 = 0x10325476;

    for chunk in msg.chunks_exact(64) {
        let mut m = [0u32; 16];
        for i in 0..16 {
            m[i] = u32::from_le_bytes([
                chunk[i * 4],
                chunk[i * 4 + 1],
                chunk[i * 4 + 2],
                chunk[i * 4 + 3],
            ]);
        }
        let (mut a, mut b, mut c, mut d) = (a0, b0, c0, d0);
        for i in 0..64 {
            let (f, g) = match i {
                0..=15 => ((b & c) | (!b & d), i),
                16..=31 => ((d & b) | (!d & c), (5 * i + 1) % 16),
                32..=47 => (b ^ c ^ d, (3 * i + 5) % 16),
                _ => (c ^ (b | !d), (7 * i) % 16),
            };
            let temp = d;
            d = c;
            c = b;
            let sum = a.wrapping_add(f).wrapping_add(K[i]).wrapping_add(m[g]);
            b = b.wrapping_add(sum.rotate_left(S[i]));
            a = temp;
        }
        a0 = a0.wrapping_add(a);
        b0 = b0.wrapping_add(b);
        c0 = c0.wrapping_add(c);
        d0 = d0.wrapping_add(d);
    }

    let mut out = [0u8; 16];
    out[0..4].copy_from_slice(&a0.to_le_bytes());
    out[4..8].copy_from_slice(&b0.to_le_bytes());
    out[8..12].copy_from_slice(&c0.to_le_bytes());
    out[12..16].copy_from_slice(&d0.to_le_bytes());
    out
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offline_uuid_matches_minecraft_standard() {
        assert_eq!(
            minecraft_offline_uuid("Notch"),
            "b50ad385-829d-3141-a216-7e7d7539ba7f"
        );
    }

    #[test]
    fn sanitize_jvm_args_preserves_quotes_and_blocks_rce() {
        let (allowed, blocked) = sanitize_jvm_args(
            r#"-XX:+UseZGC -Dfoo="hello world" -javaagent:evil.jar -XX:Flags=bad.txt --patch-module java.base=x"#,
        );
        assert_eq!(allowed, vec!["-XX:+UseZGC", "-Dfoo=hello world"]);
        assert_eq!(blocked.len(), 3);
    }
}
