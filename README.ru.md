<a id="top"></a>

<div align="center">

<img src="src/assets/campfire-hero.jpg" alt="Campfire Launcher Hero" width="100%" />

<br />
<br />

# 🔥 Campfire Launcher

**Лёгкий, быстрый и защищённый Minecraft-лаунчер на Rust + Tauri 2 — с умным автоподбором Java, нативным каталогом Modrinth и менеджером миров и бэкапов**

<p>
  <a href="README.md">🇺🇸 English</a>
  <span> · </span>
  <a href="README.ru.md"><strong>🇷🇺 Русский</strong></a>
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
  <a href="https://github.com/Arbuzyakaby/campfire-launcher/releases/latest">⬇️ Скачать v2.0.0</a>
  <span> · </span>
  <a href="#-возможности">✨ Возможности</a>
  <span> · </span>
  <a href="#-архитектура-и-скорость">⚡ Архитектура</a>
  <span> · </span>
  <a href="#-безопасность">🛡️ Безопасность</a>
  <span> · </span>
  <a href="#-сборка-из-исходников">🧑‍💻 Сборка</a>
  <span> · </span>
  <a href="#-история-изменений">📋 Changelog</a>
</h4>

</div>

---

> [!TIP]
> **Уже пользуешься старой версией?** Открой Campfire Launcher — встроенный автоапдейтер сам скачает обновление, проверит контрольную сумму **SHA-256** по `SHA256SUMS.txt` и обновит тебя до **v2.0.0** в один клик.

---

## 📥 Установка

Скачай актуальную сборку для Windows со страницы **[GitHub Releases](https://github.com/Arbuzyakaby/campfire-launcher/releases/latest)** (собирается автоматически через GitHub Actions при пуше тега `v*`):

| Сборка | Файл | Автообновление | Кому подойдёт |
| :--- | :--- | :--- | :--- |
| **📦 Установщик Windows** | `Campfire-Launcher-2.0.0-x64-setup.exe` | ✅ Тихий NSIS + SHA-256 | Повседневная игра с ярлыком в «Пуск» |
| **🎒 Портативная версия** | `Campfire-Launcher-2.0.0-portable-x64.zip` | ✅ Замена на месте + SHA-256 | Флешка или запуск без установки |
| **🔐 Контрольные суммы** | `SHA256SUMS.txt` | ✅ Проверяется автоматически | Независимая проверка SHA-256 |

> [!IMPORTANT]
> **Системные требования:** Windows 10 / 11 (x64) для готовых сборок и хотя бы одна установленная Java (Eclipse Temurin, Microsoft OpenJDK, Azul Zulu, Amazon Corretto, BellSoft, Oracle, GraalVM, JetBrains JDK, Scoop или встроенные рантаймы официального Minecraft Launcher). На Linux и macOS доступна сборка из исходников.

---

## ✨ Возможности

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🧩 Профили 2.0 и конструктор сборок</h3>
      <p>Создание сборок <strong>Vanilla</strong>, <strong>Fabric</strong> и <strong>NeoForge</strong> с живым превью, быстрыми шаблонами, поиском версий и бейджами совместимости Java. Редактор профиля: название, цвет, RAM, путь к Java, JVM-аргументы, разрешение окна, полный экран и заметки. Дублирование, избранное (★), учёт времени в игре и экспорт в <code>.zip</code>.</p>
    </td>
    <td width="50%" valign="top">
      <h3>📦 Моды и контент 2.0 (Modrinth)</h3>
      <p>Поиск и установка <strong>модов</strong>, <strong>ресурс-паков</strong>, <strong>шейдеров</strong> и <strong>дата-паков</strong> напрямую из Modrinth API v2. Рекурсивная загрузка зависимостей, пакетная проверка обновлений с кнопкой <em>«Обновить все»</em>, готовые пресеты, быстрое отключение (<code>.disabled</code>) и удаление в 2 клика.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🗺️ Миры, бэкапы и скриншоты</h3>
      <p>Отдельная вкладка <strong>Миры</strong> со списком сохранений, иконками, размером и датой изменения. Создание и восстановление <code>.zip</code>-бэкапов в один клик (с защитой от Zip Slip и zip-бомб), а также встроенная галерея последних скриншотов.</p>
    </td>
    <td width="50%" valign="top">
      <h3>☕ Умный автоподбор Java</h3>
      <p>Глубокий параллельный сканер находит JDK/JRE на Windows, Linux и macOS (<code>Contents/Home</code>) и автоматически подбирает подходящую версию под конкретный Minecraft — без крашей при переходе между <code>1.16.5</code>, <code>1.20.1</code>, <code>1.21.x</code> и <code>26.1+</code>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🪄 Интерактивный онбординг v2</h3>
      <p>Полностью локализованный (RU/EN) 5-шаговый мастер первого запуска: переключатель языка на лету, проверка никнейма и генератор уютных имён, определение ОЗУ ПК, список найденных Java с бейджами и ссылкой на Temurin, выбор первой сборки и опциональный Performance Starter Pack.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🖥️ Умная консоль и две темы</h3>
      <p>Потоковый вывод логов JVM с поиском, переключателем автоскролла, сохранением в файл и автоматическими подсказками по крашам (<code>OutOfMemoryError</code>, неверная Java, дубликаты/конфликты модов, ошибки Mixin). Темы <em>«Костёр»</em> (Dark) и <em>«Пергамент»</em> (Light), поддержка <code>reducedMotion</code> и автоопределение языка системы.</p>
    </td>
  </tr>
</table>

---

## ⚡ Архитектура и скорость

```mermaid
flowchart LR
    A["🚀 Старт лаунчера"] --> B["⚡ Мгновенный UI<br/>(без блокировки)"]
    A -.-> C["🧠 Фоновый прогрев<br/>Java + кэш Mojang"]

    D["▶️ Нажатие «Играть»"] --> E["☕ Автовыбор Java<br/>(26.1+→J25, 1.20.5+→J21,<br/>1.17+→J17, ≤1.16.5→J8)"]
    E --> F{"⚡ Параллельно<br/>tokio::join!"}
    F --> G["client.jar"]
    F --> H["Fabric / NeoForge"]
    F --> I["assetIndex.json"]
    G & H & I --> J["🔍 Многопоточная<br/>проверка целостности"]
    J --> K["🌐 HTTP/2 загрузчик<br/>(до 64 потоков + SHA-1)"]
    K --> L["🎮 Запуск JVM<br/>(кэш .natives-ok)"]
```

- **Старт без блокировок:** поиск Java и обновление манифеста Mojang выполняются в фоновых задачах Tokio, пока интерфейс открывается мгновенно.
- **Stale-While-Revalidate кэш:** список версий читается с диска (`mc_versions.json`) и незаметно обновляется в фоне.
- **HTTP/2 + гибкий пул потоков:** настраиваемая многопоточность (4–64 соединений) и цепочка зеркал Maven для NeoForge (`CreeperHost` → `BMCLAPI` → `Maven Central` → `maven.neoforged.net`).
- **Кэш нативных библиотек:** повторная распаковка `natives` пропускается по маркеру `.natives-ok`, с корректной очисткой устаревших файлов.

---

## ☕ Таблица выбора Java

При включённом **«Умном автовыборе Java»** лаунчер подбирает лучший доступный 64-битный рантайм по версии Minecraft (и метаданным манифеста Mojang):

| Версия Minecraft | Рекомендуемая Java |
| :--- | :--- |
| `26.1+` (CalVer) | **Java 25** |
| `1.20.5 – 1.21.x` | **Java 21** |
| `1.17 – 1.20.4` | **Java 17** |
| `1.16.5` и старше | **Java 8** |

---

## 🛡️ Безопасность

Защита выстроена на всех границах: сеть, файловая система, архивы, WebView, запуск JVM и автообновления (`src-tauri/src/security.rs`):

| Уровень | Механизм защиты |
| :--- | :--- |
| **Сетевые allowlist'ы** | Только HTTPS, строгий белый список (**17** доверенных хостов загрузки + **4** хоста релизов GitHub), запрет логинов/паролей в URL и проверка редиректов. |
| **Криптографическая проверка** | **SHA-1** для файлов Mojang, **SHA-512** для модов Modrinth + аудит по требованию в **Центре безопасности**, потоковая проверка **SHA-256** для обновлений через `SHA256SUMS.txt`. |
| **Безопасный автоапдейтер** | Привязка URL к официальному репозиторию GitHub и запуск на Windows через PowerShell `-EncodedCommand` (UTF-16LE Base64, без инъекций через `cmd.exe`). |
| **Защита WebView** | Строгий **Content Security Policy (CSP)** в `tauri.conf.json` (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`) и безопасный рендеринг Markdown в описании релизов. |
| **Защита процессов и JVM** | Санитайзер пользовательских JVM-аргументов, проверка имени бинарника (`java`/`javaw`), защита идентификаторов версий от path traversal и проверка системных директорий. |
| **Защита архивов** | Проверка `enclosed_name()` против **Zip Slip** и лимиты **2 000 файлов** / **256 МиБ** против zip-бомб для `natives`, бэкапов и архивов обновлений. |
| **Атомарный конфиг** | Атомарная запись настроек с резервной копией при повреждении JSON, стандартный Minecraft Offline UUID (`MD5("OfflinePlayer:" + name)`) и устранение конфликтов GC-флагов. |

---

## ⌨️ Горячие клавиши и управление

| Действие | Управление |
| :--- | :--- |
| Переключение вкладок (Профили / Моды / Миры / Консоль / Настройки) | <kbd>Ctrl</kbd> / <kbd>Cmd</kbd> + <kbd>1</kbd>–<kbd>5</kbd> |
| Открыть создание новой сборки | <kbd>Ctrl</kbd> / <kbd>Cmd</kbd> + <kbd>N</kbd> |
| Закрыть модальное окно | <kbd>Esc</kbd> |
| Сохранить офлайн-никнейм в сайдбаре | <kbd>Enter</kbd> |
| Точная настройка RAM на регуляторе | Колесо мыши или перетаскивание вверх/вниз |
| Безопасное удаление (сборка / мод) | Двойной клик по кнопке удаления |

---

## 🧑‍💻 Сборка из исходников

<details>
<summary><strong>📐 Структура проекта</strong></summary>

```text
campfire-launcher/
├── .github/workflows/
│   └── release.yml                # Автосборка Windows (NSIS + Portable + SHA256SUMS)
├── src/                           # Фронтенд (React 19 + TypeScript 5 + Vite 6)
│   ├── api.ts                     # Типизированный IPC-мост к Tauri-командам
│   ├── App.tsx                    # Основной интерфейс, навигация и шорткаты
│   ├── i18n.ts                    # Автоопределение языка + полные словари EN/RU
│   ├── styles.css                 # Темы «Костёр» (Dark) и «Пергамент» (Light)
│   ├── types.ts                   # Общие TypeScript-типы
│   └── components/
│       ├── ProfilesView.tsx       # Хаб сборок (Профили 2.0) и популярный контент
│       ├── CreateProfileModal.tsx # Конструктор сборок с превью и бейджами Java
│       ├── EditProfileModal.tsx   # Настройки сборки (RAM, Java, JVM, окно, заметки)
│       ├── ModsView.tsx           # Каталог Modrinth (Моды / Паки / Шейдеры / Дата-паки)
│       ├── WorldsView.tsx         # Сохранения, .zip-бэкапы и галерея скриншотов
│       ├── ConsoleView.tsx        # Умная консоль с поиском, экспортом и подсказками
│       ├── SettingsView.tsx       # Центр безопасности, язык, RAM, Java и обновления
│       ├── OnboardingWizard.tsx   # 5-шаговый мастер первого запуска (RU/EN)
│       ├── LaunchPanel.tsx        # Линейный прогресс-бар запуска и этапы
│       ├── UpdateBanner.tsx       # Баннер проверенных обновлений
│       └── Controls.tsx           # Общие UI-компоненты (регулятор RAM и др.)
└── src-tauri/                     # Бэкенд (Rust + Tauri 2 + Tokio)
    ├── tauri.conf.json            # Конфигурация окна, бандла и строгого CSP
    └── src/
        ├── lib.rs                 # AppState, кэши, фоновый прогрев и IPC-команды
        ├── security.rs            # SHA-1/256/512, allowlist'ы URL, санитайзер, Zip-защита
        ├── java.rs                # Кроссплатформенный сканер JDK/JRE и подбор версий
        ├── minecraft.rs           # Параллельный HTTP/2 загрузчик, Fabric/NeoForge и JVM
        ├── modrinth.rs            # Modrinth API v2, зависимости, обновления и аудит
        ├── extras.rs              # Миры, бэкапы, скриншоты, контент и экспорт сборок
        ├── updater.rs             # Автоапдейтер GitHub Releases (SHA-256 + EncodedCommand)
        ├── config.rs              # Атомарное сохранение и понятные имена папок
        └── models.rs              # Serde-структуры данных
```

</details>

<details>
<summary><strong>🛠️ Предусловия и команды</strong></summary>

### Предусловия
- [Node.js](https://nodejs.org/) **20+** (в CI используется Node.js 22)
- [Rust](https://rustup.rs/) (**stable**)
- Системные зависимости [Tauri v2](https://v2.tauri.app/start/prerequisites/) (WebView2 + MSVC Build Tools на Windows; WebKitGTK на Linux; Xcode CLT на macOS)

### Команды

```bash
# 1. Клонировать репозиторий
git clone https://github.com/Arbuzyakaby/campfire-launcher.git
cd campfire-launcher

# 2. Установить зависимости фронтенда
npm ci

# 3. Запустить в режиме разработки (Hot Reload)
npm run tauri dev

# 4. Собрать релизную версию и установщики
npm run tauri build

# Только Windows NSIS (как в CI)
npx tauri build --bundles nsis
```

</details>

<details>
<summary><strong>❓ Частые вопросы (FAQ)</strong></summary>

- **Где хранятся сборки, миры, бэкапы и экспорты?**  
  По умолчанию в `%APPDATA%\CampfireLauncher\instances\<Название сборки>` на Windows (путь можно изменить в **Настройках**). Логи и экспортированные `.zip`-сборки сохраняются в папках `logs/` и `exports/`.
- **Как работает автоопределение языка?**  
  Режим `System (Auto)` читает локаль системы (`navigator.language`). Для русских/СНГ локалей включается русский, для остальных — английский. Язык можно сменить в **Настройках** или в мастере первого запуска.
- **Почему NeoForge стабильно скачивается даже при проблемах с сетью?**  
  Используется цепочка HTTPS-зеркал Maven: `CreeperHost` → `BMCLAPI` → `Maven Central` → `maven.neoforged.net`.
- **Как собираются релизы на GitHub?**  
  При пуше тега `v*` (или ручном запуске `workflow_dispatch`) запускается `.github/workflows/release.yml` на `windows-latest`, который публикует NSIS-установщик, портативный `.zip` и `SHA256SUMS.txt`.

</details>

---

## 📋 История изменений

<details open>
<summary><strong>🔥 v2.0.0 — Глобальное обновление: Профили 2.0, Моды 2.0, Миры и Онбординг v2</strong></summary>

- **Профили 2.0:** редактор сборки (название, цвет, RAM, Java, JVM-аргументы, разрешение, полный экран, заметки), дублирование, избранное (★), учёт времени игры и экспорт в `.zip`.
- **Моды и контент 2.0:** переключатель Modrinth (*Моды / Ресурс-паки / Шейдеры / Дата-паки*), пакетная проверка обновлений и *«Обновить все»*, готовые пресеты, удаление в 2 клика.
- **Миры, бэкапы и скриншоты:** вкладка **Миры** со списком сохранений, бэкапом/восстановлением в `.zip` и галереей скриншотов.
- **Онбординг v2:** локализованный 5-шаговый мастер (RU/EN) с проверкой никнейма, определением RAM, списком Java и ссылкой на Temurin, выбором первой сборки и Performance Starter Pack.
- **Умная консоль и UX:** поиск, автоскролл, экспорт логов, подсказки по крашам (`OutOfMemoryError`, неверная Java, дубликаты, Mixin), безопасный Markdown в релизах, шорткаты `Ctrl/Cmd+1..5` / `Ctrl/Cmd+N` и поддержка `reducedMotion`.
- **Исправления и безопасность:** стандартный Offline UUID, атомарный конфиг с резервными копиями, потоковая проверка SHA-256 при обновлении, очистка старых JAR при обновлении модов, проверка allowlist'а редиректов, кроссплатформенный поиск Java (Windows / Linux / macOS), защита от конфликтов GC-флагов и фикс гонок при установке модов.

</details>

<details>
<summary><strong>🧩 v1.5.0 — Исправления NeoForge и полная локализация RU/EN</strong></summary>

- Исправлены установка и запуск NeoForge, баги безопасности и апдейтера из v1.4, завершён перевод интерфейса на английский и русский.

</details>

<details>
<summary><strong>🛡️ v1.4.0 — Обновление безопасности и английский язык</strong></summary>

- Добавлены проверки SHA-1/SHA-256/SHA-512, строгий CSP, allowlist'ы HTTPS-хостов, санитайзер JVM-флагов, защита от Zip Slip / Zip Bomb, аудит модов в Центре безопасности и английская локализация.

</details>

<details>
<summary><strong>📏 v1.3.1 — Чистый линейный прогресс-бар</strong></summary>

- Круговой индикатор заменён на аккуратный линейный прогресс-бар с процентами и счётчиком файлов.

</details>

<details>
<summary><strong>⚡ v1.3.0 — Умная Java, конструктор сборок и ускорение</strong></summary>

- Глубокий поиск JDK/JRE, автовыбор Java, новый конструктор сборок, неблокирующий старт, дисковый кэш, параллельный `tokio::join!` пайплайн и HTTP/2 загрузка.

</details>

<details>
<summary><strong>🔄 v1.2.0 — Автоапдейтер и понятные папки</strong></summary>

- Встроенный автоапдейтер GitHub Releases (NSIS + Portable), читаемые имена папок в `instances/` и первая версия мастера настройки.

</details>

---

<div align="center">

Сделано с теплом для уютных вечеров в Minecraft 🔥

**[⬆ Наверх](#top)**

</div>
