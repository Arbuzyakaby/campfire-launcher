import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  Flame,
  Loader2,
  Moon,
  Package,
  RefreshCw,
  Rocket,
  Sparkles,
  Sun,
  User,
  XCircle,
} from "lucide-react";
import { api } from "../api";
import type { JavaInfo, LauncherSettings } from "../types";
import { RangeSlider, ToggleSwitch } from "./Controls";

interface Props {
  settings: LauncherSettings;
  appVersion: string;
  hasProfiles: boolean;
  onPreviewTheme: (theme: "dark" | "light") => void;
  onComplete: (
    nextSettings: LauncherSettings,
    quickCreateFabric: boolean
  ) => Promise<void>;
}

const TOTAL_STEPS = 4;
const RAM_PRESETS = [2048, 4096, 6144, 8192];
const RAM_TICKS = [
  { value: 1024, label: "1 ГБ" },
  { value: 4096, label: "4 ГБ" },
  { value: 8192, label: "8 ГБ" },
  { value: 12288, label: "12 ГБ" },
  { value: 16384, label: "16 ГБ" },
];

export function OnboardingWizard({
  settings,
  appVersion,
  hasProfiles,
  onPreviewTheme,
  onComplete,
}: Props) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"next" | "prev">("next");
  const [exiting, setExiting] = useState(false);

  const [username, setUsername] = useState(
    settings.username && settings.username !== "Player" ? settings.username : ""
  );
  const [theme, setTheme] = useState<"dark" | "light">(settings.theme);
  const [ramMb, setRamMb] = useState<number>(settings.ramMb || 4096);
  const [javaPath, setJavaPath] = useState<string>(settings.javaPath || "");
  const [detectedJavas, setDetectedJavas] = useState<JavaInfo[]>([]);
  const [scanningJava, setScanningJava] = useState(false);
  const [javaScanned, setJavaScanned] = useState(false);
  const [quickCreateFabric, setQuickCreateFabric] = useState(!hasProfiles);
  const [finishing, setFinishing] = useState(false);

  // Auto-detect Java when user reaches step 2 (Performance & Java)
  useEffect(() => {
    if (step !== 2 || javaScanned) return;
    let active = true;
    setScanningJava(true);
    api
      .detectJava()
      .then((found) => {
        if (!active) return;
        setDetectedJavas(found);
        if (found.length > 0 && (!javaPath || javaPath === "java")) {
          setJavaPath(found[0].path);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) {
          setScanningJava(false);
          setJavaScanned(true);
        }
      });
    return () => {
      active = false;
    };
  }, [step, javaScanned, javaPath]);

  function handleSelectTheme(next: "dark" | "light") {
    setTheme(next);
    onPreviewTheme(next);
  }

  function goNext() {
    if (step < TOTAL_STEPS - 1) {
      setDir("next");
      setStep((s) => s + 1);
    }
  }

  function goPrev() {
    if (step > 0) {
      setDir("prev");
      setStep((s) => s - 1);
    }
  }

  async function handleRescanJava() {
    setScanningJava(true);
    try {
      const found = await api.detectJava(true);
      setDetectedJavas(found);
      if (found.length > 0) {
        setJavaPath(found[0].path);
      }
    } catch {
      // ignore
    } finally {
      setScanningJava(false);
      setJavaScanned(true);
    }
  }

  async function handleFinish(skipQuickCreate = false) {
    if (finishing) return;
    setFinishing(true);
    setExiting(true);
    const cleanName = username.trim() || settings.username || "Player";
    const nextSettings: LauncherSettings = {
      ...settings,
      username: cleanName,
      theme,
      ramMb,
      javaPath: javaPath.trim() || settings.javaPath || "java",
      onboardingCompleted: true,
    };

    // Wait briefly for the smooth exit animation
    await new Promise((r) => window.setTimeout(r, 260));
    try {
      await onComplete(
        nextSettings,
        !skipQuickCreate && !hasProfiles && quickCreateFabric
      );
    } catch {
      setExiting(false);
      setFinishing(false);
    }
  }

  const displayNick = username.trim() || "Player";
  const ramGbStr = (ramMb / 1024).toFixed(1);
  const selectedJavaInfo = detectedJavas.find((j) => j.path === javaPath) ?? detectedJavas[0] ?? null;

  return (
    <div
      className={`onboarding-overlay ${exiting ? "is-exiting" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Первоначальная настройка Campfire Launcher"
    >
      {/* Animated Ambient Campfire Backdrop */}
      <div className="onboarding-backdrop" aria-hidden="true">
        <div className="ob-orb ob-orb-1" />
        <div className="ob-orb ob-orb-2" />
        <div className="ob-orb ob-orb-3" />
        <span className="ob-ember oe1" />
        <span className="ob-ember oe2" />
        <span className="ob-ember oe3" />
        <span className="ob-ember oe4" />
        <span className="ob-ember oe5" />
        <span className="ob-ember oe6" />
      </div>

      <div className="onboarding-card">
        {/* Top bar: Step progress + Skip */}
        <div className="ob-topbar">
          <div className="ob-steps-dots" aria-label={`Шаг ${step + 1} из ${TOTAL_STEPS}`}>
            {Array.from({ length: TOTAL_STEPS }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                className={`ob-step-dot ${
                  idx === step ? "is-active" : idx < step ? "is-done" : ""
                }`}
                onClick={() => {
                  if (idx < step) {
                    setDir("prev");
                    setStep(idx);
                  }
                }}
                disabled={idx > step}
                aria-label={`Шаг ${idx + 1}`}
              />
            ))}
          </div>

          <button
            type="button"
            className="btn btn-ghost ob-skip-btn"
            disabled={finishing}
            onClick={() => handleFinish(true)}
          >
            Пропустить
          </button>
        </div>

        {/* Animated Step Stage */}
        <div className="ob-stage">
          <div
            key={step}
            className={`ob-step-panel ${
              dir === "next" ? "slide-from-right" : "slide-from-left"
            }`}
          >
            {/* STEP 0: WELCOME */}
            {step === 0 && (
              <div className="ob-welcome">
                <div className="ob-logo-wrap">
                  <div className="ob-logo-ring ob-ring-1" />
                  <div className="ob-logo-ring ob-ring-2" />
                  <div className="ob-logo-core">
                    <Flame size={38} />
                  </div>
                </div>

                <div className="ob-version-chip">
                  <Sparkles size={12} />
                  Campfire Launcher v{appVersion}
                </div>

                <h1 className="ob-title">Добро пожаловать к костру</h1>
                <p className="ob-subtitle">
                  Уютный и лёгкий Minecraft-лаунчер. Давай за пару шагов
                  настроим ник, тему, память и Java — и можно сразу в игру.
                </p>

                <div className="ob-features">
                  <div className="ob-feature-card" style={{ animationDelay: "80ms" }}>
                    <div className="ob-feature-icon orange">
                      <Package size={18} />
                    </div>
                    <div>
                      <div className="ob-feature-title">Моды в 1 клик</div>
                      <div className="ob-feature-desc">
                        Каталог Modrinth с автоустановкой зависимостей
                      </div>
                    </div>
                  </div>

                  <div className="ob-feature-card" style={{ animationDelay: "160ms" }}>
                    <div className="ob-feature-icon green">
                      <Rocket size={18} />
                    </div>
                    <div>
                      <div className="ob-feature-title">Fabric и NeoForge</div>
                      <div className="ob-feature-desc">
                        Изолированные сборки с понятными папками
                      </div>
                    </div>
                  </div>

                  <div className="ob-feature-card" style={{ animationDelay: "240ms" }}>
                    <div className="ob-feature-icon gold">
                      <RefreshCw size={18} />
                    </div>
                    <div>
                      <div className="ob-feature-title">Автообновления</div>
                      <div className="ob-feature-desc">
                        Новые версии ставятся прямо внутри лаунчера
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 1: IDENTITY & THEME */}
            {step === 1 && (
              <div className="ob-form-step">
                <div className="ob-step-head">
                  <span className="ob-step-badge">Шаг 2 из 4</span>
                  <h2 className="ob-step-title">Твой профиль и стиль</h2>
                  <p className="ob-step-desc">
                    Укажи игровой никнейм и выбери палитру — переключение
                    работает мгновенно.
                  </p>
                </div>

                <div className="ob-player-preview">
                  <div className="ob-avatar-lg">
                    {displayNick.slice(0, 1).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <label className="form-label" htmlFor="ob-nick-input">
                      Игровой ник (офлайн-аккаунт)
                    </label>
                    <div className="ob-input-wrap">
                      <User size={15} className="ob-input-icon" />
                      <input
                        id="ob-nick-input"
                        className="input ob-nick-input"
                        maxLength={16}
                        placeholder="Например: Steve или Alex"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        autoFocus
                      />
                    </div>
                  </div>
                </div>

                <div className="form-group">
                  <span className="form-label">Тема оформления</span>
                  <div className="theme-cards">
                    <button
                      type="button"
                      className={`theme-card ${
                        theme === "dark" ? "is-selected" : ""
                      }`}
                      onClick={() => handleSelectTheme("dark")}
                    >
                      <div className="theme-preview dark">
                        <div className="theme-preview-side" />
                        <div className="theme-preview-main">
                          <div className="theme-preview-bar" />
                          <div className="theme-preview-block" />
                        </div>
                      </div>
                      <div
                        className="row-inline"
                        style={{ fontWeight: 700, fontSize: 13 }}
                      >
                        <Moon size={15} />
                        Тёмная (Костёр)
                      </div>
                    </button>

                    <button
                      type="button"
                      className={`theme-card ${
                        theme === "light" ? "is-selected" : ""
                      }`}
                      onClick={() => handleSelectTheme("light")}
                    >
                      <div className="theme-preview light">
                        <div className="theme-preview-side" />
                        <div className="theme-preview-main">
                          <div className="theme-preview-bar" />
                          <div className="theme-preview-block" />
                        </div>
                      </div>
                      <div
                        className="row-inline"
                        style={{ fontWeight: 700, fontSize: 13 }}
                      >
                        <Sun size={15} />
                        Светлая (Пергамент)
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: RAM & JAVA */}
            {step === 2 && (
              <div className="ob-form-step">
                <div className="ob-step-head">
                  <span className="ob-step-badge">Шаг 3 из 4</span>
                  <h2 className="ob-step-title">Память и Java Runtime</h2>
                  <p className="ob-step-desc">
                    Выдели оперативную память для Minecraft — для сборок с
                    модами обычно хватает 4–6 ГБ.
                  </p>
                </div>

                <div className="ob-ram-box">
                  <div className="setting-header">
                    <div className="row-inline">
                      <Cpu size={16} style={{ color: "var(--accent)" }} />
                      <span style={{ fontWeight: 700, fontSize: 14 }}>
                        Оперативная память (RAM)
                      </span>
                    </div>
                    <span
                      className="pill fabric"
                      style={{ fontSize: 13, padding: "4px 12px" }}
                    >
                      {ramGbStr} ГБ ({ramMb} МБ)
                    </span>
                  </div>

                  <RangeSlider
                    id="ob-ram-slider"
                    min={1024}
                    max={16384}
                    step={512}
                    value={ramMb}
                    valueText={`${ramGbStr} ГБ`}
                    ticks={RAM_TICKS}
                    onChange={setRamMb}
                    onCommit={setRamMb}
                  />

                  <div className="row-inline" style={{ flexWrap: "wrap" }}>
                    {RAM_PRESETS.map((mb) => (
                      <button
                        key={mb}
                        type="button"
                        className={`btn ${
                          ramMb === mb ? "btn-primary" : "btn-secondary"
                        }`}
                        style={{ padding: "6px 12px", fontSize: 12.5 }}
                        onClick={() => setRamMb(mb)}
                      >
                        {mb / 1024} ГБ
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ob-java-box">
                  <div className="setting-header">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                        Обнаружение Java
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-secondary)",
                          marginTop: 2,
                        }}
                      >
                        Для Minecraft 1.20.5+ нужна Java 21
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: "6px 11px", fontSize: 12 }}
                      disabled={scanningJava}
                      onClick={handleRescanJava}
                    >
                      {scanningJava ? (
                        <Loader2 size={13} className="spin" />
                      ) : (
                        <RefreshCw size={13} />
                      )}
                      {scanningJava ? "Поиск..." : "Найти снова"}
                    </button>
                  </div>

                  {scanningJava ? (
                    <div
                      className="row-inline"
                      style={{
                        fontSize: 12.5,
                        color: "var(--text-secondary)",
                      }}
                    >
                      <Loader2 size={14} className="spin" />
                      Ищем установленные версии Java на ПК...
                    </div>
                  ) : selectedJavaInfo ? (
                    <div
                      className="row-inline"
                      style={{
                        fontSize: 12.5,
                        fontWeight: 600,
                        color: "var(--success)",
                      }}
                    >
                      <CheckCircle2 size={15} />
                      <span>Найдена: {selectedJavaInfo.version}</span>
                    </div>
                  ) : (
                    <div
                      className="row-inline"
                      style={{
                        fontSize: 12.5,
                        fontWeight: 600,
                        color: "var(--warn)",
                      }}
                    >
                      <XCircle size={15} />
                      <span>
                        Java не найдена автоматически — путь можно указать позже
                        в Настройках.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 3: READY */}
            {step === 3 && (
              <div className="ob-ready">
                <div className="ob-ready-badge">
                  <Check size={34} strokeWidth={3} />
                </div>

                <h2 className="ob-title" style={{ fontSize: 26 }}>
                  Всё готово, {displayNick}!
                </h2>
                <p className="ob-subtitle">
                  Настройки сохранены. Ты всегда сможешь изменить любой параметр
                  во вкладке «Настройки».
                </p>

                <div className="ob-summary-grid">
                  <div className="ob-summary-item">
                    <span className="ob-summary-label">Никнейм</span>
                    <span className="ob-summary-val">{displayNick}</span>
                  </div>
                  <div className="ob-summary-item">
                    <span className="ob-summary-label">Тема</span>
                    <span className="ob-summary-val">
                      {theme === "dark" ? "Тёмная (Костёр)" : "Светлая (Пергамент)"}
                    </span>
                  </div>
                  <div className="ob-summary-item">
                    <span className="ob-summary-label">Память RAM</span>
                    <span className="ob-summary-val">{ramGbStr} ГБ</span>
                  </div>
                  <div className="ob-summary-item">
                    <span className="ob-summary-label">Java</span>
                    <span className="ob-summary-val">
                      {selectedJavaInfo ? selectedJavaInfo.version : "По умолчанию"}
                    </span>
                  </div>
                </div>

                {!hasProfiles && (
                  <div className="ob-quick-toggle">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                        Создать сборку Fabric автоматически
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-secondary)",
                          marginTop: 2,
                        }}
                      >
                        Подготовит последнюю версию Minecraft с поддержкой модов
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={quickCreateFabric}
                      label="Создать сборку Fabric автоматически"
                      onChange={setQuickCreateFabric}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="ob-footer">
          {step > 0 ? (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={finishing}
              onClick={goPrev}
            >
              <ArrowLeft size={15} />
              Назад
            </button>
          ) : (
            <div />
          )}

          {step < TOTAL_STEPS - 1 ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={goNext}
            >
              {step === 0 ? "Начать настройку" : "Далее"}
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={finishing}
              onClick={() => handleFinish(false)}
            >
              {finishing ? (
                <Loader2 size={16} className="spin" />
              ) : (
                <Flame size={16} />
              )}
              {finishing ? "Запуск..." : "Войти в лаунчер"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
