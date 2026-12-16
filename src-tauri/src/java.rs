use crate::models::JavaInfo;
use std::collections::HashSet;
use std::path::PathBuf;
use std::process::Command;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

pub fn check_java(java_path: &str) -> JavaInfo {
    let trimmed = java_path.trim();
    if trimmed.is_empty() {
        return JavaInfo {
            path: String::new(),
            version: "Не указан путь".to_string(),
            valid: false,
        };
    }

    let mut cmd = Command::new(trimmed);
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
                .next()
                .unwrap_or("Unknown Java")
                .trim()
                .to_string();
            JavaInfo {
                path: trimmed.to_string(),
                version: first_line,
                valid: output.status.success(),
            }
        }
        Err(_) => JavaInfo {
            path: trimmed.to_string(),
            version: "Java не найдена".to_string(),
            valid: false,
        },
    }
}

pub fn detect_java_installations() -> Vec<JavaInfo> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    if let Ok(java_home) = std::env::var("JAVA_HOME") {
        let exe = PathBuf::from(&java_home).join("bin").join(java_bin_name());
        if exe.exists() {
            candidates.push(exe);
        }
    }

    // Check standard Windows JVM directories
    #[cfg(target_os = "windows")]
    {
        let roots = [
            "C:\\Program Files\\Eclipse Adoptium",
            "C:\\Program Files\\Java",
            "C:\\Program Files\\Microsoft",
            "C:\\Program Files\\Zulu",
            "C:\\Program Files\\BellSoft",
            "C:\\Program Files\\Amazon Corretto",
        ];
        for root in roots {
            if let Ok(entries) = std::fs::read_dir(root) {
                for entry in entries.flatten() {
                    let exe = entry.path().join("bin").join("java.exe");
                    if exe.exists() {
                        candidates.push(exe);
                    }
                }
            }
        }
    }

    // Fallback to PATH "java"
    candidates.push(PathBuf::from(java_bin_name()));

    // Deduplicate candidates preserving priority order
    let mut unique_paths = Vec::new();
    for path in candidates {
        let s = path.to_string_lossy().to_string();
        let key = s.to_lowercase();
        if seen.insert(key) {
            unique_paths.push(s);
        }
    }

    // Probe all candidates in parallel to avoid sequential process-spawn latency
    let checked: Vec<JavaInfo> = std::thread::scope(|scope| {
        let handles: Vec<_> = unique_paths
            .iter()
            .map(|p| scope.spawn(move || check_java(p)))
            .collect();
        handles
            .into_iter()
            .filter_map(|h| h.join().ok())
            .collect()
    });

    checked.into_iter().filter(|info| info.valid).collect()
}

fn java_bin_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "java.exe"
    } else {
        "java"
    }
}
