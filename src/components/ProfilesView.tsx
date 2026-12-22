import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  Check,
  Clock,
  Coffee,
  Compass,
  Copy,
  Download,
  Edit3,
  Flame,
  Loader2,
  Package,
  Play,
  Plus,
  Sparkles,
  Square,
  Star,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import campfireHeroImg from "../assets/campfire-hero.jpg";
import { useI18n } from "../i18n";
import type {
  GameStatusEvent,
  JavaRecommendation,
  ModrinthHit,
  Profile,
} from "../types";

interface Props {
  profiles: Profile[];
  selectedProfileId: string | null;
  onSelectProfile: (id: string) => void;
  gameStatus: GameStatusEvent;
  onCreateClick: () => void;
  onQuickCreate: (loader: "fabric" | "vanilla") => Promise<void>;
  onLaunch: (profile: Profile) => void;
  onStop: () => void;
  onOpenMods: (profile: Profile) => void;
  onEdit?: (profile: Profile) => void;
  onDuplicate?: (profile: Profile) => void;
  onToggleFavorite?: (profile: Profile) => void;
  onExport?: (profile: Profile) => void;
  onDelete: (profile: Profile) => void;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

function formatDownloads(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

function formatPlaytime(seconds: number | undefined, lang: "en" | "ru"): string | null {
  if (!seconds || seconds < 60) return null;
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) {
    return lang === "ru" ? `${hrs} ч ${mins} мин` : `${hrs}h ${mins}m`;
  }
  return lang === "ru" ? `${mins} мин` : `${mins}m`;
}

function formatLastPlayed(iso: string | null, lang: "en" | "ru"): string {
  if (!iso) return lang === "ru" ? "Ещё не запускалась" : "Never played yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return lang === "ru" ? "Недавно" : "Recently";
  return d.toLocaleDateString(lang === "ru" ? "ru-RU" : "en-US", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function CampfireDiorama({ accent = "#f97316" }: { accent?: string }) {
  return (
    <div
      className="diorama-bg"
      aria-hidden="true"
      style={{ "--diorama-accent": accent } as React.CSSProperties}
    >
      <img src={campfireHeroImg} alt="" className="diorama-img" />
      <div className="diorama-scrim" />
      <div className="diorama-tint" />
      <span className="ember e1" />
      <span className="ember e2" />
      <span className="ember e3" />
      <span className="ember e4" />
      <span className="ember e5" />
    </div>
  );
}

const TRENDING_CACHE_TTL_MS = 5 * 60 * 1000;
const trendingCache = new Map<string, { ts: number; hits: ModrinthHit[] }>();
const profileModsCache = new Map<
  string,
  { count: number; projectIds: Set<string> }
>();
const javaRecCache = new Map<string, JavaRecommendation>();

export const ProfilesView = memo(function ProfilesView({
  profiles,
  selectedProfileId,
  onSelectProfile,
  gameStatus,
  onCreateClick,
  onQuickCreate,
  onLaunch,
  onStop,
  onOpenMods,
  onEdit,
  onDuplicate,
  onToggleFavorite,
  onExport,
  onDelete,
  onToast,
}: Props) {
  const { lang, t } = useI18n();
  const [quickCreating, setQuickCreating] = useState<"fabric" | "vanilla" | null>(
    null
  );
  const [modCount, setModCount] = useState<number>(0);
  const [installedProjectIds, setInstalledProjectIds] = useState<Set<string>>(
    new Set()
  );
  const [trendingMods, setTrendingMods] = useState<ModrinthHit[]>([]);
  const [loadingTrending, setLoadingTrending] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [javaRec, setJavaRec] = useState<JavaRecommendation | null>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const modsSeqRef = useRef(0);

  const isBusy = gameStatus.status !== "idle";

  const sortedProfiles = useMemo(
    () =>
      [...profiles].sort((a, b) =>
        (b.lastPlayed ?? b.createdAt).localeCompare(a.lastPlayed ?? a.createdAt)
      ),
    [profiles]
  );

  const activeProfile = useMemo(
    () =>
      profiles.find((p) => p.id === selectedProfileId) ??
      sortedProfiles[0] ??
      null,
    [profiles, selectedProfileId, sortedProfiles]
  );

  const activeProfileId = activeProfile?.id ?? null;

  useEffect(() => {
    setConfirmDeleteId(null);
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, [activeProfileId]);

  const refreshProfileMods = useCallback(
    async (profileId: string | null, bypassCache = false) => {
      if (!profileId) {
        setModCount(0);
        setInstalledProjectIds(new Set());
        return;
      }
      if (!bypassCache) {
        const cached = profileModsCache.get(profileId);
        if (cached) {
          setModCount(cached.count);
          setInstalledProjectIds(cached.projectIds);
        }
      }
      const seq = ++modsSeqRef.current;
      try {
        const mods = await api.getInstalledMods(profileId);
        if (seq !== modsSeqRef.current) return;
        const count = mods.filter((m) => m.enabled).length;
        const projectIds = new Set(
          mods.map((m) => m.projectId).filter(Boolean) as string[]
        );
        profileModsCache.set(profileId, { count, projectIds });
        setModCount(count);
        setInstalledProjectIds(projectIds);
      } catch {
        if (seq === modsSeqRef.current) {
          setModCount(0);
        }
      }
    },
    []
  );

  useEffect(() => {
    refreshProfileMods(activeProfileId);
  }, [activeProfileId, refreshProfileMods]);

  // Show smart Java recommendation badge for the active profile version
  useEffect(() => {
    const ver = activeProfile?.mcVersion;
    if (!ver) {
      setJavaRec(null);
      return;
    }
    const cached = javaRecCache.get(ver);
    if (cached) {
      setJavaRec(cached);
      return;
    }
    let active = true;
    api
      .recommendJavaForVersion(ver)
      .then((rec) => {
        javaRecCache.set(ver, rec);
        if (active) setJavaRec(rec);
      })
      .catch(() => {
        if (active) setJavaRec(null);
      });
    return () => {
      active = false;
    };
  }, [activeProfile?.mcVersion]);

  const isModdable =
    activeProfile?.loader === "fabric" || activeProfile?.loader === "neoforge";

  useEffect(() => {
    if (!activeProfile || !isModdable) {
      setTrendingMods([]);
      return;
    }
    const cacheKey = `${activeProfile.mcVersion}:${activeProfile.loader}`;
    const cached = trendingCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TRENDING_CACHE_TTL_MS) {
      setTrendingMods(cached.hits);
      setLoadingTrending(false);
      return;
    }
    let active = true;
    setLoadingTrending(true);
    api
      .searchModrinth({
        query: "",
        mcVersion: activeProfile.mcVersion,
        loader: activeProfile.loader,
        sort: "downloads",
        offset: 0,
        limit: 4,
      })
      .then((res) => {
        if (active) {
          trendingCache.set(cacheKey, { ts: Date.now(), hits: res.hits });
          setTrendingMods(res.hits);
        }
      })
      .catch(() => {
        if (active) setTrendingMods([]);
      })
      .finally(() => {
        if (active) setLoadingTrending(false);
      });
    return () => {
      active = false;
    };
  }, [activeProfile?.id, activeProfile?.mcVersion, activeProfile?.loader, isModdable]);

  async function handleQuickStart(loader: "fabric" | "vanilla") {
    setQuickCreating(loader);
    try {
      await onQuickCreate(loader);
    } finally {
      setQuickCreating(null);
    }
  }

  async function handleQuickInstallMod(hit: ModrinthHit) {
    if (!activeProfile) return;
    setInstallingId(hit.projectId);
    try {
      const res = await api.installModrinthMod(activeProfile.id, hit.projectId);
      if (res.installed.length > 1) {
        onToast(
          "success",
          lang === "ru"
            ? `Установлено: ${res.installed.join(", ")} (с зависимостями)`
            : `Installed: ${res.installed.join(", ")} (with dependencies)`
        );
      } else if (res.installed.length === 1) {
        onToast(
          "success",
          lang === "ru"
            ? `Мод «${res.installed[0]}» установлен`
            : `Mod "${res.installed[0]}" installed`
        );
      }
      await refreshProfileMods(activeProfile.id, true);
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setInstallingId(null);
    }
  }

  /* ========================================================================
     EMPTY STATE — Zero Duplicate Buttons
     ======================================================================== */
  if (!activeProfile) {
    return (
      <div className="view-enter home-stack">
        <div className="hero-stage is-welcome">
          <CampfireDiorama accent="#f97316" />
          <div className="hero-stage-content hero-left-col">
            <div className="hero-kicker">
              <Flame size={13} />
              {t("profiles.welcomeKicker")}
            </div>
            <h1 className="hero-stage-title">{t("profiles.welcomeTitle")}</h1>
            <p className="hero-stage-desc">{t("profiles.welcomeDesc")}</p>
            <div className="hero-stage-actions">
              <button
                className="btn btn-primary btn-lg"
                disabled={quickCreating !== null}
                onClick={() => handleQuickStart("fabric")}
              >
                {quickCreating === "fabric" ? (
                  <Loader2 size={17} className="spin" />
                ) : (
                  <Sparkles size={17} />
                )}
                {t("profiles.quickFabric")}
              </button>
            </div>
          </div>
        </div>

        <div>
          <div className="section-head">
            <h2 className="section-title">{t("profiles.otherOptions")}</h2>
            <span className="section-meta">{t("profiles.chooseConfig")}</span>
          </div>

          <div className="presets-grid presets-two">
            <button
              type="button"
              className="preset-card"
              disabled={quickCreating !== null}
              onClick={() => handleQuickStart("vanilla")}
            >
              <div className="preset-icon vanilla">
                {quickCreating === "vanilla" ? (
                  <Loader2 size={22} className="spin" />
                ) : (
                  <Compass size={22} />
                )}
              </div>
              <div className="preset-title">{t("profiles.vanillaTitle")}</div>
              <div className="preset-desc">{t("profiles.vanillaDesc")}</div>
              <span className="preset-cta">{t("profiles.createAuto")}</span>
            </button>

            <button
              type="button"
              className="preset-card"
              disabled={quickCreating !== null}
              onClick={onCreateClick}
            >
              <div className="preset-icon custom">
                <Plus size={22} />
              </div>
              <div className="preset-title">{t("profiles.builderTitle")}</div>
              <div className="preset-desc">{t("profiles.builderDesc")}</div>
              <span className="preset-cta">{t("profiles.configureManual")}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ========================================================================
     ACTIVE STATE — Scenic Hero + Library Switcher + Trending Mods
     ======================================================================== */
  const isActivePreparing =
    gameStatus.status === "preparing" &&
    gameStatus.profileId === activeProfile.id;
  const isActiveRunning =
    gameStatus.status === "running" &&
    gameStatus.profileId === activeProfile.id;

  return (
    <div className="view-enter home-stack">
      <div className="hero-stage">
        <CampfireDiorama accent={activeProfile.iconColor || "#f97316"} />
        <div className="hero-stage-content hero-left-col">
          <div className="hero-badges">
            <span className="hero-pill">Minecraft {activeProfile.mcVersion}</span>
            <span className="hero-pill is-accent">
              {activeProfile.loader === "fabric"
                ? `Fabric ${activeProfile.loaderVersion ?? ""}`.trim()
                : activeProfile.loader === "neoforge"
                ? `NeoForge ${activeProfile.loaderVersion ?? ""}`.trim()
                : "Vanilla"}
            </span>
            {isModdable && (
              <span className="hero-pill">
                <Package size={12} /> {modCount} {t("profiles.modsCount")}
              </span>
            )}
            {activeProfile.javaPath ? (
              <span className="hero-pill" title={activeProfile.javaPath}>
                <Coffee size={12} /> {t("profiles.customJava")}
              </span>
            ) : (
              javaRec && (
                <span
                  className={`hero-pill ${
                    javaRec.status === "mismatch" || javaRec.status === "missing"
                      ? "is-warn"
                      : ""
                  }`}
                  title={javaRec.reason}
                >
                  {javaRec.status === "mismatch" || javaRec.status === "missing" ? (
                    <AlertTriangle size={12} />
                  ) : (
                    <Coffee size={12} />
                  )}
                  {javaRec.selected?.majorVersion
                    ? `Java ${javaRec.selected.majorVersion}`
                    : `${t("profiles.needJava")} ${javaRec.requiredMajor}`}
                </span>
              )
            )}
          </div>

          <div className="hero-identity">
            <div
              className="hero-emblem-lg"
              style={{ background: activeProfile.iconColor || "#f97316" }}
            >
              {activeProfile.name.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <h1 className="hero-stage-title">{activeProfile.name}</h1>
              <div className="hero-last-played">
                <Clock size={13} />
                {formatLastPlayed(activeProfile.lastPlayed, lang)}
                {formatPlaytime(activeProfile.playtimeSeconds, lang) && (
                  <span> · {formatPlaytime(activeProfile.playtimeSeconds, lang)}</span>
                )}
              </div>
            </div>
          </div>

          <div className="hero-stage-actions">
            {isActiveRunning ? (
              <button className="btn btn-danger btn-lg" onClick={onStop}>
                <Square size={16} />
                {t("common.stop")}
              </button>
            ) : isActivePreparing ? (
              <button className="btn btn-glass btn-lg" disabled>
                <Loader2 size={17} className="spin" />
                {t("common.preparing")}
              </button>
            ) : (
              <button
                className="btn btn-primary btn-lg hero-play-btn"
                disabled={isBusy}
                onClick={() => onLaunch(activeProfile)}
              >
                <Play size={18} fill="currentColor" />
                {t("common.play")}
              </button>
            )}

            {isModdable && (
              <button
                className="btn btn-glass"
                onClick={() => onOpenMods(activeProfile)}
              >
                <Package size={16} />
                {t("common.mods")}
              </button>
            )}

            {onToggleFavorite && (
              <button
                type="button"
                className="btn btn-glass btn-icon"
                title={
                  activeProfile.favorite
                    ? lang === "ru"
                      ? "Убрать из избранного"
                      : "Remove from favorites"
                    : lang === "ru"
                    ? "В избранное"
                    : "Add to favorites"
                }
                onClick={() => onToggleFavorite(activeProfile)}
              >
                <Star
                  size={16}
                  fill={activeProfile.favorite ? "#f59e0b" : "none"}
                  style={{ color: activeProfile.favorite ? "#f59e0b" : undefined }}
                />
              </button>
            )}

            {onEdit && (
              <button
                type="button"
                className="btn btn-glass btn-icon"
                title={lang === "ru" ? "Настройки сборки" : "Edit instance"}
                onClick={() => onEdit(activeProfile)}
              >
                <Edit3 size={16} />
              </button>
            )}

            {onDuplicate && (
              <button
                type="button"
                className="btn btn-glass btn-icon"
                title={lang === "ru" ? "Дублировать сборку" : "Duplicate instance"}
                onClick={() => onDuplicate(activeProfile)}
              >
                <Copy size={16} />
              </button>
            )}

            {onExport && (
              <button
                type="button"
                className="btn btn-glass btn-icon"
                title={lang === "ru" ? "Экспорт в .zip" : "Export backup .zip"}
                onClick={() => onExport(activeProfile)}
              >
                <Archive size={16} />
              </button>
            )}

            <button
              className={`btn ${
                confirmDeleteId === activeProfile.id
                  ? "btn-danger"
                  : "btn-glass btn-icon"
              }`}
              title={
                confirmDeleteId === activeProfile.id
                  ? lang === "ru"
                    ? "Нажми ещё раз для удаления"
                    : "Click again to delete"
                  : lang === "ru"
                  ? "Удалить сборку"
                  : "Delete instance"
              }
              disabled={isActiveRunning || isActivePreparing}
              onClick={() => {
                if (confirmDeleteId === activeProfile.id) {
                  setConfirmDeleteId(null);
                  onDelete(activeProfile);
                } else {
                  setConfirmDeleteId(activeProfile.id);
                  if (confirmTimerRef.current !== null) {
                    window.clearTimeout(confirmTimerRef.current);
                  }
                  confirmTimerRef.current = window.setTimeout(() => {
                    setConfirmDeleteId(null);
                  }, 3000);
                }
              }}
            >
              <Trash2 size={16} />
              {confirmDeleteId === activeProfile.id && t("common.delete")}
            </button>
          </div>
        </div>
      </div>

      {/* Show library switcher only when there are 2+ profiles (avoids duplicating a single profile!) */}
      {profiles.length > 1 && (
        <div>
          <div className="section-head">
            <h2 className="section-title">{t("profiles.yourBuilds")}</h2>
            <span className="section-meta">
              {profiles.length} {t("profiles.pcs")}
            </span>
          </div>

          <div className="library-grid">
            {sortedProfiles.map((profile) => {
              const isSelected = profile.id === activeProfile.id;
              const isRunning =
                gameStatus.status === "running" &&
                gameStatus.profileId === profile.id;

              return (
                <div
                  key={profile.id}
                  role="button"
                  tabIndex={0}
                  className={`lib-card ${isSelected ? "is-selected" : ""} ${
                    isRunning ? "is-running" : ""
                  }`}
                  style={
                    {
                      "--card-accent": profile.iconColor || "#f97316",
                    } as React.CSSProperties
                  }
                  onClick={() => onSelectProfile(profile.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectProfile(profile.id);
                    }
                  }}
                >
                  <div className="lib-card-banner" />
                  <div className="lib-card-body">
                    <div
                      className="lib-card-emblem"
                      style={{ background: profile.iconColor || "#f97316" }}
                    >
                      {profile.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="lib-card-info">
                      <div className="lib-card-name" title={profile.name}>
                        {profile.name}
                      </div>
                      <div className="pill-row">
                        <span className="pill">{profile.mcVersion}</span>
                        <span className={`pill ${profile.loader}`}>
                          {profile.loader === "fabric"
                            ? "Fabric"
                            : profile.loader === "neoforge"
                            ? "NeoForge"
                            : "Vanilla"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {isModdable && (
        <div>
          <div className="section-head">
            <h2 className="section-title">
              {t("profiles.trendingFor")} {activeProfile.mcVersion}
            </h2>
            <button
              className="btn btn-ghost"
              style={{ fontSize: 12.5 }}
              onClick={() => onOpenMods(activeProfile)}
            >
              {t("profiles.fullCatalog")}
            </button>
          </div>

          {loadingTrending ? (
            <div
              className="row-inline"
              style={{
                padding: "18px 4px",
                color: "var(--text-muted)",
                fontSize: 13,
              }}
            >
              <Loader2 size={15} className="spin" /> {t("profiles.loadingTrending")}
            </div>
          ) : trendingMods.length === 0 ? (
            <div
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                padding: "8px 2px",
              }}
            >
              {t("profiles.noTrending")}
            </div>
          ) : (
            <div className="quick-mods-grid">
              {trendingMods.map((hit) => {
                const isInstalled = installedProjectIds.has(hit.projectId);
                const isInstalling = installingId === hit.projectId;
                return (
                  <div key={hit.projectId} className="quick-mod-card">
                    <div className="quick-mod-top">
                      {hit.iconUrl ? (
                        <img
                          className="quick-mod-icon"
                          src={hit.iconUrl}
                          alt={hit.title}
                        />
                      ) : (
                        <div className="quick-mod-icon">
                          <Package size={18} />
                        </div>
                      )}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="quick-mod-title" title={hit.title}>
                          {hit.title}
                        </div>
                        <div className="quick-mod-dl">
                          {formatDownloads(hit.downloads)} {t("profiles.downloads")}
                        </div>
                      </div>
                    </div>
                    <div className="quick-mod-desc">{hit.description}</div>
                    <div style={{ marginTop: "auto" }}>
                      {isInstalled ? (
                        <button
                          className="btn btn-success"
                          style={{ width: "100%", padding: "7px 12px" }}
                          disabled
                        >
                          <Check size={14} />
                          {t("common.installed")}
                        </button>
                      ) : (
                        <button
                          className="btn btn-secondary"
                          style={{ width: "100%", padding: "7px 12px" }}
                          disabled={isInstalling}
                          onClick={() => handleQuickInstallMod(hit)}
                        >
                          {isInstalling ? (
                            <Loader2 size={14} className="spin" />
                          ) : (
                            <Download size={14} />
                          )}
                          {isInstalling ? t("common.installing") : t("common.install")}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
