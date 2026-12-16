<div align="center">

<img src="src/assets/campfire-hero.jpg" alt="Campfire Launcher" width="100%" style="border-radius: 16px;" />

# 🔥 Campfire Launcher

**Лёгкий, быстрый и уютный Minecraft-лаунчер с нативной интеграцией Modrinth**

[![Version](https://img.shields.io/badge/version-1.1.0-f97316?style=for-the-badge)](https://github.com/Arbuzyakaby/campfire-launcher/releases/latest)
[![Platform](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/Arbuzyakaby/campfire-launcher/releases/latest)
[![Tauri](https://img.shields.io/badge/Tauri_2-Rust-FFC131?style=for-the-badge&logo=tauri&logoColor=black)](https://v2.tauri.app/)
[![React](https://img.shields.io/badge/React_19-TypeScript-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)

[Скачать последнюю версию](https://github.com/Arbuzyakaby/campfire-launcher/releases/latest) · [Возможности](#-возможности) · [Сборка из исходников](#-сборка-из-исходников) · [Что нового в 1.1.0](#-что-нового-в-110)

</div>

---

## 📥 Скачать

Перейдите на страницу **[Releases](https://github.com/Arbuzyakaby/campfire-launcher/releases/latest)** и выберите подходящий вариант:

| Вариант | Описание | Кому подойдёт |
| :--- | :--- | :--- |
| **📦 Установщик (`setup.exe` / `.msi`)** | Полноценная установка в систему с ярлыком в меню «Пуск» и удалением через «Приложения» | Для повседневного использования на своём ПК |
| **🎒 Портативная версия (`portable.zip`)** | Распакуй и запускай без установки | Для флешки или быстрого запуска без установки |

> **Требования:** Windows 10 / 11 (x64) и установленная Java:
> - **Java 21** — для Minecraft 1.20.5+
> - **Java 17+** — для Minecraft 1.18–1.20.4

---

## ✨ Возможности

- **🚀 Быстрый старт в один клик** — автоматическое создание сборки с последним релизом Vanilla или Fabric.
- **🧩 Поддержка загрузчиков** — Vanilla, **Fabric** и **NeoForge** (включая автоматическую установку процессоров NeoForge и резервные зеркала Maven).
- **📦 Встроенный каталог Modrinth** — поиск, сортировка, установка модов в один клик с автоматической загрузкой всех обязательных зависимостей, включение/отключение (`.jar.disabled`) и удаление.
- **⚡ Высокая скорость загрузки** — многопоточное скачивание библиотек и ассетов (до 32 потоков), пул HTTP-соединений и кэширование списков версий.
- **🖥️ Умная консоль** — потоковый вывод логов Minecraft с фильтрацией (`ALL / INFO / WARN / ERROR`), батчингом без просадок FPS и копированием в буфер.
- **🎛️ Тактильные настройки** — выбор выделенной RAM (крутилка + ползунок + пресеты), разрешение окна / полный экран, кастомные JVM-аргументы, автопоиск установленных Java и переключение темы (**Тёмная «Костёр»** / **Светлая «Пергамент»**).
- **🗂️ Изолированные сборки** — у каждого профиля своя папка с модами, мирами и настройками.

---

## 🛠️ Технологии

| Слой | Стек |
| :--- | :--- |
| **Ядро / Бэкенд** | Rust, Tauri 2, Tokio, Reqwest (`rustls-tls`), Serde, Zip |
| **Интерфейс** | React 19, TypeScript 5, Vite 6, Lucide Icons |
| **API** | Mojang Piston Meta, Fabric Meta, NeoForge / BMCLAPI, Modrinth API v2 |

---

## 🧑‍💻 Сборка из исходников

### Предусловия
- [Node.js](https://nodejs.org/) 20+
- [Rust](https://rustup.rs/) (stable)
- Системные зависимости [Tauri v2](https://v2.tauri.app/start/prerequisites/) (WebView2 на Windows)

### Команды

```bash
# Установка зависимостей фронтенда
npm install

# Запуск в режиме разработки
npm run tauri dev

# Сборка релизной версии (бинарник + установщики)
npm run tauri build
```

---

## 📋 Что нового в 1.1.0

- **Ускорение работы:** кэширование версий Minecraft/Fabric/NeoForge, параллельный поиск Java, асинхронные файловые операции и `spawn_blocking` для проверки ассетов и распаковки natives, оптимизация релизной сборки (`opt-level = 3`, `codegen-units = 1`).
- **Плавный UI:** батчинг логов консоли (60 мс), `React.memo` для всех вкладок, кэширование результатов поиска и популярных модов Modrinth, `content-visibility: auto` для списков.
- **Надёжность:** защита от двойного запуска игры, атомарная запись конфигов и модов с уникальными `.part`-файлами, проверка HTTP-статусов и размеров файлов, двухшаговое подтверждение удаления сборки.
- **Исправления:** синхронизация настроек при переключении темы/ника в сайдбаре, отмена устаревших поисковых запросов, корректная работа колеса мыши на крутилке RAM.

---

<div align="center">
Сделано с теплом для уютных вечеров в Minecraft 🔥
</div>
