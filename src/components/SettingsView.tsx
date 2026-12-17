import { memo, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Coffee,
  Download,
  Loader2,
  Monitor,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  XCircle,
} from "lucide-react";
import { api } from "../api";
import type {
  JavaInfo,
  LauncherSettings,
  UpdateInfo,
  UpdateProgress,
} from "../types";
import { RangeSlider, RotaryKnob, ToggleSwitch } from "./Controls";

interface Props {
  settings: LauncherSettings;
  appVersion: string;
  updateInfo: UpdateInfo | null;
  checkingUpdate: boolean;
  installingUpdate: boolean;
  updateProgress: UpdateProgress | null;
  onCheckUpdates: (silent?: boolean) => Promise<void>;
  onInstallUpdate: () => Promise<void>;
  onRerunOnboarding: () => void;
  onSave: (next: LauncherSettings) => Promise<void>;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

const RAM_PRESETS = [2048, 4096, 6144, 8192, 12288];
const RAM_TICKS = [
  { value: 1024, label: "1 ГБ" },
  { value: 4096, label: "4 ГБ" },
  { value: 8192, label: "8 ГБ" },
  { value: 12288, label: "12 ГБ" },
  { value: 16384, label: "16 ГБ" },
];

const RES_PRESETS = [
  { label: "HD 720p", w: 1280, h: 720 },
  { label: "HD+ 900p", w: 1600, h: 900 },
  { label: "Full HD", w: 1920, h: 1080 },
];

const THREAD_TICKS = [
  { value: 4, label: "4" },
  { value: 24, label: "24" },
  { value: 44, label: "44" },
  { value: 64, label: "64" },
];

function javaMcRangeLabel(major?: number | null): string {
  if (!major) return "Любая";
  if (major >= 25) return "MC 26.1+";
  if (major >= 21) return "MC 1.20.5+";
  if (major >= 17) return "MC 1.18–1.20.4";
  if (major === 8) return "MC ≤1.16.5";
  return `Java ${major}`;
}

export const SettingsView = memo(function SettingsView({
  settings,
  appVersion,
  updateInfo,
  checkingUpdate,
  installingUpdate,
  updateProgress,
  onCheckUpdates,
  onInstallUpdate,
  onRerunOnboarding,
  onSave,
  onToast,
}: Props) {
  const [draft, setDraft] = useState<LauncherSettings>(settings);
  const [javaCheck, setJavaCheck] = useState<JavaInfo | null>(null);
  const [detectedJavas, setDetectedJavas] = useState<JavaInfo[]>([]);
  const [scanningJava, setScanningJava] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sync draft when settings change from outside (e.g. sidebar theme toggle or username edit)
  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  // Instant load of detected Javas from backend cache on mount
  useEffect(() => {
    let active = true;
    setScanningJava(true);
    api
      .detectJava(false)
      .then((found) => {
        if (active) setDetectedJavas(found);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setScanningJava(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function applySave(next: LauncherSettings) {
    const sanitized: LauncherSettings = {
      ...next,
      windowWidth: Math.max(
        640,
        Math.min(3840, Math.round(Number(next.windowWidth) || 1280))
      ),
      windowHeight: Math.max(
        480,
        Math.min(2160, Math.round(Number(next.windowHeight) || 720))
      ),
      ramMb: Math.max(1024, Math.min(16384, Math.round(Number(next.ramMb) || 4096))),
      downloadConcurrency: Math.max(
        4,
        Math.min(64, Math.round(Number(next.downloadConcurrency) || 24))
      ),
    };
    setDraft(sanitized);
    setSaving(true);
    try {
      await onSave(sanitized);
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setSaving(false);
    }
  }

  async function handleDetectJava(force = true) {
    setScanningJava(true);
    try {
      const found = await api.detectJava(force);
      setDetectedJavas(found);
      if (found.length === 0) {
        onToast("error", "Установленная Java не найдена автоматически");
      } else {
        setJavaCheck(found[0]);
        if (!draft.javaPath.trim()) {
          await applySave({ ...draft, javaPath: found[0].path });
        }
        onToast("success", `Найдено установок Java: ${found.length}`);
      }
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setScanningJava(false);
    }
  }

  async function handleVerifyJava() {
    try {
      const info = await api.verifyJava(draft.javaPath);
      setJavaCheck(info);
      if (info.valid) {
        await applySave(draft);
        onToast("success", `Java работает: ${info.version}`);
      } else {
        onToast("error", info.version);
      }
    } catch (e) {
      onToast("error", String(e));
    }
  }

  const ramGbStr = (draft.ramMb / 1024).toFixed(1);

  return (
    <div className="view-enter">
      <div className="settings-grid">
        {/* Theme */}
        <div className="setting-card">
          <div>
            <div className="setting-title">Тема оформления</div>
            <div className="setting-desc">
              Мгновенное переключение между уютной тёмной и светлой палитрой
            </div>
          </div>

          <div className="theme-cards">
            <button
              type="button"
              className={`theme-card ${draft.theme === "dark" ? "is-selected" : ""}`}
              onClick={() => applySave({ ...draft, theme: "dark" })}
            >
              <div className="theme-preview dark">
                <div className="theme-preview-side" />
                <div className="theme-preview-main">
                  <div className="theme-preview-bar" />
                  <div className="theme-preview-block" />
                </div>
              </div>
              <div className="row-inline" style={{ fontWeight: 700, fontSize: 13 }}>
                <Moon size={15} />
                Тёмная (Костёр)
              </div>
            </button>

            <button
              type="button"
              className={`theme-card ${draft.theme === "light" ? "is-selected" : ""}`}
              onClick={() => applySave({ ...draft, theme: "light" })}
            >
              <div className="theme-preview light">
                <div className="theme-preview-side" />
                <div className="theme-preview-main">
                  <div className="theme-preview-bar" />
                  <div className="theme-preview-block" />
                </div>
              </div>
              <div className="row-inline" style={{ fontWeight: 700, fontSize: 13 }}>
                <Sun size={15} />
                Светлая (Пергамент)
              </div>
            </button>
          </div>
        </div>

        {/* RAM */}
        <div className="setting-card">
          <div className="setting-header">
            <div>
              <div className="setting-title">Выделенная память (RAM)</div>
              <div className="setting-desc">
                Рекомендуется 4–6 ГБ для сборок с модами Fabric
              </div>
            </div>
            <span className="pill fabric" style={{ fontSize: 12.5, padding: "4px 11px" }}>
              {draft.ramMb} МБ
            </span>
          </div>

          <div className="ram-studio">
            <RotaryKnob
              min={1024}
              max={16384}
              step={512}
              value={draft.ramMb}
              label="Выделенная оперативная память"
              displayValue={ramGbStr}
              unit="ГБ"
              onChange={(val) => setDraft({ ...draft, ramMb: val })}
              onCommit={(val) => applySave({ ...draft, ramMb: val })}
            />

            <div className="ram-slider-col">
              <RangeSlider
                id="ram-slider"
                min={1024}
                max={16384}
                step={512}
                value={draft.ramMb}
                valueText={`${ramGbStr} ГБ`}
                ticks={RAM_TICKS}
                onChange={(val) => setDraft({ ...draft, ramMb: val })}
                onCommit={(val) => applySave({ ...draft, ramMb: val })}
              />

              <div className="row-inline" style={{ flexWrap: "wrap" }}>
                {RAM_PRESETS.map((mb) => (
                  <button
                    key={mb}
                    type="button"
                    className={`btn ${
                      draft.ramMb === mb ? "btn-primary" : "btn-secondary"
                    }`}
                    style={{ padding: "6px 12px", fontSize: 12.5 }}
                    onClick={() => applySave({ ...draft, ramMb: mb })}
                  >
                    {mb / 1024} ГБ
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Game Window Resolution & Fullscreen */}
        <div className="setting-card">
          <div className="setting-header">
            <div>
              <div className="setting-title">Окно игры и экран</div>
              <div className="setting-desc">
                Стартовое разрешение окна Minecraft или полноэкранный режим
              </div>
            </div>
            <div className="row-inline">
              <span style={{ fontSize: 12.5, color: "var(--text-secondary)", fontWeight: 600 }}>
                Полный экран
              </span>
              <ToggleSwitch
                checked={draft.fullscreen}
                label="Запускать на весь экран"
                onChange={(val) => applySave({ ...draft, fullscreen: val })}
              />
            </div>
          </div>

          <div
            className="row-inline"
            style={{
              flexWrap: "wrap",
              opacity: draft.fullscreen ? 0.45 : 1,
              pointerEvents: draft.fullscreen ? "none" : "auto",
              transition: "opacity 0.2s ease",
            }}
          >
            <div className="res-inputs">
              <Monitor size={15} style={{ color: "var(--text-muted)" }} />
              <input
                type="number"
                className="input res-field"
                min={640}
                max={3840}
                value={draft.windowWidth}
                onChange={(e) =>
                  setDraft({ ...draft, windowWidth: Number(e.target.value) })
                }
                onBlur={() => applySave(draft)}
              />
              <span style={{ color: "var(--text-muted)", fontWeight: 700 }}>×</span>
              <input
                type="number"
                className="input res-field"
                min={480}
                max={2160}
                value={draft.windowHeight}
                onChange={(e) =>
                  setDraft({ ...draft, windowHeight: Number(e.target.value) })
                }
                onBlur={() => applySave(draft)}
              />
            </div>

            <div className="row-inline" style={{ flexWrap: "wrap" }}>
              {RES_PRESETS.map((p) => {
                const active =
                  draft.windowWidth === p.w && draft.windowHeight === p.h;
                return (
                  <button
                    key={p.label}
                    type="button"
                    className={`btn ${active ? "btn-primary" : "btn-secondary"}`}
                    style={{ padding: "6px 11px", fontSize: 12 }}
                    onClick={() =>
                      applySave({ ...draft, windowWidth: p.w, windowHeight: p.h })
                    }
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Downloads & JVM */}
        <div className="setting-card">
          <div className="setting-header">
            <div>
              <div className="setting-title">Потоки загрузки</div>
              <div className="setting-desc">
                Количество одновременных скачиваний библиотек и ассетов
              </div>
            </div>
            <span className="pill fabric" style={{ fontSize: 12.5, padding: "4px 11px" }}>
              {draft.downloadConcurrency} потоков
            </span>
          </div>

          <RangeSlider
            id="threads-slider"
            min={4}
            max={64}
            step={4}
            value={draft.downloadConcurrency}
            valueText={`${draft.downloadConcurrency} потоков`}
            ticks={THREAD_TICKS}
            onChange={(val) => setDraft({ ...draft, downloadConcurrency: val })}
            onCommit={(val) => applySave({ ...draft, downloadConcurrency: val })}
          />

          <div className="form-group" style={{ marginTop: 6 }}>
            <label className="form-label">Дополнительные JVM-аргументы</label>
            <input
              className="input"
              value={draft.customJvmArgs}
              onChange={(e) =>
                setDraft({ ...draft, customJvmArgs: e.target.value })
              }
              onBlur={() => applySave(draft)}
              placeholder="Например: -XX:MaxGCPauseMillis=50 -XX:+AlwaysPreTouch"
            />
          </div>
        </div>

        {/* Java Runtime */}
        <div className="setting-card">
          <div className="setting-header">
            <div>
              <div className="setting-title">Java Runtime и автовыбор версий</div>
              <div className="setting-desc">
                Ищет JDK в системе, JAVA_HOME, PATH, Scoop, JetBrains и Minecraft Runtime
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={scanningJava}
              onClick={() => handleDetectJava(true)}
            >
              {scanningJava ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <RefreshCw size={14} />
              )}
              {scanningJava ? "Поиск..." : "Пересканировать"}
            </button>
          </div>

          <div className="java-auto-box">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>
                Умный автовыбор Java при смене версии Minecraft
              </div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                Автоматически подставит Java 21 для 1.20.5+, Java 17 для 1.18–1.20.4 и Java 8 для ≤1.16.5
              </div>
            </div>
            <ToggleSwitch
              checked={draft.autoSelectJava}
              label="Автоматически выбирать Java под версию Minecraft"
              onChange={(val) => applySave({ ...draft, autoSelectJava: val })}
            />
          </div>

          {detectedJavas.length > 0 ? (
            <div className="java-list">
              {detectedJavas.map((j) => {
                const isSelected =
                  draft.javaPath.trim().toLowerCase() === j.path.trim().toLowerCase();
                return (
                  <button
                    key={j.path}
                    type="button"
                    className={`java-item-card ${isSelected ? "is-selected" : ""}`}
                    onClick={() => {
                      setJavaCheck(j);
                      applySave({ ...draft, javaPath: j.path });
                    }}
                  >
                    <div className="java-major-badge">
                      {j.majorVersion ? `J${j.majorVersion}` : <Coffee size={15} />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
                      <div className="row-inline" style={{ gap: 6, flexWrap: "wrap" }}>
                        <span className="java-item-title">
                          {j.vendor || "Java"} {j.majorVersion ?? ""}
                        </span>
                        <span className="pill">{javaMcRangeLabel(j.majorVersion)}</span>
                        {j.source && <span className="pill">{j.source}</span>}
                        {j.arch && <span className="pill">{j.arch}</span>}
                      </div>
                      <div className="java-item-path" title={j.path}>
                        {j.path}
                      </div>
                    </div>
                    {isSelected && (
                      <span className="java-selected-mark" title="Выбрана по умолчанию">
                        <Check size={15} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            !scanningJava && (
              <div className="java-hint-bar is-warn">
                <XCircle size={15} />
                <span>
                  Java не найдена на ПК. Установите Eclipse Temurin 21 (или 17/8 для старых версий) и нажмите «Пересканировать».
                </span>
              </div>
            )
          )}

          <div className="form-group" style={{ marginTop: 4 }}>
            <label className="form-label">Путь к Java по умолчанию (или вручную)</label>
            <div className="row-inline">
              <input
                className="input"
                style={{ flex: 1 }}
                value={draft.javaPath}
                onChange={(e) => setDraft({ ...draft, javaPath: e.target.value })}
                onBlur={() => {
                  if (draft.javaPath !== settings.javaPath) {
                    applySave(draft);
                  }
                }}
                placeholder="C:\Program Files\Eclipse Adoptium\jdk-21\bin\java.exe"
              />
              <button type="button" className="btn btn-secondary" onClick={handleVerifyJava}>
                Проверить
              </button>
            </div>
          </div>

          {javaCheck && (
            <div
              className="row-inline"
              style={{
                fontSize: 12.5,
                fontWeight: 600,
                color: javaCheck.valid ? "var(--success)" : "var(--danger)",
              }}
            >
              {javaCheck.valid ? (
                <CheckCircle2 size={16} />
              ) : (
                <XCircle size={16} />
              )}
              <span>
                {javaCheck.version}
                {javaCheck.majorVersion ? ` (Java ${javaCheck.majorVersion})` : ""}
              </span>
            </div>
          )}
        </div>

        {/* Behavior */}
        <div className="setting-card">
          <div className="setting-header">
            <div>
              <div className="setting-title">Сворачивать после запуска</div>
              <div className="setting-desc">
                Автоматически сворачивает окно лаунчера при старте Minecraft
              </div>
            </div>
            <ToggleSwitch
              checked={draft.closeOnLaunch}
              label="Сворачивать лаунчер после запуска"
              onChange={(val) => applySave({ ...draft, closeOnLaunch: val })}
            />
          </div>

          <div className="setting-divider" />

          <div className="setting-header">
            <div>
              <div className="setting-title">Открывать консоль при запуске</div>
              <div className="setting-desc">
                Переключает на вкладку логов сразу после нажатия «Играть»
              </div>
            </div>
            <ToggleSwitch
              checked={draft.openConsoleOnLaunch}
              label="Открывать консоль при запуске"
              onChange={(val) =>
                applySave({ ...draft, openConsoleOnLaunch: val })
              }
            />
          </div>

          <div className="setting-divider" />

          <div className="setting-header">
            <div>
              <div className="setting-title">Мастер первоначальной настройки</div>
              <div className="setting-desc">
                Открыть экран приветствия и быстрой конфигурации заново
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onRerunOnboarding}
            >
              <Sparkles size={14} />
              Запустить
            </button>
          </div>
        </div>

        {/* Updates */}
        <div className="setting-card">
          <div className="setting-header">
            <div>
              <div className="setting-title">Обновления лаунчера</div>
              <div className="setting-desc">
                Автоматическая загрузка и установка новых версий с GitHub без
                ручного скачивания .exe
              </div>
            </div>
            <span
              className="pill fabric"
              style={{ fontSize: 12.5, padding: "4px 11px" }}
            >
              v{appVersion}
            </span>
          </div>

          <div className="row-inline" style={{ flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={checkingUpdate || installingUpdate}
              onClick={() => onCheckUpdates(false)}
            >
              {checkingUpdate ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <RefreshCw size={14} />
              )}
              {checkingUpdate ? "Проверка..." : "Проверить обновления"}
            </button>

            {updateInfo?.hasUpdate &&
              updateInfo.downloadUrl &&
              updateInfo.assetName && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={installingUpdate}
                  onClick={onInstallUpdate}
                >
                  {installingUpdate ? (
                    <Loader2 size={14} className="spin" />
                  ) : (
                    <Download size={14} />
                  )}
                  {installingUpdate
                    ? `Обновление ${Math.round(updateProgress?.percent ?? 0)}%`
                    : `Обновить до v${updateInfo.latestVersion}`}
                </button>
              )}

            {updateInfo && !updateInfo.hasUpdate && (
              <span
                className="row-inline"
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: "var(--success)",
                }}
              >
                <CheckCircle2 size={15} />
                Установлена последняя версия
              </span>
            )}
          </div>

          {installingUpdate && (
            <div className="update-progress-wrap" style={{ marginTop: 4 }}>
              <progress
                className="cf-progress cf-progress-compact"
                max={100}
                value={
                  updateProgress && updateProgress.totalBytes > 0
                    ? updateProgress.percent
                    : undefined
                }
              />
              <div className="update-progress-meta">
                <span>{updateProgress?.stage ?? "Скачивание..."}</span>
                <span>
                  {updateProgress && updateProgress.totalBytes > 0
                    ? `${Math.round(updateProgress.percent)}%`
                    : "..."}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Data Directory */}
        <div className="setting-card">
          <div>
            <div className="setting-title">Папка данных лаунчера</div>
            <div className="setting-desc">
              Здесь хранятся версии Minecraft, библиотеки, ассеты и твои сборки
            </div>
          </div>
          <input
            className="input"
            value={draft.dataDir}
            onChange={(e) => setDraft({ ...draft, dataDir: e.target.value })}
            onBlur={() => applySave(draft)}
          />
          {saving && (
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Сохранение...
            </span>
          )}
        </div>
      </div>
    </div>
  );
});
