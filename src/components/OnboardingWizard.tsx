import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  Flame,
  Globe,
  Loader2,
  Moon,
  Package,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Sun,
  User,
  Wand2,
  X,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api } from "../api";
import { useI18n } from "../i18n";
import type { JavaInfo, LauncherSettings, LoaderType, SystemInfo } from "../types";

export interface OnboardingFinishResult {
  settings: LauncherSettings;
  quickCreateLoader: LoaderType | null;
  installPerfPack: boolean;
  iconColor: string;
}

interface OnboardingWizardProps {
  settings: LauncherSettings;
  appVersion: string;
  onFinish: (result: OnboardingFinishResult) => Promise<void>;
  onPreviewTheme: (theme: "dark" | "light") => void;
  onPreviewLanguage: (language: "auto" | "en" | "ru") => void;
  onCancel?: () => void;
}

const TOTAL_STEPS = 5;

const COZY_NAMES = [
  "EmberFox",
  "PineWalker",
  "LanternKid",
  "CedarCraft",
  "SparkMage",
  "HearthWolf",
  "MossKnight",
  "AshRunner",
  "AmberBear",
  "BirchOwl",
];

const ACCENT_COLORS = [
  "#f97316",
  "#ea580c",
  "#f59e0b",
  "#10b981",
  "#0ea5e9",
  "#8b5cf6",
  "#ec4899",
];

function formatGb(mb: number, lang: "en" | "ru"): string {
  const gb = mb / 1024;
  const label = Number.isInteger(gb) ? String(gb) : gb.toFixed(1);
  return lang === "ru" ? `${label} ГБ` : `${label} GB`;
}

function javaMcRange(major: number | null | undefined, lang: "en" | "ru"): string {
  if (!major) return lang === "ru" ? "Любая" : "Any";
  if (major >= 25) return "26.1+ / 1.21+";
  if (major >= 21) return "1.20.5 – 1.21.x";
  if (major >= 17) return "1.17 – 1.20.4";
  if (major === 8) return "≤ 1.16.5";
  return `Java ${major}`;
}

function isValidUsername(name: string): boolean {
  return /^[A-Za-z0-9_]{3,16}$/.test(name.trim());
}

export function OnboardingWizard({
  settings,
  appVersion,
  onFinish,
  onPreviewTheme,
  onPreviewLanguage,
  onCancel,
}: OnboardingWizardProps) {
  const { lang } = useI18n();
  const isRu = lang === "ru";

  const initialThemeRef = useRef(settings.theme);
  const initialLangRef = useRef(settings.language);
  const dialogRef = useRef<HTMLDivElement>(null);

  const [step, setStep] = useState(0);
  const [username, setUsername] = useState(settings.username || "Player");
  const [theme, setTheme] = useState<"dark" | "light">(settings.theme || "dark");
  const [language, setLanguage] = useState<"auto" | "en" | "ru">(settings.language || "auto");
  const [iconColor, setIconColor] = useState(ACCENT_COLORS[0]);
  const [ramMb, setRamMb] = useState(settings.ramMb || 4096);
  const [javaPath, setJavaPath] = useState(settings.javaPath || "");
  const [autoSelectJava, setAutoSelectJava] = useState(settings.autoSelectJava ?? true);
  const [quickCreateLoader, setQuickCreateLoader] = useState<LoaderType | null>("fabric");
  const [installPerfPack, setInstallPerfPack] = useState(true);

  const [detectedJavas, setDetectedJavas] = useState<JavaInfo[]>([]);
  const [javaScanning, setJavaScanning] = useState(false);
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [finishing, setFinishing] = useState(false);

  const usernameValid = isValidUsername(username);

  const scanJava = useCallback(async (force = false) => {
    setJavaScanning(true);
    try {
      const list = await api.detectJava(force);
      setDetectedJavas(list);
      setJavaPath((prev) => (prev.trim() ? prev : list[0]?.path ?? ""));
    } catch {
      setDetectedJavas([]);
    } finally {
      setJavaScanning(false);
    }
  }, []);

  // Pre-warm Java detection, MC versions cache, and system RAM immediately on mount
  useEffect(() => {
    scanJava(false);
    api.getMcVersions().catch(() => {});
    api
      .getSystemInfo()
      .then((info) => {
        setSystemInfo(info);
        if (!settings.onboardingCompleted && info.recommendedRamMb) {
          setRamMb(info.recommendedRamMb);
        }
      })
      .catch(() => {});
  }, [scanJava, settings.onboardingCompleted]);

  const maxRamMb = useMemo(() => {
    if (!systemInfo) return 16384;
    const total = Math.floor(systemInfo.totalRamMb / 1024) * 1024;
    return Math.max(4096, Math.min(32768, total - 1024));
  }, [systemInfo]);

  const selectedJavaObj = useMemo(() => {
    if (!javaPath.trim()) return null;
    return detectedJavas.find((j) => j.path === javaPath) ?? null;
  }, [detectedJavas, javaPath]);

  const handleSelectTheme = (next: "dark" | "light") => {
    setTheme(next);
    onPreviewTheme(next);
  };

  const handleSelectLanguage = (next: "auto" | "en" | "ru") => {
    setLanguage(next);
    onPreviewLanguage(next);
  };

  const handleRandomName = () => {
    const pick = COZY_NAMES[Math.floor(Math.random() * COZY_NAMES.length)];
    setUsername(pick);
  };

  const handleSkip = useCallback(async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      // Revert live previews so Skip truly keeps existing defaults untouched
      onPreviewTheme(initialThemeRef.current);
      onPreviewLanguage(initialLangRef.current);
      if (onCancel && settings.onboardingCompleted) {
        onCancel();
        return;
      }
      await onFinish({
        settings: {
          ...settings,
          onboardingCompleted: true,
        },
        quickCreateLoader: null,
        installPerfPack: false,
        iconColor: ACCENT_COLORS[0],
      });
    } finally {
      setFinishing(false);
    }
  }, [finishing, onPreviewTheme, onPreviewLanguage, onCancel, settings, onFinish]);

  const handleComplete = useCallback(async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      const cleanName = usernameValid ? username.trim() : "Player";
      await onFinish({
        settings: {
          ...settings,
          username: cleanName,
          theme,
          language,
          ramMb,
          javaPath: javaPath.trim(),
          autoSelectJava,
          onboardingCompleted: true,
        },
        quickCreateLoader,
        installPerfPack: quickCreateLoader === "fabric" && installPerfPack,
        iconColor,
      });
    } finally {
      setFinishing(false);
    }
  }, [
    finishing,
    usernameValid,
    username,
    onFinish,
    settings,
    theme,
    language,
    ramMb,
    javaPath,
    autoSelectJava,
    quickCreateLoader,
    installPerfPack,
    iconColor,
  ]);

  // Keyboard support: Esc to skip, Enter to advance
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleSkip();
      } else if (
        e.key === "Enter" &&
        step < TOTAL_STEPS - 1 &&
        document.activeElement?.tagName !== "BUTTON" &&
        !(step === 1 && !usernameValid)
      ) {
        e.preventDefault();
        setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSkip, step, usernameValid]);

  // Focus dialog container on step change for screen reader & keyboard users
  useEffect(() => {
    dialogRef.current?.focus();
  }, [step]);

  const stepLabels = isRu
    ? ["Старт", "Профиль", "Java", "Сборка", "Готово"]
    : ["Start", "Profile", "Java", "Instance", "Ready"];

  return (
    <div
      className="onboarding-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={isRu ? "Настройка Campfire Launcher" : "Campfire Launcher Setup"}
    >
      <div className="onboarding-card" ref={dialogRef} tabIndex={-1} style={{ outline: "none" }}>
        {/* Header with step pills & Skip */}
        <div className="onboarding-top">
          <div className="onboarding-steps-indicator">
            {stepLabels.map((label, idx) => (
              <button
                key={label}
                type="button"
                className={`ob-step-pill ${idx === step ? "is-active" : ""} ${idx < step ? "is-done" : ""}`}
                onClick={() => idx <= step && setStep(idx)}
                disabled={idx > step}
                title={label}
              >
                {idx < step ? <Check size={11} /> : idx + 1}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-ghost"
            style={{ fontSize: 12.5, padding: "5px 10px" }}
            onClick={handleSkip}
            disabled={finishing}
          >
            <X size={14} />
            {isRu ? "Пропустить" : "Skip"}
          </button>
        </div>

        {/* Step 0: Welcome + Language */}
        {step === 0 && (
          <div className="onboarding-body" style={{ textAlign: "center" }}>
            <div className="ob-logo-wrap" style={{ margin: "6px auto 14px" }}>
              <Flame size={34} />
            </div>
            <div style={{ marginBottom: 8 }}>
              <span className="chip" style={{ fontSize: 11.5, fontWeight: 700 }}>
                v{appVersion} · {isRu ? "Глобальное обновление" : "Global Update"}
              </span>
            </div>
            <h2 className="ob-title">
              {isRu ? "Добро пожаловать в Campfire" : "Welcome to Campfire"}
            </h2>
            <p className="ob-subtitle" style={{ maxWidth: 460, margin: "0 auto 18px" }}>
              {isRu
                ? "Лёгкий, быстрый и уютный лаунчер Minecraft. Настроим всё за минуту — от языка до первой сборки."
                : "A fast, lightweight, cozy Minecraft launcher. Let's set everything up in under a minute."}
            </p>

            {/* Live language toggle */}
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8, marginBottom: 22 }}>
              <Globe size={15} style={{ color: "var(--text-muted)" }} />
              <div className="segmented" role="tablist" aria-label={isRu ? "Язык интерфейса" : "Interface language"}>
                {(
                  [
                    { id: "auto", label: isRu ? "Авто" : "Auto" },
                    { id: "en", label: "English" },
                    { id: "ru", label: "Русский" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={language === opt.id}
                    className={`segmented-btn ${language === opt.id ? "active" : ""}`}
                    style={{ padding: "5px 12px", fontSize: 12.5 }}
                    onClick={() => handleSelectLanguage(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="ob-feature-grid">
              <div className="ob-feature-card">
                <Package size={18} />
                <div>
                  <strong>{isRu ? "Моды и наборы в 1 клик" : "1-Click Mods & Presets"}</strong>
                  <span>{isRu ? "Каталог Modrinth с зависимостями" : "Modrinth catalog & auto-deps"}</span>
                </div>
              </div>
              <div className="ob-feature-card">
                <Cpu size={18} />
                <div>
                  <strong>{isRu ? "Умный подбор Java" : "Smart Java Picker"}</strong>
                  <span>{isRu ? "Без крашей между 1.16 и 1.21" : "No crashes across 1.16–1.21"}</span>
                </div>
              </div>
              <div className="ob-feature-card">
                <Sparkles size={18} />
                <div>
                  <strong>{isRu ? "Fabric, NeoForge, Vanilla" : "Fabric, NeoForge, Vanilla"}</strong>
                  <span>{isRu ? "Быстрый параллельный загрузчик" : "Fast parallel HTTP/2 engine"}</span>
                </div>
              </div>
              <div className="ob-feature-card">
                <ShieldCheck size={18} />
                <div>
                  <strong>{isRu ? "Щит безопасности" : "Security Shield"}</strong>
                  <span>{isRu ? "SHA-1/SHA-512 и фильтр JVM" : "SHA-1/SHA-512 & JVM sanitizer"}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 1: Identity & Theme */}
        {step === 1 && (
          <div className="onboarding-body">
            <h2 className="ob-title">{isRu ? "Профиль и атмосфера" : "Profile & Vibe"}</h2>
            <p className="ob-subtitle">
              {isRu
                ? "Укажи офлайн-никнейм (латиница, цифры и _ длиной 3–16) и выбери стиль окна."
                : "Choose your offline nickname (letters, digits, and _, 3–16 chars) and theme."}
            </p>

            <div className="field" style={{ marginTop: 18 }}>
              <label className="field-label" htmlFor="ob-username" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <User size={14} />
                {isRu ? "Офлайн-никнейм" : "Offline Nickname"}
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  id="ob-username"
                  className="input"
                  value={username}
                  maxLength={16}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Player"
                  style={{
                    flex: 1,
                    borderColor: !usernameValid ? "#ef4444" : undefined,
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleRandomName}
                  title={isRu ? "Случайный ник" : "Random name"}
                >
                  <Shuffle size={15} />
                </button>
              </div>
              {!usernameValid && (
                <div style={{ fontSize: 12, color: "#ef4444", marginTop: 4 }}>
                  {isRu
                    ? "Используй 3–16 символов: A-Z, a-z, 0-9 или _"
                    : "Use 3–16 characters: A-Z, a-z, 0-9, or _"}
                </div>
              )}
            </div>

            <div className="field" style={{ marginTop: 14 }}>
              <span className="field-label">{isRu ? "Цвет эмблемы первой сборки" : "First Instance Emblem Color"}</span>
              <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                {ACCENT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`${isRu ? "Цвет" : "Color"} ${c}`}
                    onClick={() => setIconColor(c)}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      background: c,
                      border: iconColor === c ? "2.5px solid #fff" : "2px solid transparent",
                      boxShadow: iconColor === c ? `0 0 0 2px ${c}` : "none",
                      cursor: "pointer",
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="field" style={{ marginTop: 18 }}>
              <span className="field-label">{isRu ? "Тема оформления" : "Appearance Theme"}</span>
              <div className="ob-theme-grid" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className={`ob-theme-card ${theme === "dark" ? "is-selected" : ""}`}
                  onClick={() => handleSelectTheme("dark")}
                >
                  <div className="ob-theme-preview ob-theme-dark">
                    <Moon size={16} />
                  </div>
                  <div style={{ textAlign: "left" }}>
                    <strong>{isRu ? "Костёр (Тёмная)" : "Campfire (Dark)"}</strong>
                    <span>{isRu ? "Тёплый угольный фон" : "Warm cozy charcoal"}</span>
                  </div>
                </button>
                <button
                  type="button"
                  className={`ob-theme-card ${theme === "light" ? "is-selected" : ""}`}
                  onClick={() => handleSelectTheme("light")}
                >
                  <div className="ob-theme-preview ob-theme-light">
                    <Sun size={16} />
                  </div>
                  <div style={{ textAlign: "left" }}>
                    <strong>{isRu ? "Пергамент (Светлая)" : "Parchment (Light)"}</strong>
                    <span>{isRu ? "Мягкие дневные тона" : "Soft daylight paper"}</span>
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: RAM & Java */}
        {step === 2 && (
          <div className="onboarding-body">
            <h2 className="ob-title">{isRu ? "Память и Java" : "Memory & Java"}</h2>
            <p className="ob-subtitle">
              {systemInfo
                ? isRu
                  ? `На ПК обнаружено ${formatGb(systemInfo.totalRamMb, lang)} ОЗУ. Рекомендуем выделить ${formatGb(systemInfo.recommendedRamMb, lang)}.`
                  : `Detected ${formatGb(systemInfo.totalRamMb, lang)} total RAM. Recommended: ${formatGb(systemInfo.recommendedRamMb, lang)}.`
                : isRu
                ? "Настрой объём памяти для Minecraft и проверь установленные версии Java."
                : "Configure memory allocation and verify your installed Java runtimes."}
            </p>

            <div className="field" style={{ marginTop: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <label className="field-label" htmlFor="ob-ram-slider">
                  {isRu ? "Выделено RAM" : "Allocated RAM"}
                </label>
                <strong style={{ fontSize: 15, color: "var(--accent)" }}>
                  {formatGb(ramMb, lang)} ({ramMb} MB)
                </strong>
              </div>
              <input
                id="ob-ram-slider"
                type="range"
                min={2048}
                max={maxRamMb}
                step={512}
                value={Math.min(ramMb, maxRamMb)}
                onChange={(e) => setRamMb(Number(e.target.value))}
                style={{ width: "100%", marginTop: 8 }}
              />
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                {[
                  { mb: 2048, label: isRu ? "Лёгкий · 2 ГБ" : "Light · 2 GB" },
                  { mb: 4096, label: isRu ? "С модами · 4 ГБ" : "Modded · 4 GB" },
                  { mb: 6144, label: isRu ? "Комфорт · 6 ГБ" : "Smooth · 6 GB" },
                  { mb: 8192, label: isRu ? "Тяжёлый · 8 ГБ" : "Heavy · 8 GB" },
                ]
                  .filter((p) => p.mb <= maxRamMb)
                  .map((p) => (
                    <button
                      key={p.mb}
                      type="button"
                      className={`chip-btn ${ramMb === p.mb ? "is-active" : ""}`}
                      onClick={() => setRamMb(p.mb)}
                    >
                      {p.label}
                    </button>
                  ))}
              </div>
            </div>

            <div className="field" style={{ marginTop: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className="field-label">
                  {isRu ? `Найденные Java (${detectedJavas.length})` : `Detected Java (${detectedJavas.length})`}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ fontSize: 12, padding: "4px 8px" }}
                  onClick={() => scanJava(true)}
                  disabled={javaScanning}
                >
                  {javaScanning ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
                  {isRu ? "Обновить" : "Rescan"}
                </button>
              </div>

              {javaScanning ? (
                <div className="ob-java-box" style={{ justifyContent: "center" }}>
                  <Loader2 size={16} className="spin" />
                  <span>{isRu ? "Поиск JDK/JRE на компьютере..." : "Scanning JDK/JRE installations..."}</span>
                </div>
              ) : detectedJavas.length === 0 ? (
                <div className="ob-java-box" style={{ flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ fontWeight: 700, color: "#f59e0b" }}>
                    {isRu ? "Java не найдена на этом ПК" : "No Java runtime found"}
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                    {isRu
                      ? "Для Minecraft 1.20.5+ нужна Java 21 (Eclipse Temurin)."
                      : "Minecraft 1.20.5+ requires Java 21 (Eclipse Temurin)."}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: "7px 12px", fontSize: 12.5 }}
                    onClick={() =>
                      openUrl("https://adoptium.net/temurin/releases/?version=21").catch(() => {})
                    }
                  >
                    <Download size={14} />
                    {isRu ? "Скачать Eclipse Temurin 21" : "Download Eclipse Temurin 21"}
                    <ExternalLink size={12} />
                  </button>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 150, overflowY: "auto", marginTop: 6 }}>
                  {detectedJavas.map((j) => {
                    const selected = javaPath === j.path;
                    return (
                      <button
                        key={j.path}
                        type="button"
                        onClick={() => setJavaPath(j.path)}
                        className="ob-java-box"
                        style={{
                          cursor: "pointer",
                          width: "100%",
                          textAlign: "left",
                          justifyContent: "space-between",
                          borderColor: selected ? "var(--accent)" : undefined,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>
                            {j.vendor || "Java"} {j.majorVersion ? `${j.majorVersion}` : ""}{" "}
                            <span className="chip" style={{ fontSize: 10.5, marginLeft: 4 }}>
                              {javaMcRange(j.majorVersion, lang)}
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: 11.5,
                              color: "var(--text-muted)",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {j.path}
                          </div>
                        </div>
                        {selected && <CheckCircle2 size={16} style={{ color: "var(--accent)", flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                </div>
              )}

              <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 12.5, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={autoSelectJava}
                  onChange={(e) => setAutoSelectJava(e.target.checked)}
                />
                {isRu
                  ? "Автоматически подбирать подходящую Java под каждую версию Minecraft"
                  : "Automatically pick the matching Java for each Minecraft version"}
              </label>
            </div>
          </div>
        )}

        {/* Step 3: First Instance Choice */}
        {step === 3 && (
          <div className="onboarding-body">
            <h2 className="ob-title">{isRu ? "Выбери первую сборку" : "Choose Your First Instance"}</h2>
            <p className="ob-subtitle">
              {isRu
                ? "Мы можем сразу создать готовую сборку на свежей версии Minecraft."
                : "We can create a ready-to-play instance on the latest Minecraft release."}
            </p>

            <div className="ob-feature-grid" style={{ marginTop: 16 }}>
              {(
                [
                  {
                    id: "fabric" as LoaderType | null,
                    title: "Cozy Fabric",
                    badge: isRu ? "Рекомендуем" : "Recommended",
                    desc: isRu ? "Лучшая скорость и выбор модов" : "Best FPS and modern mod ecosystem",
                  },
                  {
                    id: "neoforge" as LoaderType | null,
                    title: "NeoForge",
                    badge: isRu ? "Крупные моды" : "Content Mods",
                    desc: isRu ? "Для больших модпаков и техники" : "Great for big content modpacks",
                  },
                  {
                    id: "vanilla" as LoaderType | null,
                    title: "Vanilla",
                    badge: isRu ? "Классика" : "Classic",
                    desc: isRu ? "Чистый оригинальный Minecraft" : "Pure unmodified Minecraft",
                  },
                  {
                    id: null,
                    title: isRu ? "Настрою позже" : "Skip for now",
                    badge: "",
                    desc: isRu ? "Создать сборку вручную на главном экране" : "Create an instance manually later",
                  },
                ]
              ).map((card) => {
                const active = quickCreateLoader === card.id;
                return (
                  <button
                    key={card.title}
                    type="button"
                    className="ob-feature-card"
                    onClick={() => setQuickCreateLoader(card.id)}
                    style={{
                      textAlign: "left",
                      cursor: "pointer",
                      borderColor: active ? "var(--accent)" : undefined,
                      background: active ? "rgba(249, 115, 22, 0.1)" : undefined,
                    }}
                  >
                    <Wand2 size={18} style={{ color: active ? "var(--accent)" : undefined }} />
                    <div>
                      <strong>
                        {card.title}{" "}
                        {card.badge && (
                          <span className="chip" style={{ fontSize: 10, marginLeft: 4 }}>
                            {card.badge}
                          </span>
                        )}
                      </strong>
                      <span>{card.desc}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {quickCreateLoader === "fabric" && (
              <label
                className="ob-java-box"
                style={{ marginTop: 14, cursor: "pointer", justifyContent: "space-between" }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                    {isRu ? "Установить стартовый набор оптимизации" : "Install Performance Starter Pack"}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    Fabric API + Sodium + Lithium + FerriteCore
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={installPerfPack}
                  onChange={(e) => setInstallPerfPack(e.target.checked)}
                />
              </label>
            )}
          </div>
        )}

        {/* Step 4: Ready Summary */}
        {step === 4 && (
          <div className="onboarding-body" style={{ textAlign: "center" }}>
            <div
              className="ob-logo-wrap"
              style={{
                margin: "6px auto 14px",
                background: "linear-gradient(135deg, #10b981, #059669)",
              }}
            >
              <CheckCircle2 size={32} />
            </div>
            <h2 className="ob-title">{isRu ? "Всё готово к запуску!" : "You're All Set!"}</h2>
            <p className="ob-subtitle">
              {isRu
                ? "Проверь итоговые настройки. Их всегда можно изменить в разделе «Настройки»."
                : "Review your setup below. You can change any of these anytime in Settings."}
            </p>

            <div className="ob-summary-grid" style={{ marginTop: 18, textAlign: "left" }}>
              <div className="ob-summary-item">
                <span>{isRu ? "Игрок" : "Player"}</span>
                <strong>{usernameValid ? username.trim() : "Player"}</strong>
              </div>
              <div className="ob-summary-item">
                <span>{isRu ? "Тема / Язык" : "Theme / Lang"}</span>
                <strong>
                  {theme === "dark" ? (isRu ? "Костёр" : "Campfire") : isRu ? "Пергамент" : "Parchment"} ·{" "}
                  {language.toUpperCase()}
                </strong>
              </div>
              <div className="ob-summary-item">
                <span>{isRu ? "Память (RAM)" : "Memory (RAM)"}</span>
                <strong>{formatGb(ramMb, lang)}</strong>
              </div>
              <div className="ob-summary-item">
                <span>Java</span>
                <strong title={javaPath || undefined}>
                  {selectedJavaObj
                    ? `${selectedJavaObj.vendor || "Java"} ${selectedJavaObj.majorVersion ?? ""}`.trim()
                    : javaPath.trim()
                    ? isRu
                      ? "Указан свой путь"
                      : "Custom path"
                    : isRu
                    ? "Не выбрана"
                    : "Not set"}
                </strong>
              </div>
              <div className="ob-summary-item" style={{ gridColumn: "1 / -1" }}>
                <span>{isRu ? "Первая сборка" : "First Instance"}</span>
                <strong>
                  {quickCreateLoader
                    ? `${quickCreateLoader.toUpperCase()}${
                        quickCreateLoader === "fabric" && installPerfPack
                          ? isRu
                            ? " + Набор оптимизации"
                            : " + Performance Pack"
                          : ""
                      }`
                    : isRu
                    ? "Создам позже вручную"
                    : "Will create manually later"}
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* Footer controls */}
        <div className="onboarding-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0 || finishing}
          >
            <ArrowLeft size={15} />
            {isRu ? "Назад" : "Back"}
          </button>

          {step < TOTAL_STEPS - 1 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))}
              disabled={step === 1 && !usernameValid}
            >
              {isRu ? "Далее" : "Next"}
              <ArrowRight size={15} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleComplete}
              disabled={finishing}
            >
              {finishing ? <Loader2 size={15} className="spin" /> : <Flame size={15} />}
              {isRu ? "Разжечь костёр" : "Start Campfire"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
