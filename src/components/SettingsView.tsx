import { memo, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Coffee,
  Download,
  Globe,
  Loader2,
  Lock,
  Monitor,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  XCircle,
} from "lucide-react";
import { api } from "../api";
import { useI18n } from "../i18n";
import type {
  JavaInfo,
  LauncherSettings,
  ModAuditReport,
  SecurityStatus,
  UpdateInfo,
  UpdateProgress,
} from "../types";
import { RangeSlider, RotaryKnob, ToggleSwitch } from "./Controls";

interface Props {
  settings: LauncherSettings;
  appVersion: string;
  activeProfileId: string | null;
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
  activeProfileId,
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
  const { lang, t } = useI18n();
  const [draft, setDraft] = useState<LauncherSettings>(settings);
  const [javaCheck, setJavaCheck] = useState<JavaInfo | null>(null);
  const [detectedJavas, setDetectedJavas] = useState<JavaInfo[]>([]);
  const [scanningJava, setScanningJava] = useState(false);
  const [securityStatus, setSecurityStatus] = useState<SecurityStatus | null>(null);
  const [auditingMods, setAuditingMods] = useState(false);
  const [auditReport, setAuditReport] = useState<ModAuditReport | null>(null);
  const [saving, setSaving] = useState(false);

  // Sync draft when settings change from outside (e.g. sidebar theme toggle or username edit)
  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  // Load cached Javas once on mount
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

  // Refresh security status when strictHashVerification changes
  useEffect(() => {
    let active = true;
    api
      .getSecurityStatus()
      .then((st) => {
        if (active) setSecurityStatus(st);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [settings.strictHashVerification]);

  async function handleAuditMods() {
    if (!activeProfileId) {
      onToast(
        "info",
        lang === "ru"
          ? "Сначала создай или выбери сборку"
          : "Create or select an instance first"
      );
      return;
    }
    setAuditingMods(true);
    try {
      const report = await api.auditProfileMods(activeProfileId);
      setAuditReport(report);
      if (report.tampered > 0) {
        onToast(
          "error",
          lang === "ru"
            ? `Обнаружено изменённых модов: ${report.tampered}`
            : `Detected tampered mods: ${report.tampered}`
        );
      } else {
        onToast(
          "success",
          lang === "ru"
            ? `Аудит завершён: проверено ${report.total} модов`
            : `Audit complete: scanned ${report.total} mods`
        );
      }
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setAuditingMods(false);
    }
  }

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
        onToast(
          "error",
          lang === "ru"
            ? "Установленная Java не найдена автоматически"
            : "No Java installation detected automatically"
        );
      } else {
        setJavaCheck(found[0]);
        if (!draft.javaPath.trim()) {
          await applySave({ ...draft, javaPath: found[0].path });
        }
        onToast(
          "success",
          lang === "ru"
            ? `Найдено установок Java: ${found.length}`
            : `Detected Java installations: ${found.length}`
        );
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
        onToast(
          "success",
          lang === "ru" ? `Java работает: ${info.version}` : `Java OK: ${info.version}`
        );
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
        {/* Security Center (v1.4.0) */}
        <div className="setting-card security-card">
          <div className="setting-header">
            <div className="row-inline" style={{ gap: 10 }}>
              <div className="security-shield-icon">
                <ShieldCheck size={20} />
              </div>
              <div>
                <div className="setting-title">{t("settings.security.title")}</div>
                <div className="setting-desc">{t("settings.security.desc")}</div>
              </div>
            </div>
            <span className="security-score-pill">
              <Lock size={12} />
              {securityStatus ? `${securityStatus.score}/100` : "100/100"} ·{" "}
              {t("settings.security.shieldActive")}
            </span>
          </div>

          <div className="security-badges-grid">
            <span className="sec-badge is-on">✓ SHA-1 / SHA-512 / SHA-256</span>
            <span className="sec-badge is-on">✓ Strict CSP</span>
            <span className="sec-badge is-on">
              ✓ HTTPS Allowlist ({securityStatus?.trustedDomainsCount ?? 17})
            </span>
            <span className="sec-badge is-on">✓ Zip Slip & Bomb Guard</span>
            <span className="sec-badge is-on">✓ JVM Arg Sanitizer</span>
            <span className="sec-badge is-on">✓ Java Binary Guard</span>
          </div>

          <div className="setting-header" style={{ marginTop: 2 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>
                {t("settings.security.strictHash")}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                {t("settings.security.strictHashDesc")}
              </div>
            </div>
            <ToggleSwitch
              checked={draft.strictHashVerification}
              label={t("settings.security.strictHash")}
              onChange={(val) => applySave({ ...draft, strictHashVerification: val })}
            />
          </div>

          <div className="row-inline" style={{ flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={auditingMods || !activeProfileId}
              onClick={handleAuditMods}
            >
              {auditingMods ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <ShieldCheck size={14} />
              )}
              {auditingMods
                ? t("settings.security.auditing")
                : t("settings.security.auditBtn")}
            </button>

            {auditReport && (
              <div className="row-inline" style={{ gap: 6, fontSize: 12 }}>
                <span className="java-compat-pill is-ok">
                  <CheckCircle2 size={12} /> {auditReport.verified}{" "}
                  {lang === "ru" ? "проверено" : "verified"}
                </span>
                {auditReport.unverified > 0 && (
                  <span className="java-compat-pill is-neutral">
                    {auditReport.unverified}{" "}
                    {lang === "ru" ? "ручных" : "manual"}
                  </span>
                )}
                {auditReport.tampered > 0 && (
                  <span className="java-compat-pill is-warn">
                    <AlertTriangle size={12} /> {auditReport.tampered}{" "}
                    {lang === "ru" ? "изменено!" : "tampered!"}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Language */}
        <div className="setting-card">
          <div className="setting-header">
            <div className="row-inline" style={{ gap: 10 }}>
              <Globe size={18} style={{ color: "var(--accent)" }} />
              <div>
                <div className="setting-title">{t("settings.lang.title")}</div>
                <div className="setting-desc">{t("settings.lang.desc")}</div>
              </div>
            </div>
          </div>

          <div className="segmented" style={{ width: "100%" }}>
            {(
              [
                { id: "auto", label: t("settings.lang.auto") },
                { id: "en", label: t("settings.lang.en") },
                { id: "ru", label: t("settings.lang.ru") },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                style={{ flex: 1 }}
                className={`segmented-btn ${
                  (draft.language || "auto") === opt.id ? "active" : ""
                }`}
                onClick={() => applySave({ ...draft, language: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Theme */}
        <div className="setting-card">
          <div>
            <div className="setting-title">{t("settings.theme.title")}</div>
            <div className="setting-desc">{t("settings.theme.desc")}</div>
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
                {t("settings.theme.dark")}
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
                {t("settings.theme.light")}
              </div>
            </button>
          </div>
        </div>

        {/* RAM */}
        <div className="setting-card">
          <div className="setting-header">
            <div>
              <div className="setting-title">{t("settings.ram.title")}</div>
              <div className="setting-desc">{t("settings.ram.desc")}</div>
            </div>
            <span className="pill fabric" style={{ fontSize: 12.5, padding: "4px 11px" }}>
              {draft.ramMb} {t("common.mb")}
            </span>
          </div>

          <div className="ram-studio">
            <RotaryKnob
              min={1024}
              max={16384}
              step={512}
              value={draft.ramMb}
              label={t("settings.ram.title")}
              displayValue={ramGbStr}
              unit={t("common.gb")}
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
                valueText={`${ramGbStr} ${t("common.gb")}`}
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
                    {mb / 1024} {t("common.gb")}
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
              <div className="setting-title">{t("settings.window.title")}</div>
              <div className="setting-desc">{t("settings.window.desc")}</div>
            </div>
            <div className="row-inline">
              <span style={{ fontSize: 12.5, color: "var(--text-secondary)", fontWeight: 600 }}>
                {t("settings.window.fullscreen")}
              </span>
              <ToggleSwitch
                checked={draft.fullscreen}
                label={t("settings.window.fullscreen")}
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
              <div className="setting-title">{t("settings.downloads.title")}</div>
              <div className="setting-desc">{t("settings.downloads.desc")}</div>
            </div>
            <span className="pill fabric" style={{ fontSize: 12.5, padding: "4px 11px" }}>
              {draft.downloadConcurrency} {t("common.threads")}
            </span>
          </div>

          <RangeSlider
            id="threads-slider"
            min={4}
            max={64}
            step={4}
            value={draft.downloadConcurrency}
            valueText={`${draft.downloadConcurrency} ${t("common.threads")}`}
            ticks={THREAD_TICKS}
            onChange={(val) => setDraft({ ...draft, downloadConcurrency: val })}
            onCommit={(val) => applySave({ ...draft, downloadConcurrency: val })}
          />

          <div className="form-group" style={{ marginTop: 6 }}>
            <label className="form-label">{t("settings.downloads.jvmArgs")}</label>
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
              <div className="setting-title">{t("settings.java.title")}</div>
              <div className="setting-desc">{t("settings.java.desc")}</div>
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
              {scanningJava ? t("common.scanning") : t("common.rescan")}
            </button>
          </div>

          <div className="java-auto-box">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>
                {t("settings.java.autoTitle")}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                {t("settings.java.autoDesc")}
              </div>
            </div>
            <ToggleSwitch
              checked={draft.autoSelectJava}
              label={t("settings.java.autoTitle")}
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
                <span>{t("settings.java.notFound")}</span>
              </div>
            )
          )}

          <div className="form-group" style={{ marginTop: 4 }}>
            <label className="form-label">{t("settings.java.manualLabel")}</label>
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
                {t("common.verify")}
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
              <div className="setting-title">{t("settings.behavior.minimize")}</div>
              <div className="setting-desc">{t("settings.behavior.minimizeDesc")}</div>
            </div>
            <ToggleSwitch
              checked={draft.closeOnLaunch}
              label={t("settings.behavior.minimize")}
              onChange={(val) => applySave({ ...draft, closeOnLaunch: val })}
            />
          </div>

          <div className="setting-divider" />

          <div className="setting-header">
            <div>
              <div className="setting-title">{t("settings.behavior.console")}</div>
              <div className="setting-desc">{t("settings.behavior.consoleDesc")}</div>
            </div>
            <ToggleSwitch
              checked={draft.openConsoleOnLaunch}
              label={t("settings.behavior.console")}
              onChange={(val) =>
                applySave({ ...draft, openConsoleOnLaunch: val })
              }
            />
          </div>

          <div className="setting-divider" />

          <div className="setting-header">
            <div>
              <div className="setting-title">{t("settings.behavior.onboarding")}</div>
              <div className="setting-desc">{t("settings.behavior.onboardingDesc")}</div>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onRerunOnboarding}
            >
              <Sparkles size={14} />
              {t("settings.behavior.run")}
            </button>
          </div>
        </div>

        {/* Updates */}
        <div className="setting-card">
          <div className="setting-header">
            <div>
              <div className="setting-title">{t("settings.updates.title")}</div>
              <div className="setting-desc">{t("settings.updates.desc")}</div>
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
              {checkingUpdate ? t("settings.updates.checking") : t("settings.updates.check")}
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
                    ? `${Math.round(updateProgress?.percent ?? 0)}%`
                    : `${t("settings.updates.updateTo")} v${updateInfo.latestVersion}`}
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
                {t("settings.updates.upToDate")}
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
                <span>{updateProgress?.stage ?? t("common.downloading")}</span>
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
            <div className="setting-title">{t("settings.dataDir.title")}</div>
            <div className="setting-desc">{t("settings.dataDir.desc")}</div>
          </div>
          <input
            className="input"
            value={draft.dataDir}
            onChange={(e) => setDraft({ ...draft, dataDir: e.target.value })}
            onBlur={() => applySave(draft)}
          />
          {saving && (
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {t("common.saving")}
            </span>
          )}
        </div>
      </div>
    </div>
  );
});
