import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Download,
  Loader2,
  Package,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import type { InstalledMod, ModrinthHit, Profile } from "../types";
import { ToggleSwitch } from "./Controls";

interface Props {
  profiles: Profile[];
  selectedProfileId: string | null;
  onSelectProfile: (id: string) => void;
  onCreateProfileClick: () => void;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

function formatDownloads(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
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
}: Props) {
  const moddableProfiles = useMemo(
    () =>
      profiles.filter(
        (p) => p.loader === "fabric" || p.loader === "neoforge"
      ),
    [profiles]
  );
  const activeProfile = useMemo(
    () =>
      moddableProfiles.find((p) => p.id === selectedProfileId) ??
      moddableProfiles[0] ??
      null,
    [moddableProfiles, selectedProfileId]
  );

  const activeProfileId = activeProfile?.id ?? null;
  const activeMcVersion = activeProfile?.mcVersion ?? null;
  const activeLoader = activeProfile?.loader ?? null;

  const [subTab, setSubTab] = useState<"browse" | "installed">("browse");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [sort, setSort] = useState("downloads");
  const [hits, setHits] = useState<ModrinthHit[]>([]);
  const [totalHits, setTotalHits] = useState(0);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [installingIds, setInstallingIds] = useState<Record<string, boolean>>({});
  const [installedMods, setInstalledMods] = useState<InstalledMod[]>([]);
  const [loadingInstalled, setLoadingInstalled] = useState(false);

  const searchSeqRef = useRef(0);
  const installedSeqRef = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 280);
    return () => clearTimeout(t);
  }, [query]);

  const refreshInstalled = useCallback(async () => {
    if (!activeProfileId) {
      setInstalledMods([]);
      return;
    }
    const seq = ++installedSeqRef.current;
    setLoadingInstalled(true);
    try {
      const list = await api.getInstalledMods(activeProfileId);
      if (seq === installedSeqRef.current) {
        setInstalledMods(list);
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
  }, [activeProfileId, onToast]);

  useEffect(() => {
    refreshInstalled();
  }, [refreshInstalled]);

  const runSearch = useCallback(
    async (offset = 0, append = false) => {
      if (!activeMcVersion || !activeLoader) return;
      const cacheKey = `${activeMcVersion}|${activeLoader}|${sort}|${debouncedQuery}`;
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
          loader: activeLoader,
          sort,
          offset,
          limit: 20,
        });
        if (seq !== searchSeqRef.current) return;
        setHits((prev) => {
          const next = append ? [...prev, ...res.hits] : res.hits;
          if (!append && offset === 0) {
            searchCache.set(cacheKey, {
              ts: Date.now(),
              hits: next,
              totalHits: res.totalHits,
            });
          }
          return next;
        });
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
    [activeMcVersion, activeLoader, debouncedQuery, sort, onToast]
  );

  useEffect(() => {
    if (activeMcVersion && activeLoader && subTab === "browse") {
      runSearch(0, false);
    }
  }, [activeMcVersion, activeLoader, debouncedQuery, sort, subTab, runSearch]);

  const installedProjectIds = useMemo(
    () =>
      new Set(
        installedMods.map((m) => m.projectId).filter(Boolean) as string[]
      ),
    [installedMods]
  );

  async function handleInstall(hit: ModrinthHit) {
    if (!activeProfile) return;
    setInstallingIds((prev) => ({ ...prev, [hit.projectId]: true }));
    try {
      const res = await api.installModrinthMod(activeProfile.id, hit.projectId);
      if (res.installed.length > 1) {
        onToast(
          "success",
          `Установлено: ${res.installed.join(", ")} (включая зависимости)`
        );
      } else if (res.installed.length === 1) {
        onToast("success", `Мод «${res.installed[0]}» установлен`);
      } else {
        onToast("info", `Мод «${hit.title}» уже установлен`);
      }
      await refreshInstalled();
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setInstallingIds((prev) => ({ ...prev, [hit.projectId]: false }));
    }
  }

  async function handleToggle(mod: InstalledMod) {
    if (!activeProfile) return;
    try {
      await api.toggleInstalledMod(activeProfile.id, mod.fileName);
      await refreshInstalled();
    } catch (e) {
      onToast("error", String(e));
    }
  }

  async function handleDelete(mod: InstalledMod) {
    if (!activeProfile) return;
    try {
      await api.deleteInstalledMod(activeProfile.id, mod.fileName);
      onToast("info", `Мод «${mod.name}» удалён`);
      await refreshInstalled();
    } catch (e) {
      onToast("error", String(e));
    }
  }

  if (!activeProfile) {
    return (
      <div className="view-enter">
        <div className="empty-state">
          <div className="empty-icon">
            <Sparkles size={28} />
          </div>
          <div className="empty-title">Нужна сборка с модами</div>
          <div className="empty-desc">
            Чтобы устанавливать моды из каталога Modrinth, сначала создай сборку с
            загрузчиком Fabric или NeoForge.
          </div>
          <button
            className="btn btn-primary"
            style={{ marginTop: 6 }}
            onClick={onCreateProfileClick}
          >
            Создать сборку
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="view-enter">
      <div className="toolbar">
        <select
          className="select"
          value={activeProfile.id}
          onChange={(e) => onSelectProfile(e.target.value)}
        >
          {moddableProfiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.mcVersion} · {p.loader === "neoforge" ? "NeoForge" : "Fabric"})
            </option>
          ))}
        </select>

        <div className="segmented">
          <button
            className={`segmented-btn ${subTab === "browse" ? "active" : ""}`}
            onClick={() => setSubTab("browse")}
          >
            Каталог Modrinth
          </button>
          <button
            className={`segmented-btn ${subTab === "installed" ? "active" : ""}`}
            onClick={() => setSubTab("installed")}
          >
            Установленные ({installedMods.length})
          </button>
        </div>

        {subTab === "browse" && (
          <>
            <div className="search-wrap">
              <Search size={15} className="search-icon" />
              <input
                className="input"
                placeholder="Поиск модов (Sodium, Iris, Lithium, JEI...)"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <select
              className="select"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="downloads">По скачиваниям</option>
              <option value="relevance">По релевантности</option>
              <option value="follows">Популярные</option>
              <option value="updated">Недавно обновлённые</option>
              <option value="newest">Новые</option>
            </select>
          </>
        )}
      </div>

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
              <Loader2 size={18} className="spin" /> Поиск модов в Modrinth...
            </div>
          ) : hits.length === 0 ? (
            <div className="empty-state">
              <div className="empty-title">Ничего не найдено</div>
              <div className="empty-desc">
                Попробуй изменить запрос или проверь, есть ли моды для версии{" "}
                {activeProfile.mcVersion}.
              </div>
            </div>
          ) : (
            <>
              <div className="mods-list">
                {hits.map((hit) => {
                  const isInstalled = installedProjectIds.has(hit.projectId);
                  const isInstalling = !!installingIds[hit.projectId];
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
                          <span className="mod-author">от {hit.author}</span>
                        </div>
                        <div className="mod-desc">{hit.description}</div>
                        <div className="mod-stats">
                          <span>{formatDownloads(hit.downloads)} скачиваний</span>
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
                          Установлен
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
                          {isInstalling ? "Установка..." : "Установить"}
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
                    Загрузить ещё ({hits.length} из {totalHits})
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
          <Loader2 size={18} className="spin" /> Загрузка списка модов...
        </div>
      ) : installedMods.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Package size={26} />
          </div>
          <div className="empty-title">Модов пока нет</div>
          <div className="empty-desc">
            Перейди во вкладку «Каталог Modrinth» и установи нужные моды в один клик,
            или просто закинь `.jar` файлы в папку mods.
          </div>
          <button
            className="btn btn-primary"
            style={{ marginTop: 6 }}
            onClick={() => setSubTab("browse")}
          >
            Открыть каталог Modrinth
          </button>
        </div>
      ) : (
        <div className="mods-list">
          {installedMods.map((mod) => (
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
                </div>
                <div className="mod-stats">
                  <span>{mod.fileName}</span>
                  <span>{formatSize(mod.sizeBytes)}</span>
                </div>
              </div>
              <ToggleSwitch
                checked={mod.enabled}
                title={mod.enabled ? "Отключить мод" : "Включить мод"}
                onChange={() => handleToggle(mod)}
              />
              <button
                className="btn btn-ghost btn-icon"
                title="Удалить мод"
                onClick={() => handleDelete(mod)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
