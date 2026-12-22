<a id="top"></a>

<div align="center">

<img src="src/assets/campfire-hero.jpg" alt="Campfire Launcher Hero" width="100%" />

<br />
<br />

# 🔥 Campfire Launcher

**Blazing-fast, security-hardened, cozy Minecraft launcher built with Rust + Tauri 2, featuring smart Java auto-selection and native Modrinth integration**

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
  <img src="https://img.shields.io/badge/Security_Shield-100%2F100-16a34a?style=for-the-badge&logo=shield&logoColor=white" alt="Security Shield 100/100" />
  <img src="https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0078D4?style=for-the-badge&logo=windows11&logoColor=white" alt="Windows 10/11" />
</p>

<p>
  <img src="https://img.shields.io/badge/Tauri_2-24C8DB?style=flat-square&logo=tauri&logoColor=black" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/Rust-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust" />
  <img src="https://img.shields.io/badge/React_19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript_5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/HTTP%2F2-646CFF?style=flat-square&logo=cloudflare&logoColor=white" alt="HTTP/2" />
  <img src="https://img.shields.io/badge/Modrinth_API_v2-1BD96A?style=flat-square&logo=modrinth&logoColor=black" alt="Modrinth" />
</p>

<h4>
  <a href="https://github.com/Arbuzyakaby/campfire-launcher/releases/latest">⬇️ Download v1.4.0</a>
  <span> · </span>
  <a href="#-security-architecture-v140">🛡️ Security Shield</a>
  <span> · </span>
  <a href="#-features">✨ Features</a>
  <span> · </span>
  <a href="#-speed--launch-pipeline">⚡ Architecture</a>
  <span> · </span>
  <a href="#-build-from-source">🧑‍💻 Build</a>
  <span> · </span>
  <a href="#-changelog">📋 Changelog</a>
</h4>

</div>

---

> [!TIP]
> **Already running Campfire Launcher v1.2.0 or v1.3.0?** No manual download needed — open the launcher and the built-in auto-updater will verify the **SHA-256** checksum and upgrade you to **v1.4.0** in one click.

---

## 📥 Download

Grab your preferred edition from **[GitHub Releases](https://github.com/Arbuzyakaby/campfire-launcher/releases/latest)**:

<table>
  <thead>
    <tr>
      <th align="left">Edition</th>
      <th align="left">Asset</th>
      <th align="left">Auto-Updater</th>
      <th align="left">Best For</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>📦 Windows Installer</strong></td>
      <td><code>Campfire-Launcher-1.4.0-x64-setup.exe</code></td>
      <td>✅ Silent NSIS + SHA-256</td>
      <td>Daily driver with Start Menu shortcut</td>
    </tr>
    <tr>
      <td><strong>🎒 Portable Archive</strong></td>
      <td><code>Campfire-Launcher-1.4.0-portable-x64.zip</code></td>
      <td>✅ In-place swap + SHA-256</td>
      <td>USB drives or zero-install setups</td>
    </tr>
    <tr>
      <td><strong>🔐 Checksums</strong></td>
      <td><code>SHA256SUMS.txt</code></td>
      <td>✅ Verified automatically</td>
      <td>Independent cryptographic verification</td>
    </tr>
  </tbody>
</table>

> [!IMPORTANT]
> **Requirements:** Windows 10 / 11 (x64) and at least one installed Java runtime (Eclipse Temurin, Microsoft OpenJDK, Azul Zulu, Amazon Corretto, Oracle, JetBrains JDK, Scoop, or official Minecraft Launcher runtimes).

---

## 🛡️ Security Architecture (v1.4.0)

**Campfire Launcher v1.4.0 — Security Update** introduces defense-in-depth across every single boundary: network, filesystem, archives, WebView, JVM execution, and self-updates.

```mermaid
flowchart TB
    subgraph NET["🌐 Network Boundary"]
      N1["HTTPS-Only Enforcement"]
      N2["17 Trusted CDN Hosts Allowlist"]
      N3["Official GitHub Repo Update Pinning"]
    end

    subgraph CRYPTO["🔐 Cryptographic Integrity"]
      C1["SHA-1 Verification<br/>(Mojang Client, Libs, Natives, Assets)"]
      C2["SHA-512 Verification<br/>(Modrinth Mods + On-Demand Audit)"]
      C3["SHA-256 Verification<br/>(Auto-Updater via SHA256SUMS.txt)"]
    end

    subgraph EXEC["🧱 Execution & Sandbox"]
      E1["Strict Content Security Policy (CSP)"]
      E2["JVM Flag Sanitizer<br/>(Blocks -javaagent / -XX:OnError)"]
      E3["Java Binary Path Guard<br/>(java/javaw executable only)"]
      E4["Zip Slip & 256 MiB Zip Bomb Limits"]
      E5["Encoded PowerShell Updater<br/>(Zero cmd.exe shell injection)"]
    end

    NET --> CRYPTO --> EXEC
```

| Layer | Protection Mechanism |
| :--- | :--- |
| **Artifact Integrity** | Every Mojang client JAR, library, native classifier, asset index, and asset object is verified against its official **SHA-1** digest before disk commit. |
| **Mod Integrity & Audit** | Every Modrinth `.jar` is verified against its **SHA-512** hash on download and can be re-audited on demand from **Settings → Security Center**. |
| **Signed Self-Updates** | Auto-updater enforces HTTPS + official repo URL pinning, verifies `SHA256SUMS.txt`, and executes via UTF-16LE Base64 `-EncodedCommand` (immune to batch metacharacter injection). |
| **WebView Hardening** | Strict **Content Security Policy (CSP)** restricting scripts, frames, objects, and external origins (`default-src 'self'`). |
| **JVM & Process Safety** | Sanitizes custom JVM args (blocking `-javaagent`, `-agentlib`, `-agentpath`, `-XX:OnError`, `-XX:OnOutOfMemoryError`, `@argfiles`), validates Java executable names, and blocks protected OS directories. |
| **Archive Safety** | Strict `enclosed_name()` Zip Slip rejection + 2,000-entry / 256 MiB anti-zip-bomb caps on native jars and update archives. |

---

## ✨ Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🌍 Automatic System Language</h3>
      <p>Full <strong>English</strong> and <strong>Russian</strong> localization. Automatically detects your OS language on first launch (<code>System (Auto)</code>) with instant switching in Settings.</p>
    </td>
    <td width="50%" valign="top">
      <h3>☕ Smart Java Auto-Selection</h3>
      <p>Deep parallel scanner finds every JDK/JRE on your PC and <strong>automatically picks the right Java</strong> (8 / 17 / 21 / 25) when switching between Minecraft versions.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🎨 Instance Studio</h3>
      <p>Live preview card, one-click templates, instant version search, popular release chips, real-time Java compatibility badges, and per-instance <strong>RAM & Java</strong> overrides.</p>
    </td>
    <td width="50%" valign="top">
      <h3>⚡ Rust + HTTP/2 Speed</h3>
      <p>Zero-blocking startup, stale-while-revalidate disk cache, parallel <code>tokio::join!</code> launch pipeline, multi-core asset verification, and up to <strong>64 concurrent HTTP/2 downloads</strong>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📦 Native Modrinth Catalog</h3>
      <p>Search, sort, and install Fabric / NeoForge mods in one click with <strong>recursive dependency resolution</strong>, SHA-512 verification, toggle (<code>.jar.disabled</code>), and clean removal.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🔥 Cozy Dual-Theme UI</h3>
      <p><em>Campfire Dark</em> & <em>Parchment Light</em> themes, readable instance folders in <code>instances/</code>, clean linear launch progress bar, live filtered console, and animated onboarding wizard.</p>
    </td>
  </tr>
</table>

---

## ⚡ Speed & Launch Pipeline

```mermaid
flowchart LR
    A["🚀 App Launch"] --> B["⚡ Instant UI<br/>(Non-Blocking)"]
    A -.-> C["🧠 Background Warmup<br/>Java + Mojang Cache"]

    D["▶️ Click Play"] --> E["☕ Smart Java Router<br/>(MC 26.1→J25, 1.20.5+→J21,<br/>1.18+→J17, ≤1.16.5→J8)"]
    E --> F{"⚡ Parallel<br/>tokio::join!"}
    F --> G["client.jar"]
    F --> H["Fabric / NeoForge"]
    F --> I["assetIndex.json"]
    G & H & I --> J["🔍 Multi-Core Asset<br/>& Library Check"]
    J --> K["🌐 HTTP/2 Downloader<br/>(up to 64 threads + SHA-1)"]
    K --> L["🎮 Launch JVM<br/>(Cached .natives-ok)"]
```

---

## ⌨️ Keyboard Shortcuts & Controls

| Action | Shortcut |
| :--- | :--- |
| Close Instance Studio modal | <kbd>Esc</kbd> |
| Save offline nickname in sidebar | <kbd>Enter</kbd> |
| Fine-tune RAM on rotary dial | Mouse wheel or vertical drag |
| Safe instance deletion | Double-click trash button (3s confirmation window) |

---

## 🧑‍💻 Build from Source

<details>
<summary><strong>📐 Project Structure</strong></summary>

```text
campfire-launcher/
├── src/                          # Frontend (React 19 + TypeScript + Vite 6)
│   ├── i18n.ts                   # Auto system-locale detection + EN/RU dictionaries
│   ├── api.ts                    # Typed Tauri IPC bridge
│   ├── types.ts                  # Shared TypeScript models
│   ├── styles.css                # Campfire Dark & Parchment Light themes
│   └── components/
│       ├── ProfilesView.tsx      # Instance hub & trending Modrinth mods
│       ├── CreateProfileModal.tsx# Instance Studio with live preview & Java badges
│       ├── ModsView.tsx          # Modrinth catalog & .jar manager
│       ├── SettingsView.tsx      # Security Center, Language, RAM, Java, Updates
│       ├── LaunchPanel.tsx       # Clean linear launch progress bar & pipeline steps
│       ├── OnboardingWizard.tsx  # Animated first-run setup wizard
│       ├── ConsoleView.tsx       # Batched live JVM log stream
│       └── UpdateBanner.tsx      # Verified auto-updater banner
└── src-tauri/                    # Backend (Rust + Tauri 2 + Tokio)
    └── src/
        ├── security.rs           # SHA-1/256/512, HTTPS allowlist, JVM sanitizer, Zip guards
        ├── lib.rs                # AppState, caches, background warmup, IPC handlers
        ├── java.rs               # Deep JDK/JRE scanner & MC version compatibility router
        ├── minecraft.rs          # Parallel HTTP/2 downloader, Fabric/NeoForge & JVM launcher
        ├── modrinth.rs           # Modrinth API v2, SHA-512 verification & mod auditor
        ├── updater.rs            # GitHub Releases updater with SHA-256 & EncodedCommand
        ├── config.rs             # Atomic config persistence & readable folder migration
        └── models.rs             # Serde data models
```

</details>

<details>
<summary><strong>🛠️ Prerequisites & Commands</strong></summary>

### Prerequisites
- [Node.js](https://nodejs.org/) **20+**
- [Rust](https://rustup.rs/) (**stable**)
- [Tauri v2 Windows prerequisites](https://v2.tauri.app/start/prerequisites/) (WebView2 + MSVC Build Tools)

### Commands

```bash
# Clone repository
git clone https://github.com/Arbuzyakaby/campfire-launcher.git
cd campfire-launcher

# Install frontend dependencies
npm install

# Run in development mode with Hot Reload
npm run tauri dev

# Build optimized release binary & installers (NSIS + MSI)
npm run tauri build
```

</details>

<details>
<summary><strong>❓ Frequently Asked Questions</strong></summary>

- **Where are instances and worlds stored?**  
  By default in `%APPDATA%\CampfireLauncher\instances\<Instance Name>`. Click **Instance Folder** in the top bar or customize the path in Settings.
- **How does language detection work?**  
  By default, **Language** is set to `System (Auto)` which reads your OS locale (`navigator.language`). Russian/CIS locales load Russian; all other locales load English. You can override it anytime in **Settings → Interface Language**.
- **Why does NeoForge download reliably even on restricted networks?**  
  Campfire uses an automatic HTTPS mirror chain: `CreeperHost Maven` → `BMCLAPI` → `Maven Central` → `maven.neoforged.net`.

</details>

---

## 🗺️ Roadmap

- [x] Vanilla, Fabric, and NeoForge support with Maven fallback mirrors
- [x] Native Modrinth catalog with automatic dependency resolution
- [x] Built-in GitHub Releases auto-updater (NSIS + Portable)
- [x] Smart Java detection & automatic version switching (**v1.3.0**)
- [x] Instance Studio & parallel HTTP/2 launch pipeline (**v1.3.0**)
- [x] Security Shield (SHA-1/512/256, CSP, JVM sanitizer, Mod Audit) + English i18n (**v1.4.0**)
- [ ] One-click automatic Java download via Adoptium API
- [ ] `.mrpack` (Modrinth Modpack) import & export
- [ ] Resource Packs & Shaders browser

---

## 📋 Changelog

<details open>
<summary><strong>🔥 v2.0.0 — Global Update: Bugfixes, Onboarding v2, Worlds & Mods 2.0</strong></summary>

- **Bugfixes & Security Hardening:** standard Minecraft Offline UUID (`MD5("OfflinePlayer:" + name)`), safe atomic config replacement with corrupt-file backups, streaming SHA-256 verification in the updater, stale JAR cleanup on mod updates, redirect URL allowlist enforcement, cross-platform Java detection (Windows / Linux / macOS `Contents/Home`), `natives` cleanup, GC flag conflict avoidance, fixed console auto-scroll past 1,500 lines, and fixed cross-profile mod install race conditions.
- **Interactive Onboarding v2:** fully localized (EN/RU) 5-step setup wizard with live language switcher, nickname validation + random cozy names, system RAM detection, full Java list with compatibility badges & Temurin download link, first-instance picker (Fabric / NeoForge / Vanilla), and optional Performance Starter Pack.
- **New Features:**
  - **Profiles 2.0:** instance editor (name, color, RAM, Java, JVM args, resolution, notes), duplicate, favorites (★), playtime tracking, and `.zip` backup export.
  - **Mods & Content 2.0:** Modrinth browser switcher (*Mods / Resource Packs / Shaders / Data Packs*), batch mod update checker + *Update All*, curated presets (*Performance / Cozy Visuals / QoL*), and 2-click delete confirmation.
  - **Worlds, Backups & Screenshots:** new **Worlds** tab with saves list, 1-click `.zip` backup/restore, and screenshot gallery.
  - **Smart Console:** search, auto-scroll toggle, save logs to file, and automatic crash hint detection (`OutOfMemoryError`, wrong Java, missing dependency, duplicates, Mixin).
  - **UX Polish:** safe Markdown release notes rendering, keyboard shortcuts (`Ctrl/Cmd+1..5`, `Ctrl/Cmd+N`), and `reducedMotion` support.

</details>

<details>
<summary><strong>🛡️ v1.4.0 — Security Update & English Localization</strong></summary>

- **Security Shield (100/100):** SHA-1 verification for all Mojang downloads, SHA-512 verification & on-demand integrity audit for Modrinth mods, SHA-256 verification (`SHA256SUMS.txt`) + injection-proof PowerShell `-EncodedCommand` for auto-updates, strict WebView CSP, HTTPS + 17-host allowlist, JVM flag sanitizer, Java binary path validation, and Zip Slip / Zip Bomb protection.
- **English Localization & Auto-Detect:** Full English and Russian UI with automatic OS language detection (`System (Auto)`) and instant switcher in Settings.
- **Security Center UI:** Dedicated Security Shield card in Settings with live protection status, strict hash verification toggle, and one-click modpack SHA-512 auditor.

</details>

<details>
<summary><strong>📏 v1.3.1 — Clean Linear Launch Progress</strong></summary>

- Removed the redundant circular progress ring from the launch bar, leaving a crisp linear progress bar with percentage and file counter.

</details>

<details>
<summary><strong>🔥 v1.3.0 — Smart Java, Instance Studio & Radical Speedup</strong></summary>

- Deep Java discovery (Adoptium, Microsoft, Zulu, Corretto, Oracle, GraalVM, Scoop, JetBrains, Minecraft Runtime) + automatic Java version switching per Minecraft version.
- Redesigned Instance Studio modal with live preview, quick templates, searchable version picker, and per-instance RAM/Java overrides.
- Non-blocking startup, disk version cache, parallel `tokio::join!` launch pipeline, multi-core asset verification, cached `natives`, and HTTP/2 up to 64 threads.

</details>

<details>
<summary><strong>🔄 v1.2.0 — Auto-Updater, Readable Folders & Onboarding</strong></summary>

- Built-in GitHub Releases auto-updater (NSIS + Portable), human-readable `instances/` folder names, animated setup wizard, and dark theme contrast fixes.

</details>

---

<div align="center">

Made with warmth for cozy Minecraft nights 🔥

**[⬆ Back to top](#top)**

</div>
