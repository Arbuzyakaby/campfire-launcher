<a id="top"></a>

<div align="center">

<img src="src/assets/campfire-hero.jpg" alt="Campfire Launcher Hero" width="100%" />

<br />
<br />

# 🔥 Campfire Launcher

**Сверхбыстрый, лёгкий и уютный Minecraft-лаунчер на Rust + Tauri 2 с умным автоподбором Java и нативной интеграцией Modrinth**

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
  <img src="https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0078D4?style=for-the-badge&logo=windows11&logoColor=white" alt="Windows 10/11" />
</p>

<p>
  <img src="https://img.shields.io/badge/Tauri_2-24C8DB?style=flat-square&logo=tauri&logoColor=black" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/Rust-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust" />
  <img src="https://img.shields.io/badge/React_19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript_5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Vite_6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Modrinth_API_v2-1BD96A?style=flat-square&logo=modrinth&logoColor=black" alt="Modrinth" />
</p>

<h4>
  <a href="https://github.com/Arbuzyakaby/campfire-launcher/releases/latest">⬇️ Скачать v1.3.0</a>
  <span> · </span>
  <a href="#-возможности">✨ Возможности</a>
  <span> · </span>
  <a href="#-архитектура-и-скорость">⚡ Архитектура</a>
  <span> · </span>
  <a href="#-умный-подбор-java">☕ Java</a>
  <span> · </span>
  <a href="#-разработка-и-сборка">🧑‍💻 Сборка</a>
  <span> · </span>
  <a href="#-история-изменений">📋 Changelog</a>
</h4>

</div>

---

> [!TIP]
> **Уже пользуешься Campfire Launcher v1.2.0?** Ничего качать вручную не нужно — открой лаунчер, и встроенный автоапдейтер сам предложит обновиться до **v1.3.0** в один клик с автоматическим перезапуском.

---

## 📥 Установка

Скачай нужный вариант со страницы **[GitHub Releases](https://github.com/Arbuzyakaby/campfire-launcher/releases/latest)**:

<table>
  <thead>
    <tr>
      <th align="left">Сборка</th>
      <th align="left">Файл</th>
      <th align="left">Автообновление</th>
      <th align="left">Кому подойдёт</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>📦 Установщик Windows</strong></td>
      <td><code>Campfire-Launcher-1.3.0-x64-setup.exe</code></td>
      <td>✅ Тихое обновление NSIS</td>
      <td>Повседневная игра на своём ПК, ярлык в «Пуск»</td>
    </tr>
    <tr>
      <td><strong>🎒 Портативная версия</strong></td>
      <td><code>Campfire-Launcher-1.3.0-portable-x64.zip</code></td>
      <td>✅ Автозамена <code>.exe</code> на месте</td>
      <td>Флешка или запуск без установки в систему</td>
    </tr>
  </tbody>
</table>

> [!IMPORTANT]
> **Системные требования:** Windows 10 / 11 (x64) и хотя бы одна установленная Java (поддерживаются Eclipse Temurin, Microsoft OpenJDK, Azul Zulu, Amazon Corretto, Oracle, JetBrains JDK, Scoop и встроенные рантаймы официального Minecraft Launcher).

---

## ✨ Возможности

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>☕ Умный менеджер Java</h3>
      <p>Автоматически находит все JDK/JRE на ПК и <strong>сам переключает версию Java</strong> при запуске разных версий Minecraft — больше никаких крашей при переходе между <code>1.16.5</code>, <code>1.20.1</code> и <code>1.21.4</code>.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🎨 Конструктор сборок</h3>
      <p>Живое превью карточки, быстрые шаблоны в 1 клик, мгновенный поиск версий, чипы популярных релизов, проверка совместимости Java и индивидуальные <strong>RAM / Java</strong> для каждой сборки.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⚡ Скорость Rust + HTTP/2</h3>
      <p>Мгновенный холодный старт с дисковым кэшем, параллельный пайплайн загрузки (<code>tokio::join!</code>), многопоточная проверка ассетов на всех ядрах CPU и скачивание до <strong>64 потоков</strong>.</p>
    </td>
    <td width="50%" valign="top">
      <h3>📦 Нативный каталог Modrinth</h3>
      <p>Поиск, сортировка, установка модов в один клик с <strong>автозагрузкой обязательных зависимостей</strong>, мгновенное отключение (<code>.jar.disabled</code>) и удаление без выхода из лаунчера.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🧩 Vanilla, Fabric и NeoForge</h3>
      <p>Полная поддержка современных загрузчиков, включая автоматическое выполнение процессоров NeoForge и резервные зеркала Maven (CreeperHost, BMCLAPI, Maven Central).</p>
    </td>
    <td width="50%" valign="top">
      <h3>🔄 Автоапдейтер и уютный UI</h3>
      <p>Обновления с GitHub Releases в 1 клик, тёмная тема <em>«Костёр»</em> и светлая <em>«Пергамент»</em>, понятные названия папок в <code>instances/</code>, живая консоль с фильтрами и мастер первого запуска.</p>
    </td>
  </tr>
</table>

---

## ⚡ Архитектура и скорость

В **v1.3.0** ядро лаунчера переработано ради минимальной задержки на каждом этапе — от открытия окна до появления главного меню Minecraft:

```mermaid
flowchart LR
    A["🚀 Старт лаунчера"] --> B["⚡ Мгновенный UI<br/>(без блокировки)"]
    A -.-> C["🧠 Фоновый прогрев<br/>Java + кэш Mojang"]

    D["▶️ Нажатие «Играть»"] --> E["☕ Автовыбор Java<br/>по javaVersion JSON"]
    E --> F{"⚡ Параллельно<br/>tokio::join!"}
    F --> G["client.jar"]
    F --> H["Fabric / NeoForge"]
    F --> I["assetIndex.json"]
    G & H & I --> J["🔍 Многопоточная проверка<br/>всех ассетов и библиотек"]
    J --> K["🌐 HTTP/2 загрузчик<br/>до 64 потоков"]
    K --> L["🎮 Запуск JVM<br/>(кэш natives .natives-ok)"]
```

| Оптимизация | Как работает в v1.3.0 |
| :--- | :--- |
| **Нулевая блокировка старта** | Поиск Java и загрузка манифеста Mojang вынесены в фоновые задачи Tokio при старте окна |
| **Stale-While-Revalidate кэш** | Список версий Minecraft читается с диска за `< 5 мс` и незаметно обновляется в фоне |
| **HTTP/2 + пул соединений** | Включён `http2_adaptive_window`, до 64 idle-соединений на хост и `tcp_nodelay` |
| **Параллельная верификация** | 3 500+ ассетов и библиотек проверяются параллельно через `std::thread::scope` |
| **Кэш нативных DLL** | Повторная распаковка `natives` пропускается по контрольной сигнатуре `.natives-ok` |
| **Мгновенный UI** | Кэширование списков модов, рекомендаций Java и поиска Modrinth; батчинг логов 60 мс |

---

## ☕ Умный подбор Java

При включённой опции **«Умный автовыбор Java»** (активна по умолчанию) лаунчер анализирует `javaVersion.majorVersion` из официального манифеста Mojang и выбирает лучшую 64-битную установку на ПК:

```mermaid
flowchart TD
    MC["Версия Minecraft"] --> V26["26.1+ (CalVer)"] --> J25["Java 25"]
    MC --> V21["1.20.5 – 1.21.x"] --> J21["Java 21"]
    MC --> V18["1.17 – 1.20.4"] --> J17["Java 17"]
    MC --> V16["1.16.5 и старше"] --> J8["Java 8"]
```

> [!NOTE]
> **Где лаунчер ищет Java на Windows:** `JAVA_HOME`, все директории `PATH`, `Program Files` (`Eclipse Adoptium`, `Microsoft`, `Zulu`, `Amazon Corretto`, `BellSoft`, `Oracle`, `GraalVM`, `Semeru`, `SapMachine`), `%LOCALAPPDATA%\Programs`, `%USERPROFILE%\.jdks` (JetBrains), `%USERPROFILE%\.gradle\jdks`, `Scoop` и встроенные рантаймы официального **Minecraft Launcher**.

---

## ⌨️ Горячие клавиши и управление

| Действие | Управление |
| :--- | :--- |
| Закрыть конструктор сборки | <kbd>Esc</kbd> |
| Сохранить офлайн-никнейм в сайдбаре | <kbd>Enter</kbd> |
| Точная настройка RAM на крутилке | Колесо мыши или перетаскивание вверх/вниз |
| Безопасное удаление сборки | Двойной клик по кнопке корзины (подтверждение 3 сек.) |

---

## 🧑‍💻 Разработка и сборка

<details>
<summary><strong>📐 Структура проекта</strong></summary>

```text
campfire-launcher/
├── src/                          # Фронтенд (React 19 + TypeScript + Vite 6)
│   ├── api.ts                    # Типизированный IPC-мост к Tauri-командам
│   ├── types.ts                  # Общие модели данных
│   ├── styles.css                # Темы «Костёр» (Dark) и «Пергамент» (Light)
│   └── components/
│       ├── ProfilesView.tsx      # Главный экран сборок и популярных модов
│       ├── CreateProfileModal.tsx# Конструктор сборок с живым превью и Java-проверкой
│       ├── ModsView.tsx          # Каталог Modrinth и менеджер .jar
│       ├── SettingsView.tsx      # RAM-крутилка, Java Runtime, потоки, обновления
│       ├── OnboardingWizard.tsx  # Анимированный мастер первого запуска
│       ├── ConsoleView.tsx       # Потоковая консоль с фильтрами
│       └── UpdateBanner.tsx      # Баннер автообновлений
└── src-tauri/                    # Бэкенд (Rust + Tauri 2 + Tokio)
    └── src/
        ├── lib.rs                # AppState, кэши, фоновый прогрев и IPC-команды
        ├── java.rs               # Глубокий поиск Java и матрица совместимости версий
        ├── minecraft.rs          # Параллельный загрузчик, Fabric/NeoForge и запуск JVM
        ├── modrinth.rs           # Modrinth API v2 + рекурсивная установка зависимостей
        ├── updater.rs            # Автоапдейтер через GitHub Releases (NSIS + Portable)
        ├── config.rs             # Атомарное сохранение, миграция папок, дисковый кэш
        └── models.rs             # Serde-структуры
```

</details>

<details>
<summary><strong>🛠️ Инструкция по сборке из исходников</strong></summary>

### Предусловия
- [Node.js](https://nodejs.org/) **20+**
- [Rust](https://rustup.rs/) (**stable**)
- Системные зависимости [Tauri v2](https://v2.tauri.app/start/prerequisites/) (WebView2 + Build Tools на Windows)

### Команды

```bash
# 1. Клонировать репозиторий
git clone https://github.com/Arbuzyakaby/campfire-launcher.git
cd campfire-launcher

# 2. Установить зависимости фронтенда
npm install

# 3. Запустить в режиме разработки (Hot Reload)
npm run tauri dev

# 4. Собрать релизный бинарник и установщики (NSIS + MSI)
npm run tauri build
```

</details>

<details>
<summary><strong>❓ Частые вопросы (FAQ)</strong></summary>

- **Где хранятся сборки и миры?**  
  По умолчанию в `%APPDATA%\CampfireLauncher\instances\<Название сборки>`. Папку можно открыть одной кнопкой **«Папка сборки»** в верхней панели или изменить в Настройках.
- **Почему NeoForge качается быстро даже при блокировках?**  
  Лаунчер автоматически использует цепочку зеркал: `CreeperHost Maven` → `BMCLAPI` → `Maven Central` → официальный `maven.neoforged.net`.
- **Можно ли задать свою Java для одной конкретной сборки?**  
  Да! В конструкторе сборки раскрой блок **«Индивидуальные RAM и Java для этой сборки»** и выбери нужную JDK.

</details>

---

## 🗺️ Дорожная карта

- [x] Поддержка Vanilla, Fabric и NeoForge с резервными зеркалами
- [x] Встроенный каталог Modrinth с автоустановкой зависимостей
- [x] Встроенный автоапдейтер через GitHub Releases (NSIS + Portable)
- [x] Умный автопоиск и переключение Java под версию Minecraft (**v1.3.0**)
- [x] Студийный конструктор сборок и ускорение пайплайна запуска (**v1.3.0**)
- [ ] Автозагрузка нужной Java (Adoptium API) прямо из лаунчера в 1 клик
- [ ] Импорт и экспорт модпаков `.mrpack` (Modrinth Modpacks)
- [ ] Поддержка ресурс-паков и шейдеров из Modrinth

---

## 📋 История изменений

<details open>
<summary><strong>🔥 v2.0.0 — Глобальное обновление: Багфиксы, Новое обучение, Миры и Моды 2.0</strong></summary>

- **Исправление багов и безопасность:** стандартный Offline UUID (`MD5("OfflinePlayer:" + name)`), безопасная атомарная запись конфигов с бэкапом, потоковая проверка SHA-256 в автоапдейтере, удаление старых `.jar` при обновлении модов, проверка редиректов `reqwest` по allowlist, кроссплатформенный поиск Java (Windows / Linux / macOS `Contents/Home`), корректная очистка `natives`, защита от конфликтующих GC-флагов, исправленный автоскролл консоли после 1500 строк и защита от race condition при установке модов.
- **Новое обучение (OnboardingWizard v2):** полностью двуязычный (EN/RU) 5-шаговый мастер с живым переключателем языка, валидацией ника, определением объёма ОЗУ ПК, списком всех найденных Java с тегами совместимости, выбором первой сборки (Fabric / NeoForge / Vanilla) и опциональным стартовым набором оптимизации.
- **Новые функции:**
  - **Управление сборками 2.0:** редактирование (имя, цвет, RAM, Java, JVM-аргументы, разрешение, заметки), дублирование, избранное (★), учёт времени в игре (Playtime) и экспорт сборки в `.zip`.
  - **Моды и контент:** переключатель *Mods / Resource Packs / Shaders / Data Packs*, проверка обновлений модов через Modrinth batch API («Обновить все»), кураторские наборы *Performance / Cozy Visuals / QoL*, подтверждение удаления в 2 клика.
  - **Миры, бэкапы и скриншоты:** новая вкладка «Миры» с просмотром сохранений, бэкапом/восстановлением в `.zip` и галереей скриншотов.
  - **Умная консоль:** поиск, переключатель автоскролла, сохранение лога в файл и автодетект причин крашей (`OutOfMemoryError`, неверная Java, отсутствующая зависимость, дубликаты, Mixin).
  - **UX:** рендер Markdown в баннере обновлений, горячие клавиши (`Ctrl+1..5`, `Ctrl+N`) и поддержка `reducedMotion`.

</details>

<details>
<summary><strong>🔥 v1.3.0 — Умная Java, Конструктор сборок и кардинальное ускорение</strong></summary>

- **Умный поиск и автовыбор Java:** глубокое сканирование (`Adoptium`, `Microsoft`, `Zulu`, `Corretto`, `Oracle`, `GraalVM`, `Scoop`, `JetBrains`, `Minecraft Runtime`, `JAVA_HOME`, `PATH`), автоматический выбор нужной версии Java (8 / 17 / 21 / 25) при переключении версий Minecraft, карточки установок в Настройках и бейджи совместимости на экране сборок.
- **Конструктор сборок:** полностью переработанный экран создания — живое превью карточки, быстрые шаблоны, карточки загрузчиков, мгновенный поиск версий, чипы популярных релизов и индивидуальные настройки RAM / Java.
- **Кардинальное ускорение:** неблокирующий запуск с фоновым прогревом, дисковый кэш версий Mojang, параллельная загрузка клиента / ассетов / Fabric (`tokio::join!`), многопоточная проверка файлов на всех ядрах CPU, кэш распаковки `natives`, HTTP/2 и до 64 потоков загрузки.

</details>

<details>
<summary><strong>🔄 v1.2.0 — Автоапдейтер, читаемые папки сборок и мастер первого запуска</strong></summary>

- Встроенный автоапдейтер через GitHub Releases (поддержка NSIS-установщика и портативной версии).
- Понятные имена папок в `instances/` вместо UUID с автоматической миграцией старых сборок.
- Анимированный пошаговый мастер первоначальной настройки.
- Улучшенная контрастность и исправления тёмной темы.

</details>

<details>
<summary><strong>⚡ v1.1.0 — Оптимизация, стабильность и кэширование</strong></summary>

- Кэширование списков версий, параллельный поиск Java, батчинг логов консоли (60 мс), `React.memo`, защита от двойного запуска и атомарная запись конфигов.

</details>

---

<div align="center">

Сделано с теплом для уютных вечеров в Minecraft 🔥

**[⬆ Вернуться наверх](#top)**

</div>
