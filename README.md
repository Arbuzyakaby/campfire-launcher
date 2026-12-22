<a id="top"></a>

<div align="center">

<img src="src/assets/campfire-hero.jpg" alt="Campfire Launcher Hero" width="100%" />

<br />
<br />

# 🔥 Campfire Launcher

**Lightweight, fast, security-hardened Minecraft launcher built with Rust + Tauri 2 — with smart Java routing, native Modrinth content management, and built-in worlds & backups**

<p>
  <a href="README.md"><strong>🇺🇸 English</strong></a>
  <span> · </span>
  <a href="README.ru.md">🇷🇺 Русский</a>
</p>

<p>
  <a href="https://github.com/Arbuzyakaby/campfire-launcher/releases/latest">
    <img src="https://img.shields.io/github/v/release/Arbuzyakaby/campfire-launcher?style=for-the-badge&color=f97316&label=Release&logo=github" alt="Latest Release" />
  </a>
  <a href="https://github.com/Arbuzyakaby/campfire-launcher/releases">
    <img src="https://img.shields.io/github/downloads/Arbuzyakaby/campfire-launcher/total?style=for-the-badge&color=ea580c&label=Downloads&logo=rocket&logoColor=white" alt="Total Downloads" />
  </a>
  <a href="https://github.com/Arbuzyakaby/campfire-launcher/stargazers">
    <img src="https://img.shields.io/github/stars/Arbuzyakaby/campfire-launcher?style=for-the-badge&color=f59e0b&label=Stars" alt="GitHub Stars" />
  </a>
  <img src="https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0078D4?style=for-the-badge&logo=windows11&logoColor=white" alt="Windows 10/11 x64" />
</p>

<p>
  <img src="https://img.shields.io/badge/Tauri_2-24C8DB?style=flat-square&logo=tauri&logoColor=black" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/Rust-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust" />
  <img src="https://img.shields.io/badge/React_19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript_5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Vite_6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Modrinth_API_v2-1BD96A?style=flat-square&logo=modrinth&logoColor=black" alt="Modrinth API v2" />
</p>

<h4>
  <a href="https://github.com/Arbuzyakaby/campfire-launcher/releases/latest">⬇️ Download v2.0.0</a>
  <span> · </span>
  <a href="#-features">✨ Features</a>
  <span> · </span>
  <a href="#-architecture--speed">⚡ Architecture</a>
  <span> · </span>
  <a href="#-security">🛡️ Security</a>
  <span> · </span>
  <a href="#-build-from-source">🧑‍💻 Build</a>
  <span> · </span>
  <a href="#-changelog">📋 Changelog</a>
</h4>

</div>

---

> [!TIP]
> **Already using an older version?** Open Campfire Launcher and let the built-in auto-updater download, verify the **SHA-256** checksum via `SHA256SUMS.txt`, and upgrade you to **v2.0.0** in one click.

---

## 📥 Download

Grab the latest Windows build from **[GitHub Releases](https://github.com/Arbuzyakaby/campfire-launcher/releases/latest)** (built automatically via GitHub Actions on every `v*` tag):

| Edition | Asset | Auto-Updater | Best For |
| :--- | :--- | :--- | :--- |
| **📦 Windows Installer** | `Campfire-Launcher-2.0.0-x64-setup.exe` | ✅ Silent NSIS + SHA-256 | Daily driver with Start Menu shortcut |
| **🎒 Portable Archive** | `Campfire-Launcher-2.0.0-portable-x64.zip` | ✅ In-place swap + SHA-256 | USB drives or zero-install setups |
| **🔐 Checksums** | `SHA256SUMS.txt` | ✅ Verified automatically | Independent SHA-256 verification |

> [!IMPORTANT]
> **Requirements:** Windows 10 / 11 (x64) for prebuilt releases and at least one installed Java runtime (Eclipse Temurin, Microsoft OpenJDK, Azul Zulu, Amazon Corretto, BellSoft, Oracle, GraalVM, JetBrains JDK, Scoop, or official Minecraft Launcher runtimes). Linux and macOS can be built from source.

---

## ✨ Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🧩 Profiles 2.0 & Instance Studio</h3>
      <p>Create <strong>Vanilla</strong>, <strong>Fabric</strong>, or <strong>NeoForge</strong> instances with live preview, quick templates, searchable version list, and Java compatibility badges. Edit any profile's name, color, RAM, Java path, JVM args, window resolution, fullscreen mode, and notes. Duplicate, favorite (★), track playtime, and export <code>.zip</code> backups.</p>
    </td>
    <td width="50%" valign="top">
      <h3>📦 Mods & Content 2.0 (Modrinth)</h3>
      <p>Browse and install <strong>Mods</strong>, <strong>Resource Packs</strong>, <strong>Shaders</strong>, and <strong>Data Packs</strong> directly from Modrinth API v2. Features recursive dependency resolution, batch update checking with <em>Update All</em>, curated starter presets, instant <code>.disabled</code> toggling, and 2-click delete confirmation.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🗺️ Worlds, Backups & Screenshots</h3>
      <p>Manage saves from the dedicated <strong>Worlds</strong> tab with world icons, sizes, and last-modified timestamps. Create and restore <code>.zip</code> world backups in one click (protected against Zip Slip and zip bombs), and browse or delete recent screenshots in the built-in gallery.</p>
    </td>
    <td width="50%" valign="top">
      <h3>☕ Smart Java Auto-Selection</h3>
      <p>Deep parallel scanner discovers JDK/JRE installations on Windows, Linux, and macOS (<code>Contents/Home</code>) and automatically picks the right runtime for every Minecraft version — no more crashes switching between <code>1.16.5</code>, <code>1.20.1</code>, <code>1.21.x</code>, and <code>26.1+</code>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🪄 Interactive Onboarding v2</h3>
      <p>Fully localized (EN/RU) 5-step first-run wizard with live language switching, offline nickname validation and random cozy names, system RAM detection, full Java list with compatibility badges & Temurin download link, first-instance setup, and optional Performance Starter Pack.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🖥️ Smart Console & Dual Themes</h3>
      <p>Live batched JVM log viewer with search, auto-scroll toggle, log export to file, and automatic crash hint detection (<code>OutOfMemoryError</code>, wrong Java, duplicate/incompatible mods, Mixin errors). Styled with <em>Campfire Dark</em> and <em>Parchment Light</em> themes, <code>reducedMotion</code> support, and automatic EN/RU OS locale detection.</p>
    </td>
  </tr>
</table>

---

## ⚡ Architecture & Speed

```mermaid
flowchart LR
    A["🚀 App Launch"] --> B["⚡ Instant UI<br/>(Non-Blocking)"]
    A -.-> C["🧠 Background Warmup<br/>Java + Mojang Cache"]

    D["▶️ Click Play"] --> E["☕ Smart Java Router<br/>(26.1+→J25, 1.20.5+→J21,<br/>1.17+→J17, ≤1.16.5→J8)"]
    E --> F{"⚡ Parallel<br/>tokio::join!"}
    F --> G["client.jar"]
    F --> H["Fabric / NeoForge"]
    F --> I["assetIndex.json"]
    G & H & I --> J["🔍 Multi-Core<br/>Integrity Check"]
    J --> K["🌐 HTTP/2 Downloader<br/>(up to 64 threads + SHA-1)"]
    K --> L["🎮 Launch JVM<br/>(Cached .natives-ok)"]
```

- **Zero-blocking startup:** Java discovery and Mojang version manifest refresh run in background Tokio tasks while the UI renders immediately.
- **Stale-While-Revalidate cache:** Version lists load from disk (`mc_versions.json`) and refresh quietly in the background.
- **HTTP/2 + configurable concurrency:** Adaptive download pool supporting 4–64 concurrent transfers with automatic fallback Maven mirrors for NeoForge (`CreeperHost` → `BMCLAPI` → `Maven Central` → `maven.neoforged.net`).
- **Cached native libraries:** Skips redundant `natives` extraction via `.natives-ok` markers and cleans stale natives cleanly.

---

## ☕ Java Version Routing

When **Smart Java Auto-Selection** is enabled, Campfire resolves the best available 64-bit runtime based on the Minecraft version (and Mojang manifest metadata):

| Minecraft Version | Recommended Java |
| :--- | :--- |
| `26.1+` (CalVer) | **Java 25** |
| `1.20.5 – 1.21.x` | **Java 21** |
| `1.17 – 1.20.4` | **Java 17** |
| `1.16.5` and older | **Java 8** |

---

## 🛡️ Security

Campfire Launcher applies defense-in-depth across network, filesystem, archive, WebView, JVM execution, and update boundaries (`src-tauri/src/security.rs`):

| Layer | Protection |
| :--- | :--- |
| **Network Allowlists** | HTTPS-only enforcement with strict allowlists (**17** trusted download hosts + **4** official GitHub release/update hosts), credential-in-URL rejection, and redirect allowlist validation. |
| **Cryptographic Verification** | **SHA-1** for Mojang client/libraries/assets, **SHA-512** for Modrinth downloads + on-demand **Security Center** mod audit, and streaming **SHA-256** verification for auto-updates via `SHA256SUMS.txt`. |
| **Safe Auto-Updater** | Official GitHub repository URL pinning and UTF-16LE Base64 PowerShell `-EncodedCommand` execution on Windows (eliminates `cmd.exe` shell injection). |
| **WebView Hardening** | Strict **Content Security Policy (CSP)** in `tauri.conf.json` (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`) and safe Markdown rendering for release notes. |
| **Process & JVM Safety** | Custom JVM flag sanitizer, strict `java`/`javaw` executable path validation, version ID traversal guard, and protected OS directory checks. |
| **Archive Protection** | `enclosed_name()` **Zip Slip** rejection plus **2,000-entry** / **256 MiB** anti-zip-bomb caps on native jars, backups, and update archives. |
| **Atomic Config & Data** | Atomic config writes with backups on corrupt JSON, standard Minecraft Offline UUID (`MD5("OfflinePlayer:" + name)`), and GC flag conflict avoidance. |

---

## ⌨️ Keyboard Shortcuts & Controls

| Action | Shortcut |
| :--- | :--- |
| Switch tabs (Profiles / Mods / Worlds / Console / Settings) | <kbd>Ctrl</kbd> / <kbd>Cmd</kbd> + <kbd>1</kbd>–<kbd>5</kbd> |
| Open Create Instance modal | <kbd>Ctrl</kbd> / <kbd>Cmd</kbd> + <kbd>N</kbd> |
| Close active modal | <kbd>Esc</kbd> |
| Save offline nickname in sidebar | <kbd>Enter</kbd> |
| Adjust RAM on rotary dial | Mouse wheel or vertical drag |
| Safe delete (instance / mod) | Double-click delete button (confirmation window) |

---

## 🧑‍💻 Build from Source

<details>
<summary><strong>📐 Project Structure</strong></summary>

```text
campfire-launcher/
├── .github/workflows/
│   └── release.yml                # Automated Windows build (NSIS + Portable + SHA256SUMS)
├── src/                           # Frontend (React 19 + TypeScript 5 + Vite 6)
│   ├── api.ts                     # Typed Tauri IPC bridge
│   ├── App.tsx                    # Main shell, navigation, shortcuts & state
│   ├── i18n.ts                    # Auto locale detection + full EN/RU dictionaries
│   ├── styles.css                 # Campfire Dark & Parchment Light themes
│   ├── types.ts                   # Shared TypeScript interfaces
│   └── components/
│       ├── ProfilesView.tsx       # Profiles 2.0 hub & trending content
│       ├── CreateProfileModal.tsx # Instance Studio with live preview & Java badges
│       ├── EditProfileModal.tsx   # Per-instance settings (RAM, Java, JVM, resolution, notes)
│       ├── ModsView.tsx           # Modrinth catalog (Mods / Packs / Shaders / Data Packs)
│       ├── WorldsView.tsx         # Saves list, .zip backup/restore & screenshot gallery
│       ├── ConsoleView.tsx        # Smart console with search, export & crash hints
│       ├── SettingsView.tsx       # Security Center, Language, RAM, Java & Updates
│       ├── OnboardingWizard.tsx   # 5-step interactive EN/RU setup wizard
│       ├── LaunchPanel.tsx        # Linear launch progress bar & pipeline status
│       ├── UpdateBanner.tsx       # Verified GitHub Releases updater banner
│       └── Controls.tsx           # Shared UI controls (RAM dial, etc.)
└── src-tauri/                     # Backend (Rust + Tauri 2 + Tokio)
    ├── tauri.conf.json            # Tauri window, bundle & strict CSP config
    └── src/
        ├── lib.rs                 # AppState, caches, background warmup & IPC commands
        ├── security.rs            # SHA-1/256/512, URL allowlists, JVM sanitizer, Zip guards
        ├── java.rs                # Cross-platform JDK/JRE scanner & MC version router
        ├── minecraft.rs           # Parallel HTTP/2 downloader, Fabric/NeoForge & JVM launch
        ├── modrinth.rs            # Modrinth API v2, dependencies, batch updates & audit
        ├── extras.rs              # Worlds, backups, screenshots, content files & exports
        ├── updater.rs             # GitHub Releases updater (SHA-256 + EncodedCommand)
        ├── config.rs              # Atomic config persistence & readable instance folders
        └── models.rs              # Serde data models
```

</details>

<details>
<summary><strong>🛠️ Prerequisites & Commands</strong></summary>

### Prerequisites
- [Node.js](https://nodejs.org/) **20+** (CI builds with Node.js 22)
- [Rust](https://rustup.rs/) (**stable**)
- [Tauri v2 Prerequisites](https://v2.tauri.app/start/prerequisites/) (WebView2 + MSVC Build Tools on Windows; WebKitGTK + dev libraries on Linux; Xcode CLT on macOS)

### Commands

```bash
# 1. Clone the repository
git clone https://github.com/Arbuzyakaby/campfire-launcher.git
cd campfire-launcher

# 2. Install frontend dependencies
npm ci

# 3. Run in development mode (Hot Reload)
npm run tauri dev

# 4. Build optimized release installers
npm run tauri build

# Windows NSIS only (same as CI)
npx tauri build --bundles nsis
```

</details>

<details>
<summary><strong>❓ Frequently Asked Questions</strong></summary>

- **Where are instances, worlds, backups, and exports stored?**  
  By default in `%APPDATA%\CampfireLauncher\instances\<Instance Name>` on Windows (customizable in **Settings**). Logs and exported `.zip` packs live under `logs/` and `exports/` in the data directory.
- **How does language detection work?**  
  `System (Auto)` reads your OS locale (`navigator.language`). Russian/CIS locales select Russian; all other locales select English. You can override it anytime in **Settings** or inside the onboarding wizard.
- **Why does NeoForge install reliably on restricted networks?**  
  Campfire uses an HTTPS Maven fallback chain: `CreeperHost` → `BMCLAPI` → `Maven Central` → `maven.neoforged.net`.
- **How are GitHub Releases built?**  
  Pushing a `v*` tag (or manually triggering `workflow_dispatch`) runs `.github/workflows/release.yml` on `windows-latest`, producing the NSIS installer, portable `.zip`, and `SHA256SUMS.txt`.

</details>

---

## 📋 Changelog

<details open>
<summary><strong>🔥 v2.0.0 — Global Update: Profiles 2.0, Mods 2.0, Worlds & Onboarding v2</strong></summary>

- **Profiles 2.0:** full instance editor (name, color, RAM, Java, JVM args, resolution, fullscreen, notes), duplicate, favorites (★), playtime tracking, and `.zip` export.
- **Mods & Content 2.0:** Modrinth browser switcher (*Mods / Resource Packs / Shaders / Data Packs*), batch update checker with *Update All*, curated starter presets, and 2-click delete confirmation.
- **Worlds, Backups & Screenshots:** dedicated **Worlds** tab with saves list, 1-click `.zip` backup/restore, and screenshot gallery.
- **Onboarding v2:** localized 5-step EN/RU wizard with nickname validation, RAM detection, Java check + Temurin link, starter instance picker, and optional Performance Starter Pack.
- **Smart Console & UX:** search, auto-scroll toggle, log export, crash hint detection (`OutOfMemoryError`, wrong Java, duplicates, Mixin), safe Markdown release notes, `Ctrl/Cmd+1..5` / `Ctrl/Cmd+N` shortcuts, and `reducedMotion` support.
- **Bugfixes & Security Hardening:** standard Offline UUID, atomic config writes with corrupt backups, streaming SHA-256 updater check, stale JAR cleanup on update, redirect URL allowlist enforcement, cross-platform Java detection (Windows / Linux / macOS), GC flag conflict avoidance, and console/mod-install race fixes.

</details>

<details>
<summary><strong>🧩 v1.5.0 — NeoForge Fixes & Complete EN/RU Localization</strong></summary>

- Fixed NeoForge launch & installer issues, resolved v1.4 security/updater edge cases, and completed English & Russian UI translations.

</details>

<details>
<summary><strong>🛡️ v1.4.0 — Security Update & English i18n</strong></summary>

- Added SHA-1/SHA-256/SHA-512 verification, strict CSP, HTTPS host allowlists, JVM flag sanitizer, Zip Slip / Zip Bomb guards, Security Center mod audit, and English localization.

</details>

<details>
<summary><strong>📏 v1.3.1 — Clean Linear Progress Bar</strong></summary>

- Replaced the circular progress ring with a clean linear progress bar showing percentage and file counts.

</details>

<details>
<summary><strong>⚡ v1.3.0 — Smart Java, Instance Studio & Parallel Speedup</strong></summary>

- Added deep JDK/JRE discovery, automatic Java version routing, Instance Studio modal, non-blocking startup, disk cache, parallel `tokio::join!` launch pipeline, and HTTP/2 downloads.

</details>

<details>
<summary><strong>🔄 v1.2.0 — Auto-Updater & Readable Folders</strong></summary>

- Introduced built-in GitHub Releases auto-updater (NSIS + Portable), human-readable `instances/` folder names, and the initial onboarding wizard.

</details>

---

<div align="center">

Made with warmth for cozy Minecraft nights 🔥

**[⬆ Back to top](#top)**

</div>
