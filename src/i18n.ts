import { createContext, useContext } from "react";

export type LanguagePref = "auto" | "en" | "ru";
export type ResolvedLang = "en" | "ru";

export function detectSystemLanguage(): ResolvedLang {
  try {
    const langs =
      typeof navigator !== "undefined"
        ? [navigator.language, ...(navigator.languages ?? [])]
        : [];
    for (const l of langs) {
      if (!l) continue;
      const lower = l.toLowerCase();
      if (lower.startsWith("ru") || lower.startsWith("be") || lower.startsWith("kk")) {
        return "ru";
      }
      if (lower.startsWith("en")) {
        return "en";
      }
    }
  } catch {
    // ignore
  }
  return "en";
}

export function resolveLanguage(pref?: LanguagePref | string | null): ResolvedLang {
  if (pref === "ru") return "ru";
  if (pref === "en") return "en";
  return detectSystemLanguage();
}

const RU = {
  // Navigation & Topbar
  "nav.profiles": "Сборки",
  "nav.mods": "Моды Modrinth",
  "nav.console": "Консоль",
  "nav.settings": "Настройки",
  "tab.profiles.sub": "Управление профилями и быстрый запуск Minecraft",
  "tab.mods.sub": "Поиск, автоустановка зависимостей и проверка SHA-512",
  "tab.console.sub": "Поток логов загрузки и игрового процесса",
  "tab.settings.sub": "Безопасность, язык, память, Java, загрузка и тема",
  "sidebar.offlineNick": "Офлайн-ник",
  "sidebar.dark": "Тёмная",
  "sidebar.light": "Светлая",
  "topbar.modsFolder": "Папка mods",
  "topbar.instanceFolder": "Папка сборки",
  "topbar.dataFolder": "Папка данных",
  "topbar.newProfile": "Новая сборка",

  // Common
  "common.cancel": "Отмена",
  "common.play": "Играть",
  "common.stop": "Остановить",
  "common.preparing": "Подготовка...",
  "common.mods": "Моды",
  "common.delete": "Удалить?",
  "common.install": "Установить",
  "common.installing": "Установка...",
  "common.installed": "Установлен",
  "common.saving": "Сохранение...",
  "common.verify": "Проверить",
  "common.rescan": "Пересканировать",
  "common.scanning": "Поиск...",
  "common.default": "По умолчанию",
  "common.gb": "ГБ",
  "common.mb": "МБ",
  "common.threads": "потоков",

  // ProfilesView
  "profiles.welcomeKicker": "ДОБРО ПОЖАЛОВАТЬ В CAMPFIRE",
  "profiles.welcomeTitle": "Разожги свой мир Minecraft",
  "profiles.welcomeDesc":
    "Создай сборку за один клик — лаунчер сам скачает последнюю версию Minecraft, проверит контрольные суммы, настроит Fabric и откроет каталог модов Modrinth.",
  "profiles.quickFabric": "Быстрый старт с Fabric",
  "profiles.otherOptions": "Другие варианты",
  "profiles.chooseConfig": "Выбор конфигурации",
  "profiles.vanillaTitle": "Vanilla — чистый Minecraft",
  "profiles.vanillaDesc": "Последний официальный релиз Mojang без модов и лишних загрузчиков.",
  "profiles.createAuto": "Создать автоматически →",
  "profiles.builderTitle": "Конструктор сборки",
  "profiles.builderDesc": "Выбери любую версию, снапшот, загрузчик, RAM, Java и цвет эмблемы.",
  "profiles.configureManual": "Настроить вручную →",
  "profiles.yourBuilds": "Твои сборки",
  "profiles.pcs": "шт.",
  "profiles.trendingFor": "Популярные моды для",
  "profiles.fullCatalog": "Весь каталог →",
  "profiles.loadingTrending": "Подбираем популярные моды...",
  "profiles.noTrending": "Для этой версии пока нет модов в каталоге Modrinth.",
  "profiles.neverPlayed": "Ещё не запускалась",
  "profiles.recently": "Недавно",
  "profiles.downloads": "скачиваний",
  "profiles.modsCount": "модов",
  "profiles.customJava": "Своя Java",
  "profiles.needJava": "Нужна Java",

  // CreateProfileModal
  "create.title": "Конструктор сборки",
  "create.subtitle": "Изолированный профиль с автоподбором Java и проверкой хэшей",
  "create.quick": "Быстро:",
  "create.name": "Название сборки",
  "create.namePlaceholder": "Например: Уютное выживание",
  "create.emblemColor": "Цвет эмблемы",
  "create.loader": "Загрузчик модов",
  "create.loader.fabric.desc": "Лёгкий, быстрый, максимум современных модов",
  "create.loader.fabric.badge": "Рекомендуем",
  "create.loader.neoforge.desc": "Мощная платформа для крупных модпаков (1.20.2+)",
  "create.loader.neoforge.badge": "Модпаки",
  "create.loader.vanilla.desc": "Чистый официальный Minecraft без загрузчиков",
  "create.loader.vanilla.badge": "Классика",
  "create.mcVersion": "Версия Minecraft",
  "create.snapshots": "Снапшоты",
  "create.loadingVersions": "Загрузка версий Mojang...",
  "create.filterPlaceholder": "Фильтр (напр. 1.21, 1.20.1)...",
  "create.nothingFound": "Ничего не найдено",
  "create.loaderVersion": "Версия",
  "create.searchingLoader": "Поиск версий",
  "create.latest": "(новейшая)",
  "create.noLoaderFor": "Не найден загрузчик для версии",
  "create.javaAutoPrefix": "Автовыбор Java:",
  "create.advancedToggle": "Индивидуальные RAM и Java для этой сборки",
  "create.ramLabel": "Выделенная память (RAM)",
  "create.javaLabel": "Java Runtime сборки",
  "create.javaAutoOption": "Автовыбор по версии Minecraft (рекомендуется)",
  "create.submit": "Создать сборку",

  // SettingsView
  "settings.security.title": "Центр безопасности (Security Shield)",
  "settings.security.desc":
    "Криптографическая проверка SHA-1 / SHA-512 / SHA-256, строгий CSP, фильтр JVM-флагов и защита от Zip Slip",
  "settings.security.strictHash": "Строгая проверка контрольных сумм (SHA-1 / SHA-512)",
  "settings.security.strictHashDesc":
    "Проверяет хэш каждого скачиваемого клиента, библиотеки, ассета и мода Modrinth перед записью на диск",
  "settings.security.auditBtn": "Проверить моды активной сборки",
  "settings.security.auditing": "Проверка SHA-512...",
  "settings.security.shieldActive": "Защита активна",
  "settings.lang.title": "Язык интерфейса",
  "settings.lang.desc": "По умолчанию подтягивается автоматически из языка системы",
  "settings.lang.auto": "Системный (Авто)",
  "settings.lang.en": "English",
  "settings.lang.ru": "Русский",
  "settings.theme.title": "Тема оформления",
  "settings.theme.desc": "Мгновенное переключение между уютной тёмной и светлой палитрой",
  "settings.theme.dark": "Тёмная (Костёр)",
  "settings.theme.light": "Светлая (Пергамент)",
  "settings.ram.title": "Выделенная память (RAM)",
  "settings.ram.desc": "Рекомендуется 4–6 ГБ для сборок с модами Fabric",
  "settings.window.title": "Окно игры и экран",
  "settings.window.desc": "Стартовое разрешение окна Minecraft или полноэкранный режим",
  "settings.window.fullscreen": "Полный экран",
  "settings.downloads.title": "Потоки загрузки",
  "settings.downloads.desc": "Количество одновременных HTTP/2-скачиваний библиотек и ассетов",
  "settings.downloads.jvmArgs": "Дополнительные JVM-аргументы",
  "settings.java.title": "Java Runtime и автовыбор версий",
  "settings.java.desc": "Ищет JDK в системе, JAVA_HOME, PATH, Scoop, JetBrains и Minecraft Runtime",
  "settings.java.autoTitle": "Умный автовыбор Java при смене версии Minecraft",
  "settings.java.autoDesc": "Автоматически подставит Java 21 для 1.20.5+, Java 17 для 1.18–1.20.4 и Java 8 для ≤1.16.5",
  "settings.java.manualLabel": "Путь к Java по умолчанию (или вручную)",
  "settings.java.notFound":
    "Java не найдена на ПК. Установите Eclipse Temurin 21 (или 17/8 для старых версий) и нажмите «Пересканировать».",
  "settings.behavior.minimize": "Сворачивать после запуска",
  "settings.behavior.minimizeDesc": "Автоматически сворачивает окно лаунчера при старте Minecraft",
  "settings.behavior.console": "Открывать консоль при запуске",
  "settings.behavior.consoleDesc": "Переключает на вкладку логов сразу после нажатия «Играть»",
  "settings.behavior.onboarding": "Мастер первоначальной настройки",
  "settings.behavior.onboardingDesc": "Открыть экран приветствия и быстрой конфигурации заново",
  "settings.behavior.run": "Запустить",
  "settings.updates.title": "Обновления лаунчера",
  "settings.updates.desc": "Безопасная загрузка с GitHub с проверкой SHA-256 и перезапуском",
  "settings.updates.check": "Проверить обновления",
  "settings.updates.checking": "Проверка...",
  "settings.updates.upToDate": "Установлена последняя версия",
  "settings.updates.updateTo": "Обновить до",
  "settings.dataDir.title": "Папка данных лаунчера",
  "settings.dataDir.desc": "Здесь хранятся версии Minecraft, библиотеки, ассеты и твои сборки",

  // LaunchPanel
  "launch.running": "Игра запущена:",
  "launch.logs": "Логи",
  "launch.console": "Консоль",
  "launch.preparing": "Подготовка к запуску...",
  "launch.step.profile": "Профиль",
  "launch.step.libs": "Библиотеки",
  "launch.step.assets": "Ресурсы",
  "launch.step.launch": "Запуск",
  "launch.files": "Файлов:",
  "launch.of": "из",
  "launch.resolving": "Определение параметров и файлов...",

  // UpdateBanner
  "update.available": "Доступно обновление",
  "update.sub": "Безопасное обновление с проверкой SHA-256 прямо внутри лаунчера.",
  "update.whatsNew": "Что нового",
  "update.installBtn": "Обновить и перезапустить",
  "update.openRelease": "Открыть релиз",

  // Toasts
  "toast.nickChanged": "Ник изменён на",
  "toast.profileCreated": "Сборка создана:",
  "toast.profileDeleted": "Сборка удалена:",
  "toast.logsCopied": "Логи скопированы в буфер",
  "toast.newVersion": "Доступна новая версия",
  "toast.latestInstalled": "Установлена последняя версия",

  // ConsoleView
  "console.all": "Все",
  "console.copy": "Копировать",
  "console.clear": "Очистить",
  "console.lines": "строк",
  "console.empty": "Логи появятся здесь после запуска игры...",

  // ModsView
  "mods.needModdedTitle": "Нужна сборка с модами",
  "mods.needModdedDesc": "Чтобы устанавливать моды из каталога Modrinth, сначала создай сборку с загрузчиком Fabric или NeoForge.",
  "mods.createInstance": "Создать сборку",
  "mods.catalog": "Каталог Modrinth",
  "mods.installedTab": "Установленные",
  "mods.searchPlaceholder": "Поиск модов (Sodium, Iris, Lithium, JEI...)",
  "mods.sort.downloads": "По скачиваниям",
  "mods.sort.relevance": "По релевантности",
  "mods.sort.follows": "Популярные",
  "mods.sort.updated": "Недавно обновлённые",
  "mods.sort.newest": "Новые",
  "mods.searching": "Поиск модов в Modrinth...",
  "mods.nothingFound": "Ничего не найдено",
  "mods.nothingFoundDesc": "Попробуй изменить запрос или проверь, есть ли моды для версии",
  "mods.by": "от",
  "mods.loadMore": "Загрузить ещё",
  "mods.loadingInstalled": "Загрузка списка модов...",
  "mods.noModsTitle": "Модов пока нет",
  "mods.noModsDesc": "Перейди во вкладку «Каталог Modrinth» и установи нужные моды в один клик, или просто закинь .jar файлы в папку mods.",
  "mods.openCatalog": "Открыть каталог Modrinth",
  "mods.disable": "Отключить мод",
  "mods.enable": "Включить мод",
  "mods.deleteMod": "Удалить мод",
  "common.kb": "КБ",
  "common.downloading": "Скачивание...",
} as const;

export type TranslationKey = keyof typeof RU;

const EN: Record<TranslationKey, string> = {
  // Navigation & Topbar
  "nav.profiles": "Instances",
  "nav.mods": "Modrinth Mods",
  "nav.console": "Console",
  "nav.settings": "Settings",
  "tab.profiles.sub": "Manage Minecraft instances and launch in one click",
  "tab.mods.sub": "Search, auto-install dependencies & verify SHA-512 integrity",
  "tab.console.sub": "Live download and Minecraft JVM log stream",
  "tab.settings.sub": "Security, language, RAM, Java, downloads & appearance",
  "sidebar.offlineNick": "Offline Nick",
  "sidebar.dark": "Dark",
  "sidebar.light": "Light",
  "topbar.modsFolder": "Mods Folder",
  "topbar.instanceFolder": "Instance Folder",
  "topbar.dataFolder": "Data Folder",
  "topbar.newProfile": "New Instance",

  // Common
  "common.cancel": "Cancel",
  "common.play": "Play",
  "common.stop": "Stop",
  "common.preparing": "Preparing...",
  "common.mods": "Mods",
  "common.delete": "Delete?",
  "common.install": "Install",
  "common.installing": "Installing...",
  "common.installed": "Installed",
  "common.saving": "Saving...",
  "common.verify": "Verify",
  "common.rescan": "Rescan",
  "common.scanning": "Scanning...",
  "common.default": "Default",
  "common.gb": "GB",
  "common.mb": "MB",
  "common.threads": "threads",

  // ProfilesView
  "profiles.welcomeKicker": "WELCOME TO CAMPFIRE",
  "profiles.welcomeTitle": "Ignite your Minecraft world",
  "profiles.welcomeDesc":
    "Create a modpack in one click — Campfire downloads the latest Minecraft release, verifies checksums, sets up Fabric, and unlocks Modrinth.",
  "profiles.quickFabric": "Quick Start with Fabric",
  "profiles.otherOptions": "Other options",
  "profiles.chooseConfig": "Choose configuration",
  "profiles.vanillaTitle": "Vanilla — Pure Minecraft",
  "profiles.vanillaDesc": "Latest official Mojang release without mods or extra loaders.",
  "profiles.createAuto": "Create automatically →",
  "profiles.builderTitle": "Instance Studio",
  "profiles.builderDesc": "Pick any version, snapshot, loader, RAM, Java runtime and emblem color.",
  "profiles.configureManual": "Configure manually →",
  "profiles.yourBuilds": "Your Instances",
  "profiles.pcs": "total",
  "profiles.trendingFor": "Trending mods for",
  "profiles.fullCatalog": "Full catalog →",
  "profiles.loadingTrending": "Fetching trending mods...",
  "profiles.noTrending": "No Modrinth mods found for this version yet.",
  "profiles.neverPlayed": "Never played yet",
  "profiles.recently": "Recently",
  "profiles.downloads": "downloads",
  "profiles.modsCount": "mods",
  "profiles.customJava": "Custom Java",
  "profiles.needJava": "Needs Java",

  // CreateProfileModal
  "create.title": "Instance Studio",
  "create.subtitle": "Isolated instance with smart Java selection & hash verification",
  "create.quick": "Quick:",
  "create.name": "Instance Name",
  "create.namePlaceholder": "e.g. Cozy Survival",
  "create.emblemColor": "Emblem Color",
  "create.loader": "Mod Loader",
  "create.loader.fabric.desc": "Lightweight, fast, huge modern mod ecosystem",
  "create.loader.fabric.badge": "Recommended",
  "create.loader.neoforge.desc": "Powerful platform for large modpacks (1.20.2+)",
  "create.loader.neoforge.badge": "Modpacks",
  "create.loader.vanilla.desc": "Pure official Minecraft with no mod loader",
  "create.loader.vanilla.badge": "Classic",
  "create.mcVersion": "Minecraft Version",
  "create.snapshots": "Snapshots",
  "create.loadingVersions": "Loading Mojang versions...",
  "create.filterPlaceholder": "Filter (e.g. 1.21, 1.20.1)...",
  "create.nothingFound": "Nothing found",
  "create.loaderVersion": "Version",
  "create.searchingLoader": "Searching versions for",
  "create.latest": "(latest)",
  "create.noLoaderFor": "No loader available for",
  "create.javaAutoPrefix": "Auto Java:",
  "create.advancedToggle": "Per-instance RAM & Java overrides",
  "create.ramLabel": "Allocated Memory (RAM)",
  "create.javaLabel": "Instance Java Runtime",
  "create.javaAutoOption": "Auto-select by Minecraft version (recommended)",
  "create.submit": "Create Instance",

  // SettingsView
  "settings.security.title": "Security Center (Security Shield)",
  "settings.security.desc":
    "SHA-1 / SHA-512 / SHA-256 verification, strict CSP, JVM flag sanitizer & Zip Slip defense",
  "settings.security.strictHash": "Strict cryptographic hash verification (SHA-1 / SHA-512)",
  "settings.security.strictHashDesc":
    "Verifies the checksum of every client JAR, library, asset, and Modrinth mod before writing to disk",
  "settings.security.auditBtn": "Audit active instance mods",
  "settings.security.auditing": "Verifying SHA-512...",
  "settings.security.shieldActive": "Shield Active",
  "settings.lang.title": "Interface Language",
  "settings.lang.desc": "Automatically matches your OS language by default",
  "settings.lang.auto": "System (Auto)",
  "settings.lang.en": "English",
  "settings.lang.ru": "Русский",
  "settings.theme.title": "Appearance Theme",
  "settings.theme.desc": "Instant switch between cozy dark and warm parchment light palettes",
  "settings.theme.dark": "Dark (Campfire)",
  "settings.theme.light": "Light (Parchment)",
  "settings.ram.title": "Allocated Memory (RAM)",
  "settings.ram.desc": "4–6 GB is recommended for modded Fabric / NeoForge instances",
  "settings.window.title": "Game Window & Display",
  "settings.window.desc": "Initial Minecraft window resolution or fullscreen mode",
  "settings.window.fullscreen": "Fullscreen",
  "settings.downloads.title": "Download Threads",
  "settings.downloads.desc": "Concurrent HTTP/2 downloads for libraries and assets",
  "settings.downloads.jvmArgs": "Custom JVM Arguments",
  "settings.java.title": "Java Runtime & Smart Auto-Selection",
  "settings.java.desc": "Scans System JDKs, JAVA_HOME, PATH, Scoop, JetBrains & Minecraft Runtime",
  "settings.java.autoTitle": "Smart Java auto-selection when switching Minecraft versions",
  "settings.java.autoDesc": "Automatically selects Java 21 for 1.20.5+, Java 17 for 1.18–1.20.4, and Java 8 for ≤1.16.5",
  "settings.java.manualLabel": "Default Java Path (or manual override)",
  "settings.java.notFound":
    "No Java runtime detected. Install Eclipse Temurin 21 (or 17/8 for older MC) and click Rescan.",
  "settings.behavior.minimize": "Minimize on Launch",
  "settings.behavior.minimizeDesc": "Automatically minimizes the launcher when Minecraft starts",
  "settings.behavior.console": "Open Console on Launch",
  "settings.behavior.consoleDesc": "Switches to the live console tab right after clicking Play",
  "settings.behavior.onboarding": "Setup Wizard",
  "settings.behavior.onboardingDesc": "Re-run the animated welcome and quick configuration wizard",
  "settings.behavior.run": "Launch",
  "settings.updates.title": "Launcher Updates",
  "settings.updates.desc": "Secure GitHub Releases updater with SHA-256 verification and auto-restart",
  "settings.updates.check": "Check for Updates",
  "settings.updates.checking": "Checking...",
  "settings.updates.upToDate": "You are up to date",
  "settings.updates.updateTo": "Update to",
  "settings.dataDir.title": "Launcher Data Directory",
  "settings.dataDir.desc": "Stores Minecraft versions, libraries, assets, and your instances",

  // LaunchPanel
  "launch.running": "Game running:",
  "launch.logs": "Logs",
  "launch.console": "Console",
  "launch.preparing": "Preparing to launch...",
  "launch.step.profile": "Profile",
  "launch.step.libs": "Libraries",
  "launch.step.assets": "Assets",
  "launch.step.launch": "Launch",
  "launch.files": "Files:",
  "launch.of": "of",
  "launch.resolving": "Resolving files and runtime...",

  // UpdateBanner
  "update.available": "Update available",
  "update.sub": "Verified SHA-256 update directly inside the launcher.",
  "update.whatsNew": "What's new",
  "update.installBtn": "Update & Restart",
  "update.openRelease": "Open Release",

  // Toasts
  "toast.nickChanged": "Nickname changed to",
  "toast.profileCreated": "Instance created:",
  "toast.profileDeleted": "Instance deleted:",
  "toast.logsCopied": "Logs copied to clipboard",
  "toast.newVersion": "New version available:",
  "toast.latestInstalled": "Already on the latest version:",

  // ConsoleView
  "console.all": "All",
  "console.copy": "Copy",
  "console.clear": "Clear",
  "console.lines": "lines",
  "console.empty": "Logs will appear here after launching Minecraft...",

  // ModsView
  "mods.needModdedTitle": "Modded instance required",
  "mods.needModdedDesc": "To install mods from Modrinth, create a Fabric or NeoForge instance first.",
  "mods.createInstance": "Create Instance",
  "mods.catalog": "Modrinth Catalog",
  "mods.installedTab": "Installed",
  "mods.searchPlaceholder": "Search mods (Sodium, Iris, Lithium, JEI...)",
  "mods.sort.downloads": "Most downloaded",
  "mods.sort.relevance": "Relevance",
  "mods.sort.follows": "Most followed",
  "mods.sort.updated": "Recently updated",
  "mods.sort.newest": "Newest",
  "mods.searching": "Searching Modrinth...",
  "mods.nothingFound": "Nothing found",
  "mods.nothingFoundDesc": "Try another query or check if mods exist for",
  "mods.by": "by",
  "mods.loadMore": "Load more",
  "mods.loadingInstalled": "Loading installed mods...",
  "mods.noModsTitle": "No mods installed yet",
  "mods.noModsDesc": "Switch to the Modrinth Catalog tab to install mods in one click, or drop .jar files into the mods folder.",
  "mods.openCatalog": "Open Modrinth Catalog",
  "mods.disable": "Disable mod",
  "mods.enable": "Enable mod",
  "mods.deleteMod": "Delete mod",
  "common.kb": "KB",
  "common.downloading": "Downloading...",
};

export const I18nContext = createContext<{
  lang: ResolvedLang;
  t: (key: TranslationKey) => string;
}>({
  lang: "en",
  t: (key) => EN[key],
});

export function createTranslator(lang: ResolvedLang) {
  const dict = lang === "ru" ? RU : EN;
  return (key: TranslationKey): string => dict[key] ?? EN[key];
}

export function useI18n() {
  return useContext(I18nContext);
}
