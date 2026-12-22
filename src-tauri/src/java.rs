use crate::models::{JavaInfo, JavaRecommendation};
use crate::security::validate_java_binary_path;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::Command;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn parse_major_version(text: &str) -> Option<u32> {
    // Look for quoted version like "21.0.5", "17.0.12", "1.8.0_412", "25-ea"
    if let Some(start) = text.find('"') {
        let rest = &text[start + 1..];
        if let Some(end) = rest.find('"') {
            let ver = &rest[..end];
            return parse_major_from_version_str(ver);
        }
    }
    // Fallback: scan whitespace tokens that start with a digit
    for token in text.split_whitespace() {
        let clean = token.trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '.' && c != '_');
        if clean.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false) {
            if let Some(m) = parse_major_from_version_str(clean) {
                return Some(m);
            }
        }
    }
    None
}

fn parse_major_from_version_str(ver: &str) -> Option<u32> {
    let main = ver.split(['-', '+', '_']).next().unwrap_or(ver);
    let mut parts = main.split('.');
    let first: u32 = parts.next()?.parse().ok()?;
    if first == 1 {
        // Legacy Java 1.8.0_xxx -> 8
        parts.next().and_then(|s| s.parse().ok()).or(Some(first))
    } else if (7..=99).contains(&first) {
        Some(first)
    } else {
        None
    }
}

fn detect_vendor(combined: &str, path: &str) -> String {
    let lower = format!("{} {}", combined.to_ascii_lowercase(), path.to_ascii_lowercase());
    if lower.contains("temurin") || lower.contains("adoptium") || lower.contains("adoptopenjdk") {
        "Eclipse Temurin".to_string()
    } else if lower.contains("microsoft") {
        "Microsoft OpenJDK".to_string()
    } else if lower.contains("zulu") || lower.contains("azul") {
        "Azul Zulu".to_string()
    } else if lower.contains("corretto") || lower.contains("amazon") {
        "Amazon Corretto".to_string()
    } else if lower.contains("liberica") || lower.contains("bellsoft") {
        "BellSoft Liberica".to_string()
    } else if lower.contains("graalvm") {
        "GraalVM".to_string()
    } else if lower.contains("semeru") || lower.contains("openj9") {
        "IBM Semeru".to_string()
    } else if lower.contains("sapmachine") {
        "SapMachine".to_string()
    } else if lower.contains("jetbrains") || lower.contains("jbr") {
        "JetBrains Runtime".to_string()
    } else if lower.contains("java(tm)") || lower.contains("oracle") {
        "Oracle Java".to_string()
    } else if lower.contains("openjdk") {
        "OpenJDK".to_string()
    } else {
        "Java".to_string()
    }
}

fn detect_arch(combined: &str, path: &str) -> String {
    let lower = combined.to_ascii_lowercase();
    if lower.contains("64-bit") || lower.contains("amd64") || lower.contains("aarch64") {
        "64-bit".to_string()
    } else if lower.contains("32-bit") || path.to_ascii_lowercase().contains("program files (x86)") {
        "32-bit".to_string()
    } else {
        "64-bit".to_string()
    }
}

fn detect_source_label(path: &str, hint: Option<&str>) -> String {
    if let Some(h) = hint {
        return h.to_string();
    }
    let normalized = path.replace('\\', "/").to_ascii_lowercase();
    if normalized.contains("minecraft launcher/runtime")
        || normalized.contains("microsoft.4297127d64ec6")
        || normalized.contains(".minecraft/runtime")
    {
        "Minecraft Runtime".to_string()
    } else if normalized.contains("/.jdks/") {
        "JetBrains JDK".to_string()
    } else if normalized.contains("/scoop/") {
        "Scoop".to_string()
    } else if normalized.contains("/.gradle/") {
        "Gradle JDK".to_string()
    } else if normalized.contains("/.sdkman/") {
        "SDKMAN".to_string()
    } else if normalized.contains("program files")
        || normalized.contains("/programs/")
        || normalized.starts_with("/usr/")
        || normalized.starts_with("/library/java/")
    {
        "System".to_string()
    } else if normalized == "java" || normalized == "java.exe" {
        "PATH".to_string()
    } else {
        "Manual".to_string()
    }
}

pub fn check_java_with_source(java_path: &str, source_hint: Option<&str>) -> JavaInfo {
    let trimmed = java_path.trim();
    if trimmed.is_empty() {
        return JavaInfo {
            path: String::new(),
            version: "Path not specified".to_string(),
            valid: false,
            major_version: None,
            vendor: String::new(),
            arch: String::new(),
            source: String::new(),
        };
    }

    if let Err(security_err) = validate_java_binary_path(trimmed) {
        return JavaInfo {
            path: trimmed.to_string(),
            version: security_err,
            valid: false,
            major_version: None,
            vendor: String::new(),
            arch: String::new(),
            source: detect_source_label(trimmed, source_hint),
        };
    }

    // On Windows, javaw.exe produces no stdout/stderr for -version; probe sibling java.exe instead
    let probe_path: PathBuf = {
        let p = Path::new(trimmed);
        let lower_name = p
            .file_name()
            .and_then(|n| n.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();
        if lower_name == "javaw.exe" {
            let sibling = p.with_file_name("java.exe");
            if sibling.is_file() {
                sibling
            } else {
                p.to_path_buf()
            }
        } else if lower_name == "javaw" {
            let sibling = p.with_file_name("java");
            if sibling.is_file() {
                sibling
            } else {
                p.to_path_buf()
            }
        } else {
            p.to_path_buf()
        }
    };

    let mut cmd = Command::new(&probe_path);
    cmd.arg("-version");
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    match cmd.output() {
        Ok(output) => {
            let stderr = String::from_utf8_lossy(&output.stderr);
            let stdout = String::from_utf8_lossy(&output.stdout);
            let combined = if !stderr.trim().is_empty() {
                stderr.to_string()
            } else {
                stdout.to_string()
            };
            let first_line = combined
                .lines()
                .map(str::trim)
                .find(|l| {
                    !l.is_empty()
                        && !l.starts_with("Picked up ")
                        && !l.starts_with("NOTE:")
                })
                .unwrap_or("Unknown Java")
                .to_string();
            let valid = output.status.success();
            let major_version = if valid {
                parse_major_version(&combined)
            } else {
                None
            };
            let vendor = if valid {
                detect_vendor(&combined, trimmed)
            } else {
                String::new()
            };
            let arch = if valid {
                detect_arch(&combined, trimmed)
            } else {
                String::new()
            };
            let source = detect_source_label(trimmed, source_hint);

            JavaInfo {
                path: trimmed.to_string(),
                version: first_line,
                valid,
                major_version,
                vendor,
                arch,
                source,
            }
        }
        Err(_) => JavaInfo {
            path: trimmed.to_string(),
            version: "Java не найдена".to_string(),
            valid: false,
            major_version: None,
            vendor: String::new(),
            arch: String::new(),
            source: detect_source_label(trimmed, source_hint),
        },
    }
}

pub fn check_java(java_path: &str) -> JavaInfo {
    check_java_with_source(java_path, None)
}

fn push_if_java_in_dir(dir: &Path, source: &'static str, out: &mut Vec<(PathBuf, &'static str)>) {
    let bin = dir.join("bin").join(java_bin_name());
    if bin.is_file() {
        out.push((bin, source));
        return;
    }
    let jre_bin = dir.join("jre").join("bin").join(java_bin_name());
    if jre_bin.is_file() {
        out.push((jre_bin, source));
    }
}

fn scan_parent_dir(root: &Path, source: &'static str, out: &mut Vec<(PathBuf, &'static str)>) {
    let Ok(entries) = std::fs::read_dir(root) else {
        return;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            push_if_java_in_dir(&p, source, out);
        }
    }
}

#[cfg(target_os = "windows")]
fn scan_minecraft_runtimes(root: &Path, out: &mut Vec<(PathBuf, &'static str)>) {
    // Official Minecraft Launcher runtime structure:
    // <root>/<component>/<platform>/<component>/bin/java.exe
    let Ok(components) = std::fs::read_dir(root) else {
        return;
    };
    for comp in components.flatten() {
        let comp_path = comp.path();
        if !comp_path.is_dir() {
            continue;
        }
        if let Ok(platforms) = std::fs::read_dir(&comp_path) {
            for plat in platforms.flatten() {
                let plat_path = plat.path();
                if !plat_path.is_dir() {
                    continue;
                }
                // Check direct bin/java.exe and one more nested level
                push_if_java_in_dir(&plat_path, "Minecraft Runtime", out);
                if let Ok(inners) = std::fs::read_dir(&plat_path) {
                    for inner in inners.flatten() {
                        let inner_path = inner.path();
                        if inner_path.is_dir() {
                            push_if_java_in_dir(&inner_path, "Minecraft Runtime", out);
                        }
                    }
                }
            }
        }
    }
}

fn canonical_key(path: &Path) -> String {
    let normalized = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let s = normalized.to_string_lossy();
    let stripped = s.strip_prefix(r"\\?\").unwrap_or(&s);
    if cfg!(target_os = "windows") {
        stripped.to_ascii_lowercase()
    } else {
        stripped.to_string()
    }
}

pub fn detect_java_installations() -> Vec<JavaInfo> {
    let mut candidates: Vec<(PathBuf, &'static str)> = Vec::new();

    // 1. JAVA_HOME
    if let Ok(java_home) = std::env::var("JAVA_HOME") {
        if !java_home.trim().is_empty() {
            push_if_java_in_dir(Path::new(&java_home), "JAVA_HOME", &mut candidates);
        }
    }

    // 2. PATH entries (resolved to real file paths for clean deduplication)
    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let exe = dir.join(java_bin_name());
            if exe.is_file() {
                candidates.push((exe, "PATH"));
            }
        }
    }

    // 3. Windows standard JVM directories, user JDKs, Scoop, and Minecraft Launcher runtimes
    #[cfg(target_os = "windows")]
    {
        let system_roots = [
            "C:\\Program Files\\Eclipse Adoptium",
            "C:\\Program Files\\AdoptOpenJDK",
            "C:\\Program Files\\Java",
            "C:\\Program Files\\Microsoft",
            "C:\\Program Files\\Zulu",
            "C:\\Program Files\\BellSoft",
            "C:\\Program Files\\Amazon Corretto",
            "C:\\Program Files\\Oracle",
            "C:\\Program Files\\GraalVM",
            "C:\\Program Files\\Semeru",
            "C:\\Program Files\\SapMachine",
            "C:\\Program Files\\OpenJDK",
            "C:\\Program Files (x86)\\Java",
            "C:\\Program Files (x86)\\Eclipse Adoptium",
        ];
        for root in system_roots {
            scan_parent_dir(Path::new(root), "System", &mut candidates);
        }

        if let Ok(local_app) = std::env::var("LOCALAPPDATA") {
            let local_p = PathBuf::from(&local_app);
            for vendor in [
                "Eclipse Adoptium",
                "Microsoft",
                "Zulu",
                "BellSoft",
                "Amazon Corretto",
                "Java",
            ] {
                scan_parent_dir(&local_p.join("Programs").join(vendor), "System", &mut candidates);
            }
            // Microsoft Store Minecraft Launcher Java runtimes
            scan_minecraft_runtimes(
                &local_p
                    .join("Packages")
                    .join("Microsoft.4297127D64EC6_8wekyb3d8bbwe")
                    .join("LocalCache")
                    .join("Local")
                    .join("runtime"),
                &mut candidates,
            );
        }

        if let Ok(app_data) = std::env::var("APPDATA") {
            scan_minecraft_runtimes(
                &PathBuf::from(&app_data).join(".minecraft").join("runtime"),
                &mut candidates,
            );
        }

        scan_minecraft_runtimes(
            Path::new("C:\\Program Files (x86)\\Minecraft Launcher\\runtime"),
            &mut candidates,
        );

        if let Ok(user_profile) = std::env::var("USERPROFILE") {
            let home = PathBuf::from(&user_profile);
            scan_parent_dir(&home.join(".jdks"), "JetBrains JDK", &mut candidates);
            scan_parent_dir(&home.join(".gradle").join("jdks"), "Gradle JDK", &mut candidates);

            // Scoop JDK installations
            let scoop_apps = home.join("scoop").join("apps");
            if let Ok(entries) = std::fs::read_dir(&scoop_apps) {
                for entry in entries.flatten() {
                    let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
                    if name.contains("jdk")
                        || name.contains("java")
                        || name.contains("temurin")
                        || name.contains("zulu")
                        || name.contains("corretto")
                        || name.contains("graalvm")
                        || name.contains("liberica")
                        || name.contains("sapmachine")
                    {
                        push_if_java_in_dir(&entry.path().join("current"), "Scoop", &mut candidates);
                    }
                }
            }
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        for root in ["/usr/lib/jvm", "/usr/local/lib/jvm", "/opt"] {
            scan_parent_dir(Path::new(root), "System", &mut candidates);
        }
        // macOS JDK bundles place the binary at <jdk>/Contents/Home/bin/java
        let mac_root = Path::new("/Library/Java/JavaVirtualMachines");
        if let Ok(entries) = std::fs::read_dir(mac_root) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_dir() {
                    push_if_java_in_dir(&p.join("Contents").join("Home"), "System", &mut candidates);
                    push_if_java_in_dir(&p, "System", &mut candidates);
                }
            }
        }
        if let Ok(home) = std::env::var("HOME") {
            let h = PathBuf::from(home);
            scan_parent_dir(&h.join(".jdks"), "JetBrains JDK", &mut candidates);
            scan_parent_dir(&h.join(".gradle").join("jdks"), "Gradle JDK", &mut candidates);
            scan_parent_dir(&h.join(".sdkman/candidates/java"), "SDKMAN", &mut candidates);
            scan_parent_dir(&h.join(".asdf/installs/java"), "asdf", &mut candidates);
            scan_parent_dir(&h.join(".local/share/mise/installs/java"), "mise", &mut candidates);
            let mac_user_jvm = h.join("Library/Java/JavaVirtualMachines");
            if let Ok(entries) = std::fs::read_dir(&mac_user_jvm) {
                for entry in entries.flatten() {
                    let p = entry.path();
                    if p.is_dir() {
                        push_if_java_in_dir(&p.join("Contents").join("Home"), "System", &mut candidates);
                    }
                }
            }
        }
    }

    // Fallback to bare "java" if PATH scan yielded nothing
    if candidates.is_empty() {
        candidates.push((PathBuf::from(java_bin_name()), "PATH"));
    }

    // Deduplicate candidates by canonical path preserving priority order
    let mut seen: HashSet<String> = HashSet::new();
    let mut unique: Vec<(String, &'static str)> = Vec::new();
    for (path, source) in candidates {
        let key = canonical_key(&path);
        if seen.insert(key) {
            unique.push((path.to_string_lossy().to_string(), source));
        }
    }

    // Probe all candidates in parallel
    let checked: Vec<JavaInfo> = std::thread::scope(|scope| {
        let handles: Vec<_> = unique
            .iter()
            .map(|(p, src)| scope.spawn(move || check_java_with_source(p, Some(src))))
            .collect();
        handles
            .into_iter()
            .filter_map(|h| h.join().ok())
            .collect()
    });

    let mut valid: Vec<JavaInfo> = checked.into_iter().filter(|info| info.valid).collect();

    // Sort: 64-bit first, then higher major version first, then non-Minecraft-runtime first
    valid.sort_by(|a, b| {
        let a_64 = a.arch != "32-bit";
        let b_64 = b.arch != "32-bit";
        b_64.cmp(&a_64)
            .then_with(|| b.major_version.unwrap_or(0).cmp(&a.major_version.unwrap_or(0)))
            .then_with(|| {
                let a_mc = a.source == "Minecraft Runtime";
                let b_mc = b.source == "Minecraft Runtime";
                a_mc.cmp(&b_mc)
            })
            .then_with(|| a.path.cmp(&b.path))
    });

    valid
}

/// Determines the recommended Java major version for a given Minecraft version string.
pub fn recommended_java_major(mc_version: &str) -> u32 {
    let v = mc_version.trim();

    // Handle snapshots like "24w14a", "25w02a", "21w19a"
    if let Some((yy_str, rest)) = v.split_once('w') {
        if let (Ok(yy), Ok(ww)) = (
            yy_str.parse::<u32>(),
            rest.chars()
                .take_while(|c| c.is_ascii_digit())
                .collect::<String>()
                .parse::<u32>(),
        ) {
            if yy >= 26 {
                return 25;
            }
            if yy > 24 || (yy == 24 && ww >= 14) {
                return 21;
            }
            if yy > 21 || (yy == 21 && ww >= 19) {
                return 17;
            }
            return 8;
        }
    }

    // Standard release / pre-release / rc versions
    let core = v.split(['-', ' ']).next().unwrap_or(v);
    let parts: Vec<u32> = core
        .split('.')
        .filter_map(|p| p.parse::<u32>().ok())
        .collect();

    if parts.len() >= 2 {
        if parts[0] >= 26 {
            // CalVer Minecraft 26.1+ requires Java 25
            return 25;
        }
        if parts[0] == 1 {
            let minor = parts[1];
            let patch = parts.get(2).copied().unwrap_or(0);
            if minor >= 21 || (minor == 20 && patch >= 5) {
                return 21;
            }
            if minor >= 17 {
                return 17;
            }
            return 8;
        }
    }

    // Safe modern default
    21
}

/// Selects the best matching Java installation for a given Minecraft version.
pub fn select_best_java(
    mc_version: &str,
    required_major_override: Option<u32>,
    installed: &[JavaInfo],
    preferred_path: Option<&str>,
) -> JavaRecommendation {
    let required = required_major_override.unwrap_or_else(|| recommended_java_major(mc_version));
    let valid_javas: Vec<&JavaInfo> = installed.iter().filter(|j| j.valid).collect();

    if valid_javas.is_empty() {
        return JavaRecommendation {
            mc_version: mc_version.to_string(),
            required_major: required,
            selected: None,
            status: "missing".to_string(),
            reason: format!(
                "Java not found. Minecraft {mc_version} requires Java {required}."
            ),
        };
    }

    let pref_key = preferred_path
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| canonical_key(Path::new(s)));

    // Score each candidate: higher is better
    let score_java = |j: &JavaInfo| -> (i32, i32, i32, i32) {
        let major = j.major_version.unwrap_or(0);
        let tier = if major == required {
            4 // exact match
        } else if required >= 17 && major > required {
            3 // newer compatible JDK (e.g. Java 21 for MC 1.20.1)
        } else if required == 17 && major == 16 {
            2
        } else if major > 0 {
            1 // mismatch fallback
        } else {
            0
        };
        let is_64 = if j.arch != "32-bit" { 1 } else { 0 };
        let is_preferred = pref_key
            .as_deref()
            .map(|p| canonical_key(Path::new(&j.path)) == p)
            .unwrap_or(false) as i32;
        // For compatible (> required), prefer the closest major above required (e.g. 21 over 25 for 17)
        let closeness = if major >= required {
            -(major as i32 - required as i32)
        } else {
            major as i32 - required as i32
        };
        (tier, is_64, is_preferred, closeness)
    };

    let best = valid_javas
        .into_iter()
        .max_by_key(|j| score_java(j))
        .cloned();

    match best {
        Some(chosen) => {
            let major = chosen.major_version.unwrap_or(0);
            let (status, reason) = if major == required {
                (
                    "exact".to_string(),
                    format!("{} (Java {})", chosen.vendor, major),
                )
            } else if required >= 17 && major > required {
                (
                    "compatible".to_string(),
                    format!("{} (Java {}, recommended Java {})", chosen.vendor, major, required),
                )
            } else {
                (
                    "mismatch".to_string(),
                    format!(
                        "Minecraft {} requires Java {}, found Java {}",
                        mc_version,
                        required,
                        if major > 0 {
                            major.to_string()
                        } else {
                            "?".to_string()
                        }
                    ),
                )
            };

            JavaRecommendation {
                mc_version: mc_version.to_string(),
                required_major: required,
                selected: Some(chosen),
                status,
                reason,
            }
        }
        None => JavaRecommendation {
            mc_version: mc_version.to_string(),
            required_major: required,
            selected: None,
            status: "missing".to_string(),
            reason: format!("Java {required} not found for Minecraft {mc_version}"),
        },
    }
}

fn java_bin_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "java.exe"
    } else {
        "java"
    }
}
