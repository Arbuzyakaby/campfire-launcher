import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  Compass,
  Cpu,
  Flame,
  Layers,
  Loader2,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../api";
import { useI18n } from "../i18n";
import type {
  JavaInfo,
  JavaRecommendation,
  LoaderType,
  McVersionSummary,
  Profile,
} from "../types";
import { ToggleSwitch } from "./Controls";

const COLORS = [
  "#f97316",
  "#ef4444",
  "#eab308",
  "#22c55e",
  "#06b6d4",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
];

const POPULAR_VERSIONS = ["1.21.4", "1.21.1", "1.20.4", "1.20.1", "1.19.2", "1.16.5", "1.12.2"];
const RAM_OPTIONS: Array<{ label: string; value: number | null }> = [
  { label: "По умолчанию", value: null },
  { label: "2 ГБ", value: 2048 },
  { label: "4 ГБ", value: 4096 },
  { label: "6 ГБ", value: 6144 },
  { label: "8 ГБ", value: 8192 },
  { label: "12 ГБ", value: 12288 },
];

const LOADER_CARDS: Array<{
  id: LoaderType;
  title: string;
  desc: string;
  badge: string;
}> = [
  {
    id: "fabric",
    title: "Fabric",
    desc: "Лёгкий, быстрый, максимум современных модов",
    badge: "Рекомендуем",
  },
  {
    id: "neoforge",
    title: "NeoForge",
    desc: "Мощная платформа для крупных модпаков (1.20.2+)",
    badge: "Модпаки",
  },
  {
    id: "vanilla",
    title: "Vanilla",
    desc: "Чистый официальный Minecraft без загрузчиков",
    badge: "Классика",
  },
];

interface Props {
  defaultRamMb: number;
  onClose: () => void;
  onCreated: (profile: Profile) => void;
  onError: (msg: string) => void;
}

export function CreateProfileModal({
  defaultRamMb,
  onClose,
  onCreated,
  onError,
}: Props) {
  const { lang, t } = useI18n();
  const [name, setName] = useState("");
  const [loader, setLoader] = useState<LoaderType>("fabric");
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [versionQuery, setVersionQuery] = useState("");
  const [versions, setVersions] = useState<McVersionSummary[]>([]);
  const [mcVersion, setMcVersion] = useState("");
  const [loaderVersions, setLoaderVersions] = useState<string[]>([]);
  const [loaderVersion, setLoaderVersion] = useState<string>("");
  const [iconColor, setIconColor] = useState(COLORS[0]);
  const [loadingVersions, setLoadingVersions] = useState(true);
  const [loadingLoader, setLoadingLoader] = useState(false);
  const [creating, setCreating] = useState(false);

  // Java & Advanced options
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customRamMb, setCustomRamMb] = useState<number | null>(null);
  const [customJavaPath, setCustomJavaPath] = useState<string>("");
  const [detectedJavas, setDetectedJavas] = useState<JavaInfo[]>([]);
  const [javaRec, setJavaRec] = useState<JavaRecommendation | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.getMcVersions(), api.detectJava(false).catch(() => [] as JavaInfo[])])
      .then(([list, javas]) => {
        if (!active) return;
        setVersions(list);
        setDetectedJavas(javas);
        const firstRelease = list.find((v) => v.versionType === "release");
        if (firstRelease) {
          setMcVersion(firstRelease.id);
        } else if (list[0]) {
          setMcVersion(list[0].id);
        }
      })
      .catch((e) => {
        if (active) onError(String(e));
      })
      .finally(() => {
        if (active) setLoadingVersions(false);
      });
    return () => {
      active = false;
    };
  }, [onError]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !creating) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Update Java recommendation live whenever MC version changes
  useEffect(() => {
    if (!mcVersion) {
      setJavaRec(null);
      return;
    }
    let active = true;
    api
      .recommendJavaForVersion(mcVersion)
      .then((rec) => {
        if (active) setJavaRec(rec);
      })
      .catch(() => {
        if (active) setJavaRec(null);
      });
    return () => {
      active = false;
    };
  }, [mcVersion]);

  useEffect(() => {
    if (loader === "vanilla" || !mcVersion) {
      setLoaderVersions([]);
      setLoaderVersion("");
      return;
    }
    let active = true;
    setLoadingLoader(true);
    const fetcher =
      loader === "neoforge"
        ? api.getNeoforgeLoaders(mcVersion)
        : api.getFabricLoaders(mcVersion);
    fetcher
      .then((list) => {
        if (!active) return;
        setLoaderVersions(list);
        setLoaderVersion(list[0] ?? "");
      })
      .catch(() => {
        if (!active) return;
        setLoaderVersions([]);
        setLoaderVersion("");
      })
      .finally(() => {
        if (active) setLoadingLoader(false);
      });
    return () => {
      active = false;
    };
  }, [loader, mcVersion]);

  const latestReleaseId = useMemo(
    () => versions.find((v) => v.versionType === "release")?.id ?? versions[0]?.id ?? "",
    [versions]
  );

  const availablePopular = useMemo(() => {
    const idSet = new Set(versions.map((v) => v.id));
    const list: string[] = [];
    if (latestReleaseId) list.push(latestReleaseId);
    for (const v of POPULAR_VERSIONS) {
      if (idSet.has(v) && !list.includes(v)) {
        list.push(v);
      }
    }
    return list.slice(0, 6);
  }, [versions, latestReleaseId]);

  const filteredVersions = useMemo(() => {
    const base = showSnapshots
      ? versions
      : versions.filter((v) => v.versionType === "release");
    const q = versionQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((v) => v.id.toLowerCase().includes(q));
  }, [showSnapshots, versions, versionQuery]);

  useEffect(() => {
    if (
      filteredVersions.length === 0 ||
      !mcVersion ||
      filteredVersions.some((v) => v.id === mcVersion)
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setMcVersion(filteredVersions[0].id);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [filteredVersions, mcVersion]);

  const loaderDisplayName =
    loader === "fabric"
      ? "Fabric"
      : loader === "neoforge"
      ? "NeoForge"
      : "Vanilla";

  const previewName =
    name.trim() ||
    (mcVersion ? `${loaderDisplayName} ${mcVersion}` : t("topbar.newProfile"));

  function applyQuickPreset(
    presetLoader: LoaderType,
    presetVersion: string,
    color: string
  ) {
    setLoader(presetLoader);
    setVersionQuery("");
    if (presetVersion) setMcVersion(presetVersion);
    setIconColor(color);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const finalName = name.trim() || `${loaderDisplayName} ${mcVersion}`;
    if (!mcVersion) {
      onError(
        lang === "ru" ? "Выберите версию Minecraft" : "Please select a Minecraft version"
      );
      return;
    }
    if (loader !== "vanilla" && !loaderVersion) {
      onError(`${loaderDisplayName} ${t("create.noLoaderFor")} ${mcVersion}`);
      return;
    }
    setCreating(true);
    try {
      const created = await api.createProfile({
        name: finalName,
        mcVersion,
        loader,
        loaderVersion: loader !== "vanilla" ? loaderVersion : null,
        iconColor,
        ramMb: customRamMb,
        javaPath: customJavaPath.trim() ? customJavaPath.trim() : null,
      });
      onCreated(created);
    } catch (err) {
      onError(String(err));
    } finally {
      setCreating(false);
    }
  }

  const javaStatusClass =
    customJavaPath.trim()
      ? "ok"
      : javaRec?.status === "exact" || javaRec?.status === "compatible"
      ? "ok"
      : javaRec?.status === "mismatch" || javaRec?.status === "missing"
      ? "warn"
      : "neutral";

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t("create.title")}
      onClick={() => !creating && onClose()}
    >
      <form
        className="modal-card modal-card-studio"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        {/* Header */}
        <div className="modal-studio-head">
          <div className="row-inline" style={{ gap: 10 }}>
            <div className="modal-studio-icon">
              <Sparkles size={17} />
            </div>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}>
                {t("create.title")}
              </h2>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {t("create.subtitle")}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Закрыть"
          >
            <X size={18} />
          </button>
        </div>

        {/* Live Preview Card */}
        <div
          className="create-preview-card"
          style={{ "--preview-accent": iconColor } as React.CSSProperties}
        >
          <div className="create-preview-emblem" style={{ background: iconColor }}>
            {previewName.slice(0, 1).toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="create-preview-title" title={previewName}>
              {previewName}
            </div>
            <div className="pill-row" style={{ marginTop: 5, flexWrap: "wrap" }}>
              <span className="pill">{mcVersion || "..."}</span>
              <span className={`pill ${loader}`}>
                {loaderDisplayName}
                {loader !== "vanilla" && loaderVersion ? ` ${loaderVersion}` : ""}
              </span>
              <span className="pill">
                {((customRamMb ?? defaultRamMb) / 1024).toFixed(1)} {t("common.gb")} RAM
              </span>
              {javaRec && (
                <span
                  className={`java-compat-pill is-${javaStatusClass}`}
                  title={
                    customJavaPath.trim()
                      ? customJavaPath
                      : javaRec.reason
                  }
                >
                  {javaStatusClass === "ok" ? (
                    <CheckCircle2 size={12} />
                  ) : (
                    <AlertTriangle size={12} />
                  )}
                  {customJavaPath.trim()
                    ? t("profiles.customJava")
                    : javaRec.selected?.majorVersion
                    ? `Java ${javaRec.selected.majorVersion}`
                    : `${t("profiles.needJava")} ${javaRec.requiredMajor}`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Quick Presets */}
        {latestReleaseId && (
          <div className="create-presets-row">
            <span className="create-presets-label">{t("create.quick")}</span>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyQuickPreset("fabric", latestReleaseId, "#f97316")}
            >
              <Flame size={12} /> Fabric {latestReleaseId}
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyQuickPreset("neoforge", latestReleaseId, "#3b82f6")}
            >
              <Layers size={12} /> NeoForge {latestReleaseId}
            </button>
            {availablePopular.includes("1.20.1") && (
              <button
                type="button"
                className="chip-btn"
                onClick={() => applyQuickPreset("fabric", "1.20.1", "#8b5cf6")}
              >
                Fabric 1.20.1
              </button>
            )}
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyQuickPreset("vanilla", latestReleaseId, "#22c55e")}
            >
              <Compass size={12} /> Vanilla
            </button>
          </div>
        )}

        {/* Scrollable body */}
        <div className="modal-studio-body">
          {/* Name + Color */}
          <div className="create-two-col">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">{t("create.name")}</label>
              <input
                className="input"
                placeholder={
                  mcVersion
                    ? `${loaderDisplayName} ${mcVersion}`
                    : t("create.namePlaceholder")
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>

            <div className="form-group">
              <label className="form-label">{t("create.emblemColor")}</label>
              <div className="color-swatches">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`swatch ${iconColor === c ? "selected" : ""}`}
                    style={{ background: c }}
                    onClick={() => setIconColor(c)}
                    aria-label={`Цвет ${c}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Loader Cards */}
          <div className="form-group">
            <label className="form-label">{t("create.loader")}</label>
            <div className="loader-cards-grid">
              {LOADER_CARDS.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className={`loader-choice-card ${loader === card.id ? "is-active" : ""}`}
                  onClick={() => setLoader(card.id)}
                >
                  <div className="loader-choice-top">
                    <span className="loader-choice-title">{card.title}</span>
                    <span className={`pill ${card.id}`} style={{ fontSize: 10 }}>
                      {t(`create.loader.${card.id}.badge`)}
                    </span>
                  </div>
                  <div className="loader-choice-desc">
                    {t(`create.loader.${card.id}.desc`)}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Version Picker with Search + Popular Chips */}
          <div className="form-group">
            <div className="setting-header">
              <label className="form-label">{t("create.mcVersion")}</label>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 12,
                  color: "var(--text-secondary)",
                }}
              >
                <span>{t("create.snapshots")}</span>
                <ToggleSwitch
                  checked={showSnapshots}
                  label={t("create.snapshots")}
                  onChange={setShowSnapshots}
                />
              </div>
            </div>

            {loadingVersions ? (
              <div className="row-inline" style={{ fontSize: 13, color: "var(--text-muted)" }}>
                <Loader2 size={15} className="spin" /> {t("create.loadingVersions")}
              </div>
            ) : (
              <>
                <div className="version-picker-bar">
                  <div className="version-search-wrap">
                    <Search size={14} className="version-search-icon" />
                    <input
                      className="input version-search-input"
                      placeholder={t("create.filterPlaceholder")}
                      value={versionQuery}
                      onChange={(e) => setVersionQuery(e.target.value)}
                    />
                  </div>
                  <select
                    className="select"
                    style={{ flex: 1 }}
                    value={mcVersion}
                    onChange={(e) => setMcVersion(e.target.value)}
                  >
                    {filteredVersions.length === 0 ? (
                      <option value="">{t("create.nothingFound")}</option>
                    ) : (
                      filteredVersions.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.id} {v.versionType !== "release" ? `(${v.versionType})` : ""}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {availablePopular.length > 0 && (
                  <div className="popular-versions-row">
                    {availablePopular.map((v) => (
                      <button
                        key={v}
                        type="button"
                        className={`ver-chip ${mcVersion === v ? "is-active" : ""}`}
                        onClick={() => {
                          setVersionQuery("");
                          setMcVersion(v);
                        }}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Loader Version */}
          {loader !== "vanilla" && (
            <div className="form-group">
              <label className="form-label">
                {t("create.loaderVersion")} {loaderDisplayName}
              </label>
              {loadingLoader ? (
                <div className="row-inline" style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  <Loader2 size={15} className="spin" /> {t("create.searchingLoader")} {loaderDisplayName}...
                </div>
              ) : loaderVersions.length > 0 ? (
                <select
                  className="select"
                  value={loaderVersion}
                  onChange={(e) => setLoaderVersion(e.target.value)}
                >
                  {loaderVersions.map((ver, idx) => (
                    <option key={ver} value={ver}>
                      {ver} {idx === 0 ? t("create.latest") : ""}
                    </option>
                  ))}
                </select>
              ) : (
                <div style={{ fontSize: 12.5, color: "var(--danger)" }}>
                  {t("create.noLoaderFor")} {mcVersion}
                </div>
              )}
            </div>
          )}

          {/* Java Compatibility Hint */}
          {javaRec && !customJavaPath.trim() && (
            <div className={`java-hint-bar is-${javaStatusClass}`}>
              <Coffee size={15} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 12.5 }}>
                  {javaRec.status === "exact" || javaRec.status === "compatible"
                    ? `${t("create.javaAutoPrefix")} ${javaRec.reason}`
                    : javaRec.reason}
                </div>
                {javaRec.selected && (
                  <div className="java-hint-path" title={javaRec.selected.path}>
                    {javaRec.selected.path}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Collapsible Advanced Overrides (RAM & Java per-profile) */}
          <div className="advanced-box">
            <button
              type="button"
              className="advanced-toggle-btn"
              onClick={() => setShowAdvanced((v) => !v)}
            >
              <span className="row-inline" style={{ gap: 8 }}>
                <Cpu size={14} />
                {t("create.advancedToggle")}
              </span>
              {showAdvanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {showAdvanced && (
              <div className="advanced-content">
                <div className="form-group">
                  <label className="form-label">{t("create.ramLabel")}</label>
                  <div className="row-inline" style={{ flexWrap: "wrap", gap: 6 }}>
                    {RAM_OPTIONS.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        className={`ver-chip ${customRamMb === opt.value ? "is-active" : ""}`}
                        onClick={() => setCustomRamMb(opt.value)}
                      >
                        {opt.value === null
                          ? t("common.default")
                          : `${opt.value / 1024} ${t("common.gb")}`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">{t("create.javaLabel")}</label>
                  <select
                    className="select"
                    value={customJavaPath}
                    onChange={(e) => setCustomJavaPath(e.target.value)}
                  >
                    <option value="">{t("create.javaAutoOption")}</option>
                    {detectedJavas.map((j) => (
                      <option key={j.path} value={j.path}>
                        Java {j.majorVersion ?? "?"} · {j.vendor || "Java"} ({j.source || "PC"}) —{" "}
                        {j.path}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="modal-studio-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={
              creating ||
              loadingVersions ||
              loadingLoader ||
              !mcVersion ||
              (loader !== "vanilla" && !loaderVersion)
            }
          >
            {creating && <Loader2 size={15} className="spin" />}
            {t("create.submit")}
          </button>
        </div>
      </form>
    </div>
  );
}
