import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpCircle,
  Check,
  Download,
  FolderOpen,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import { useI18n } from "../i18n";
import type {
  ContentFileInfo,
  ContentType,
  InstalledMod,
  ModUpdateInfo,
  ModrinthHit,
  Profile,
} from "../types";
import { ToggleSwitch } from "./Controls";

interface Props {
  profiles: Profile[];
  selectedProfileId: string | null;
  onSelectProfile: (id: string) => void;
  onCreateProfileClick: () => void;
  onToast: (type: "success" | "error" | "info", text: string) => void;
  onModsChanged?: (profileId: string) => void;
}

const CAMPFIRE_PRESETS = [
  {
    id: "performance",
    labelEn: "⚡ Performance",
    labelRu: "⚡ Оптимизация",
    slugs: ["fabric-api", "sodium", "lithium", "ferrite-core"],
  },
  {
    id: "cozy",
    labelEn: "🔥 Cozy Visuals",
    labelRu: "🔥 Уютный визуал",
    slugs: ["iris", "fallingleaves", "ambientsounds"],
  },
  {
    id: "qol",
    labelEn: "✨ QoL Pack",
    labelRu: "✨ Комфорт",
    slugs: ["modmenu", "appleskin", "jade"],
  },
];

function formatDownloads(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatSize(bytes: number, mbLabel: string, kbLabel: string): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} ${mbLabel}`;
  return `${Math.max(1, Math.round(bytes / 1024))} ${kbLabel}`;
}

const SEARCH_CACHE_TTL_MS = 3 * 60 * 1000;
const searchCache = new Map<
  string,
  { ts: number; hits: ModrinthHit[]; totalHits: number }
>();

export const ModsView = memo(function ModsView({
  profiles,
  selectedProfileId,
  onSelectProfile,
  onCreateProfileClick,
  onToast,
  onModsChanged,
}: Props) {
  const { lang, t } = useI18n();
  const isRu = lang === "ru";

  const [contentType, setContentType] = useState<ContentType>("mod");

  const eligibleProfiles = useMemo(() => {
    if (contentType === "mod") {
      return profiles.filter((p) => p.loader === "fabric" || p.loader === "neoforge");
    }
    return profiles;
  }, [profiles, contentType]);

  const activeProfile = useMemo(
    () =>
      eligibleProfiles.find((p) => p.id === selectedProfileId) ??
      eligibleProfiles[0] ??
      null,
    [eligibleProfiles, selectedProfileId]
  );

  const activeProfileId = activeProfile?.id ?? null;
  const activeMcVersion = activeProfile?.mcVersion ?? null;
  const activeLoader = activeProfile?.loader ?? null;

  const activeProfileIdRef = useRef(activeProfileId);
  useEffect(() => {
    activeProfileIdRef.current = activeProfileId;
  }, [activeProfileId]);

  const [subTab, setSubTab] = useState<"browse" | "installed">("browse");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [sort, setSort] = useState("downloads");
  const [hits, setHits] = useState<ModrinthHit[]>([]);
  const [totalHits, setTotalHits] = useState(0);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [installingIds, setInstallingIds] = useState<Record<string, boolean>>({});
  const [installedMods, setInstalledMods] = useState<InstalledMod[]>([]);
  const [contentFiles, setContentFiles] = useState<ContentFileInfo[]>([]);
  const [loadingInstalled, setLoadingInstalled] = useState(false);
  const [updates, setUpdates] = useState<ModUpdateInfo[]>([]);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updatingAll, setUpdatingAll] = useState(false);
  const [installingPreset, setInstallingPreset] = useState<string | null>(null);
  const [confirmDeleteFile, setConfirmDeleteFile] = useState<string | null>(null);

  const searchSeqRef = useRef(0);
  const installedSeqRef = useRef(0);
  const confirmTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 280);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const refreshInstalled = useCallback(async () => {
    if (!activeProfileId) {
      setInstalledMods([]);
      setContentFiles([]);
      return;
    }
    const seq = ++installedSeqRef.current;
    setLoadingInstalled(true);
    try {
      if (contentType === "mod") {
        const list = await api.getInstalledMods(activeProfileId);
        if (seq === installedSeqRef.current) {
          setInstalledMods(list);
        }
      } else {
        const list = await api.listContentFiles(activeProfileId, contentType);
        if (seq === installedSeqRef.current) {
          setContentFiles(list);
        }
      }
    } catch (e) {
      if (seq === installedSeqRef.current) {
        onToast("error", String(e));
      }
    } finally {
      if (seq === installedSeqRef.current) {
        setLoadingInstalled(false);
      }
    }
  }, [activeProfileId, contentType, onToast]);

  useEffect(() => {
    setUpdates([]);
    refreshInstalled();
  }, [refreshInstalled]);

  const runSearch = useCallback(
    async (offset = 0, append = false) => {
      if (!activeMcVersion) return;
      const loaderParam = contentType === "mod" ? activeLoader ?? undefined : undefined;
      const cacheKey = `${contentType}|${activeMcVersion}|${loaderParam ?? ""}|${sort}|${debouncedQuery}`;
      if (!append && offset === 0) {
        const cached = searchCache.get(cacheKey);
        if (cached && Date.now() - cached.ts < SEARCH_CACHE_TTL_MS) {
          setHits(cached.hits);
          setTotalHits(cached.totalHits);
          setLoadingSearch(false);
          return;
        }
      }
      const seq = ++searchSeqRef.current;
      setLoadingSearch(true);
      try {
        const res = await api.searchModrinth({
          query: debouncedQuery,
          mcVersion: activeMcVersion,
          loader: loaderParam,
          sort,
          offset,
          limit: 20,
          projectType: contentType,
        });
        if (seq !== searchSeqRef.current) return;
        if (!append && offset === 0) {
          searchCache.set(cacheKey, {
            ts: Date.now(),
            hits: res.hits,
            totalHits: res.totalHits,
          });
          setHits(res.hits);
        } else {
          setHits((prev) => [...prev, ...res.hits]);
        }
        setTotalHits(res.totalHits);
      } catch (e) {
        if (seq === searchSeqRef.current) {
          onToast("error", String(e));
        }
      } finally {
        if (seq === searchSeqRef.current) {
          setLoadingSearch(false);
        }
      }
    },
    [activeMcVersion, activeLoader, contentType, debouncedQuery, sort, onToast]
  );

  useEffect(() => {
    if (activeMcVersion && subTab === "browse") {
      runSearch(0, false);
    }
  }, [activeMcVersion, subTab, runSearch]);

  const installedProjectIds = useMemo(
    () =>
      new Set(installedMods.map((m) => m.projectId).filter(Boolean) as string[]),
    [installedMods]
  );

  const updatesByProject = useMemo(() => {
    const map = new Map<string, ModUpdateInfo>();
    for (const u of updates) map.set(u.projectId, u);
    return map;
  }, [updates]);

  async function handleInstall(hit: ModrinthHit) {
    if (!activeProfile) return;
    const targetProfileId = activeProfile.id;
    const key = `${targetProfileId}:${contentType}:${hit.projectId}`;
    setInstallingIds((prev) => ({ ...prev, [key]: true }));
    try {
      if (contentType === "mod") {
        const res = await api.installModrinthMod(targetProfileId, hit.projectId, false);
        if (res.installed.length > 1) {
          onToast(
            "success",
            isRu
              ? `Установлено: ${res.installed.join(", ")} (включая зависимости)`
              : `Installed: ${res.installed.join(", ")} (including dependencies)`
          );
        } else if (res.installed.length === 1) {
          onToast(
            "success",
            isRu
              ? `Мод «${res.installed[0]}» установлен`
              : `Mod "${res.installed[0]}" installed`
          );
        } else {
          onToast(
            "info",
            isRu
              ? `Мод «${hit.title}» уже установлен`
              : `Mod "${hit.title}" is already installed`
          );
        }
        onModsChanged?.(targetProfileId);
      } else {
        const fileName = await api.installModrinthContent(
          targetProfileId,
          hit.projectId,
          contentType
        );
        onToast(
          "success",
          isRu ? `Установлен файл: ${fileName}` : `Installed: ${fileName}`
        );
      }
      if (activeProfileIdRef.current === targetProfileId) {
        await refreshInstalled();
      }
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setInstallingIds((prev) => ({ ...prev, [key]: false }));
    }
  }

  async function handleInstallPreset(preset: (typeof CAMPFIRE_PRESETS)[number]) {
    if (!activeProfile || installingPreset) return;
    const targetProfileId = activeProfile.id;
    setInstallingPreset(preset.id);
    let okCount = 0;
    try {
      for (const slug of preset.slugs) {
        if (activeProfile.loader === "neoforge" && slug === "fabric-api") continue;
        try {
          await api.installModrinthMod(targetProfileId, slug, false);
          okCount++;
        } catch {
          // Skip unavailable mod for this MC version/loader
        }
      }
      onToast(
        okCount > 0 ? "success" : "info",
        isRu
          ? `Набор «${preset.labelRu}»: обработано ${okCount} мод(ов)`
          : `${preset.labelEn}: processed ${okCount} mod(s)`
      );
      onModsChanged?.(targetProfileId);
      if (activeProfileIdRef.current === targetProfileId) {
        await refreshInstalled();
      }
    } finally {
      setInstallingPreset(null);
    }
  }

  async function handleCheckUpdates() {
    if (!activeProfile || contentType !== "mod" || checkingUpdates) return;
    const targetId = activeProfile.id;
    setCheckingUpdates(true);
    try {
      const list = await api.checkModUpdates(targetId);
      if (activeProfileIdRef.current === targetId) {
        setUpdates(list);
      }
      onToast(
        list.length > 0 ? "info" : "success",
        list.length > 0
          ? isRu
            ? `Найдено обновлений: ${list.length}`
            : `Updates available: ${list.length}`
          : isRu
          ? "Все моды актуальны!"
          : "All mods are up to date!"
      );
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setCheckingUpdates(false);
    }
  }

  async function handleUpdateAll() {
    if (!activeProfile || updates.length === 0 || updatingAll) return;
    const targetId = activeProfile.id;
    setUpdatingAll(true);
    let updatedCount = 0;
    try {
      for (const u of updates) {
        try {
          await api.installModrinthMod(targetId, u.projectId, true);
          updatedCount++;
        } catch (e) {
          onToast("error", `${u.name}: ${String(e)}`);
        }
      }
      onToast(
        "success",
        isRu
          ? `Обновлено модов: ${updatedCount}`
          : `Updated ${updatedCount} mod(s)`
      );
      setUpdates([]);
      onModsChanged?.(targetId);
      if (activeProfileIdRef.current === targetId) {
        await refreshInstalled();
      }
    } finally {
      setUpdatingAll(false);
    }
  }

  async function handleToggleMod(mod: InstalledMod) {
    if (!activeProfile) return;
    try {
      await api.toggleInstalledMod(activeProfile.id, mod.fileName);
      onModsChanged?.(activeProfile.id);
      await refreshInstalled();
    } catch (e) {
      onToast("error", String(e));
    }
  }

  async function handleDeleteMod(mod: InstalledMod) {
    if (!activeProfile) return;
    if (confirmDeleteFile !== mod.fileName) {
      setConfirmDeleteFile(mod.fileName);
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = window.setTimeout(() => setConfirmDeleteFile(null), 3000);
      return;
    }
    setConfirmDeleteFile(null);
    try {
      await api.deleteInstalledMod(activeProfile.id, mod.fileName);
      onToast(
        "info",
        isRu ? `Мод «${mod.name}» удалён` : `Mod "${mod.name}" deleted`
      );
      onModsChanged?.(activeProfile.id);
      await refreshInstalled();
    } catch (e) {
      onToast("error", String(e));
    }
  }

  async function handleToggleContent(item: ContentFileInfo) {
    if (!activeProfile || contentType === "mod") return;
    try {
      await api.toggleContentFile(activeProfile.id, contentType, item.fileName);
      await refreshInstalled();
    } catch (e) {
      onToast("error", String(e));
    }
  }

  async function handleDeleteContent(item: ContentFileInfo) {
    if (!activeProfile || contentType === "mod") return;
    if (confirmDeleteFile !== item.fileName) {
      setConfirmDeleteFile(item.fileName);
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = window.setTimeout(() => setConfirmDeleteFile(null), 3000);
      return;
    }
    setConfirmDeleteFile(null);
    try {
      await api.deleteContentFile(activeProfile.id, contentType, item.fileName);
      await refreshInstalled();
    } catch (e) {
      onToast("error", String(e));
    }
  }

  const folderTarget =
    contentType === "resourcepack"
      ? "resourcepacks"
      : contentType === "shader"
      ? "shaderpacks"
      : contentType === "datapack"
      ? "datapacks"
      : "mods";

  const installedCount = contentType === "mod" ? installedMods.length : contentFiles.length;

  return (
    <div className="view-enter">
      {/* Content type pills */}
      <div className="row-inline" style={{ gap: 8, marginBottom: 10, flexWrap: "wrap", justifyContent: "space-between" }}>
        <div className="segmented" role="tablist" aria-label={isRu ? "Тип контента" : "Content type"}>
          {(
            [
              { id: "mod", label: isRu ? "Моды" : "Mods" },
              { id: "resourcepack", label: isRu ? "Ресурс-паки" : "Resource Packs" },
              { id: "shader", label: isRu ? "Шейдеры" : "Shaders" },
              { id: "datapack", label: isRu ? "Дата-паки" : "Data Packs" },
            ] as const
          ).map((ct) => (
            <button
              key={ct.id}
              type="button"
              role="tab"
              aria-selected={contentType === ct.id}
              className={`segmented-btn ${contentType === ct.id ? "active" : ""}`}
              style={{ padding: "5px 11px", fontSize: 12 }}
              onClick={() => setContentType(ct.id)}
            >
              {ct.label}
            </button>
          ))}
        </div>

        {activeProfile && (
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "5px 10px", fontSize: 12 }}
            onClick={() =>
              api.openFolder(folderTarget, activeProfile.id).catch((e) => onToast("error", String(e)))
            }
          >
            <FolderOpen size={14} />
            {isRu ? "Открыть папку" : "Open Folder"}
          </button>
        )}
      </div>

      {!activeProfile ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Sparkles size={28} />
          </div>
          <div className="empty-title">{t("mods.needModdedTitle")}</div>
          <div className="empty-desc">{t("mods.needModdedDesc")}</div>
          <button
            className="btn btn-primary"
            style={{ marginTop: 6 }}
            onClick={onCreateProfileClick}
          >
            {t("mods.createInstance")}
          </button>
        </div>
      ) : (
        <>
          <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
            <select
              className="select"
              aria-label={isRu ? "Выбор сборки" : "Select instance"}
              value={activeProfile.id}
              onChange={(e) => onSelectProfile(e.target.value)}
            >
              {eligibleProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.mcVersion} · {p.loader})
                </option>
              ))}
            </select>

            <div className="segmented" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={subTab === "browse"}
                className={`segmented-btn ${subTab === "browse" ? "active" : ""}`}
                onClick={() => setSubTab("browse")}
              >
                {t("mods.catalog")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subTab === "installed"}
                className={`segmented-btn ${subTab === "installed" ? "active" : ""}`}
                onClick={() => setSubTab("installed")}
              >
                {t("mods.installedTab")} ({installedCount})
              </button>
            </div>

            {subTab === "browse" ? (
              <>
                <div className="search-wrap">
                  <Search size={15} className="search-icon" />
                  <input
                    className="input"
                    placeholder={t("mods.searchPlaceholder")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <select
                  className="select"
                  aria-label={isRu ? "Сортировка" : "Sort order"}
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="downloads">{t("mods.sort.downloads")}</option>
                  <option value="relevance">{t("mods.sort.relevance")}</option>
                  <option value="follows">{t("mods.sort.follows")}</option>
                  <option value="updated">{t("mods.sort.updated")}</option>
                  <option value="newest">{t("mods.sort.newest")}</option>
                </select>
              </>
            ) : contentType === "mod" ? (
              <div className="row-inline" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: "6px 11px", fontSize: 12 }}
                  onClick={handleCheckUpdates}
                  disabled={checkingUpdates || installedMods.length === 0}
                >
                  {checkingUpdates ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                  {isRu ? "Проверить обновления" : "Check Updates"}
                </button>
                {updates.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: "6px 11px", fontSize: 12 }}
                    onClick={handleUpdateAll}
                    disabled={updatingAll}
                  >
                    {updatingAll ? <Loader2 size={14} className="spin" /> : <ArrowUpCircle size={14} />}
                    {isRu ? `Обновить все (${updates.length})` : `Update All (${updates.length})`}
                  </button>
                )}
              </div>
            ) : null}
          </div>

          {/* Campfire curated presets strip on Mods browse tab */}
          {subTab === "browse" && contentType === "mod" && (
            <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600 }}>
                {isRu ? "Быстрые наборы:" : "Quick Presets:"}
              </span>
              {CAMPFIRE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="chip-btn"
                  disabled={Boolean(installingPreset)}
                  onClick={() => handleInstallPreset(preset)}
                >
                  {installingPreset === preset.id && <Loader2 size={12} className="spin" />}
                  {isRu ? preset.labelRu : preset.labelEn}
                </button>
              ))}
            </div>
          )}

          {subTab === "browse" ? (
            <div>
              {loadingSearch && hits.length === 0 ? (
                <div
                  className="row-inline"
                  style={{
                    justifyContent: "center",
                    padding: 40,
                    color: "var(--text-secondary)",
                  }}
                >
                  <Loader2 size={18} className="spin" /> {t("mods.searching")}
                </div>
              ) : hits.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-title">{t("mods.nothingFound")}</div>
                  <div className="empty-desc">
                    {t("mods.nothingFoundDesc")} {activeProfile.mcVersion}.
                  </div>
                </div>
              ) : (
                <>
                  <div className="mods-list">
                    {hits.map((hit) => {
                      const installKey = `${activeProfile.id}:${contentType}:${hit.projectId}`;
                      const isInstalled =
                        contentType === "mod" && installedProjectIds.has(hit.projectId);
                      const isInstalling = !!installingIds[installKey];
                      return (
                        <div key={hit.projectId} className="mod-row">
                          {hit.iconUrl ? (
                            <img
                              className="mod-icon"
                              src={hit.iconUrl}
                              alt={hit.title}
                              loading="lazy"
                            />
                          ) : (
                            <div className="mod-icon">
                              <Package size={20} />
                            </div>
                          )}
                          <div className="mod-body">
                            <div className="mod-title-row">
                              <span className="mod-title">{hit.title}</span>
                              <span className="mod-author">
                                {t("mods.by")} {hit.author}
                              </span>
                            </div>
                            <div className="mod-desc">{hit.description}</div>
                            <div className="mod-stats">
                              <span>
                                {formatDownloads(hit.downloads)} {t("profiles.downloads")}
                              </span>
                              {hit.categories.slice(0, 3).map((c) => (
                                <span key={c} className="pill">
                                  {c}
                                </span>
                              ))}
                            </div>
                          </div>
                          {isInstalled ? (
                            <button className="btn btn-success" disabled>
                              <Check size={15} />
                              {t("common.installed")}
                            </button>
                          ) : (
                            <button
                              className="btn btn-primary"
                              disabled={isInstalling}
                              onClick={() => handleInstall(hit)}
                            >
                              {isInstalling ? (
                                <Loader2 size={15} className="spin" />
                              ) : (
                                <Download size={15} />
                              )}
                              {isInstalling ? t("common.installing") : t("common.install")}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {hits.length < totalHits && (
                    <div style={{ textAlign: "center", marginTop: 18 }}>
                      <button
                        className="btn btn-secondary"
                        disabled={loadingSearch}
                        onClick={() => runSearch(hits.length, true)}
                      >
                        {loadingSearch && <Loader2 size={15} className="spin" />}
                        {t("mods.loadMore")} ({hits.length} {t("launch.of")} {totalHits})
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : loadingInstalled ? (
            <div
              className="row-inline"
              style={{
                justifyContent: "center",
                padding: 40,
                color: "var(--text-secondary)",
              }}
            >
              <Loader2 size={18} className="spin" /> {t("mods.loadingInstalled")}
            </div>
          ) : contentType === "mod" ? (
            installedMods.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">
                  <Package size={26} />
                </div>
                <div className="empty-title">{t("mods.noModsTitle")}</div>
                <div className="empty-desc">{t("mods.noModsDesc")}</div>
                <button
                  className="btn btn-primary"
                  style={{ marginTop: 6 }}
                  onClick={() => setSubTab("browse")}
                >
                  {t("mods.openCatalog")}
                </button>
              </div>
            ) : (
              <div className="mods-list">
                {installedMods.map((mod) => {
                  const updateInfo = mod.projectId ? updatesByProject.get(mod.projectId) : undefined;
                  const confirming = confirmDeleteFile === mod.fileName;
                  return (
                    <div
                      key={mod.fileName}
                      className={`mod-row ${mod.enabled ? "" : "disabled-mod"}`}
                    >
                      {mod.iconUrl ? (
                        <img className="mod-icon" src={mod.iconUrl} alt={mod.name} />
                      ) : (
                        <div className="mod-icon">
                          <Package size={20} />
                        </div>
                      )}
                      <div className="mod-body">
                        <div className="mod-title-row">
                          <span className="mod-title">{mod.name}</span>
                          {mod.versionNumber && (
                            <span className="pill">{mod.versionNumber}</span>
                          )}
                          {updateInfo && (
                            <span className="pill" style={{ background: "rgba(249,115,22,0.18)", color: "var(--accent)" }}>
                              → {updateInfo.latestVersionNumber}
                            </span>
                          )}
                        </div>
                        <div className="mod-stats">
                          <span>{mod.fileName}</span>
                          <span>{formatSize(mod.sizeBytes, t("common.mb"), t("common.kb"))}</span>
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={mod.enabled}
                        title={mod.enabled ? t("mods.disable") : t("mods.enable")}
                        onChange={() => handleToggleMod(mod)}
                      />
                      <button
                        className={`btn ${confirming ? "btn-danger" : "btn-ghost btn-icon"}`}
                        title={
                          confirming
                            ? isRu
                              ? "Нажми ещё раз для удаления"
                              : "Click again to confirm delete"
                            : t("mods.deleteMod")
                        }
                        onClick={() => handleDeleteMod(mod)}
                      >
                        <Trash2 size={16} />
                        {confirming ? (isRu ? "Удалить?" : "Delete?") : null}
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          ) : contentFiles.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <Package size={26} />
              </div>
              <div className="empty-title">
                {isRu ? "Файлов пока нет" : "No files installed yet"}
              </div>
              <button
                className="btn btn-primary"
                style={{ marginTop: 6 }}
                onClick={() => setSubTab("browse")}
              >
                {t("mods.openCatalog")}
              </button>
            </div>
          ) : (
            <div className="mods-list">
              {contentFiles.map((item) => {
                const confirming = confirmDeleteFile === item.fileName;
                return (
                  <div
                    key={item.fileName}
                    className={`mod-row ${item.enabled ? "" : "disabled-mod"}`}
                  >
                    <div className="mod-icon">
                      <Package size={20} />
                    </div>
                    <div className="mod-body">
                      <div className="mod-title-row">
                        <span className="mod-title">{item.fileName}</span>
                      </div>
                      <div className="mod-stats">
                        <span>{formatSize(item.sizeBytes, t("common.mb"), t("common.kb"))}</span>
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={item.enabled}
                      title={item.enabled ? t("mods.disable") : t("mods.enable")}
                      onChange={() => handleToggleContent(item)}
                    />
                    <button
                      className={`btn ${confirming ? "btn-danger" : "btn-ghost btn-icon"}`}
                      onClick={() => handleDeleteContent(item)}
                    >
                      <Trash2 size={16} />
                      {confirming ? (isRu ? "Удалить?" : "Delete?") : null}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
});
