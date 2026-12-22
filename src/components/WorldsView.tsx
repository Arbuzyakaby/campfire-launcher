import { memo, useCallback, useEffect, useState } from "react";
import {
  Archive,
  Camera,
  FolderOpen,
  Globe,
  Loader2,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import { useI18n } from "../i18n";
import type { BackupInfo, Profile, ScreenshotInfo, WorldInfo } from "../types";

interface WorldsViewProps {
  profiles: Profile[];
  selectedProfileId: string | null;
  onSelectProfile: (id: string) => void;
  onToast: (type: "success" | "error" | "info", text: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 ** 3)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 ** 2)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function formatDate(iso: string | null, lang: "en" | "ru"): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(lang === "ru" ? "ru-RU" : "en-US", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export const WorldsView = memo(function WorldsView({
  profiles,
  selectedProfileId,
  onSelectProfile,
  onToast,
}: WorldsViewProps) {
  const { lang } = useI18n();
  const isRu = lang === "ru";

  const [subTab, setSubTab] = useState<"worlds" | "backups" | "screenshots">("worlds");
  const [worlds, setWorlds] = useState<WorldInfo[]>([]);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [screenshots, setScreenshots] = useState<ScreenshotInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const activeProfile =
    profiles.find((p) => p.id === selectedProfileId) ?? profiles[0] ?? null;

  const refresh = useCallback(async () => {
    if (!activeProfile) return;
    setLoading(true);
    try {
      const [w, b, s] = await Promise.all([
        api.listWorlds(activeProfile.id),
        api.listBackups(activeProfile.id),
        api.listScreenshots(activeProfile.id),
      ]);
      setWorlds(w);
      setBackups(b);
      setScreenshots(s);
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setLoading(false);
    }
  }, [activeProfile, onToast]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function handleBackup(worldFolder: string) {
    if (!activeProfile || busyKey) return;
    setBusyKey(`backup:${worldFolder}`);
    try {
      const info = await api.backupWorld(activeProfile.id, worldFolder);
      onToast(
        "success",
        isRu ? `Бэкап создан: ${info.fileName}` : `Backup created: ${info.fileName}`
      );
      await refresh();
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRestore(fileName: string) {
    if (!activeProfile || busyKey) return;
    setBusyKey(`restore:${fileName}`);
    try {
      await api.restoreBackup(activeProfile.id, fileName);
      onToast("success", isRu ? `Восстановлено из ${fileName}` : `Restored from ${fileName}`);
      await refresh();
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteBackup(fileName: string) {
    if (!activeProfile || busyKey) return;
    setBusyKey(`del-b:${fileName}`);
    try {
      await api.deleteBackup(activeProfile.id, fileName);
      setBackups((prev) => prev.filter((x) => x.fileName !== fileName));
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteScreenshot(fileName: string) {
    if (!activeProfile || busyKey) return;
    setBusyKey(`del-s:${fileName}`);
    try {
      await api.deleteScreenshot(activeProfile.id, fileName);
      setScreenshots((prev) => prev.filter((x) => x.fileName !== fileName));
    } catch (e) {
      onToast("error", String(e));
    } finally {
      setBusyKey(null);
    }
  }

  if (!activeProfile) {
    return (
      <div className="empty-state view-enter">
        <Globe size={32} style={{ opacity: 0.4 }} />
        <p>{isRu ? "Сначала создай сборку Minecraft" : "Create a Minecraft instance first"}</p>
      </div>
    );
  }

  return (
    <div className="view-enter">
      <div className="toolbar" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div className="row-inline" style={{ gap: 8, flexWrap: "wrap" }}>
          <select
            className="input"
            aria-label={isRu ? "Выбор сборки" : "Select instance"}
            value={activeProfile.id}
            onChange={(e) => onSelectProfile(e.target.value)}
            style={{ minWidth: 180, height: 34 }}
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.mcVersion})
              </option>
            ))}
          </select>

          <div className="segmented" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "worlds"}
              className={`segmented-btn ${subTab === "worlds" ? "active" : ""}`}
              style={{ padding: "5px 12px", fontSize: 12.5 }}
              onClick={() => setSubTab("worlds")}
            >
              <Globe size={13} style={{ marginRight: 5 }} />
              {isRu ? `Миры (${worlds.length})` : `Worlds (${worlds.length})`}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "backups"}
              className={`segmented-btn ${subTab === "backups" ? "active" : ""}`}
              style={{ padding: "5px 12px", fontSize: 12.5 }}
              onClick={() => setSubTab("backups")}
            >
              <Archive size={13} style={{ marginRight: 5 }} />
              {isRu ? `Бэкапы (${backups.length})` : `Backups (${backups.length})`}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "screenshots"}
              className={`segmented-btn ${subTab === "screenshots" ? "active" : ""}`}
              style={{ padding: "5px 12px", fontSize: 12.5 }}
              onClick={() => setSubTab("screenshots")}
            >
              <Camera size={13} style={{ marginRight: 5 }} />
              {isRu ? `Скриншоты (${screenshots.length})` : `Screenshots (${screenshots.length})`}
            </button>
          </div>
        </div>

        <div className="row-inline" style={{ gap: 6 }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "6px 10px", fontSize: 12 }}
            onClick={() =>
              api
                .openFolder(
                  subTab === "backups" ? "backups" : subTab === "screenshots" ? "screenshots" : "saves",
                  activeProfile.id
                )
                .catch((e) => onToast("error", String(e)))
            }
          >
            <FolderOpen size={14} />
            {isRu ? "Папка" : "Folder"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "6px 10px", fontSize: 12 }}
            onClick={refresh}
            disabled={loading}
          >
            {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            {isRu ? "Обновить" : "Refresh"}
          </button>
        </div>
      </div>

      {/* Worlds tab */}
      {subTab === "worlds" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {worlds.length === 0 ? (
            <div className="empty-state">
              <Globe size={28} style={{ opacity: 0.35 }} />
              <p>{isRu ? "Сохранённых миров пока нет" : "No saved worlds yet"}</p>
            </div>
          ) : (
            worlds.map((w) => (
              <div
                key={w.folderName}
                className="mod-row"
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                  {w.iconBase64 ? (
                    <img
                      src={w.iconBase64}
                      alt={w.name}
                      style={{ width: 42, height: 42, borderRadius: 8, imageRendering: "pixelated" }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 8,
                        background: "rgba(249,115,22,0.14)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Globe size={20} style={{ color: "var(--accent)" }} />
                    </div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{w.name}</div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {formatBytes(w.sizeBytes)} · {formatDate(w.lastModified, lang)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: "7px 12px", fontSize: 12.5, flexShrink: 0 }}
                  disabled={busyKey === `backup:${w.folderName}`}
                  onClick={() => handleBackup(w.folderName)}
                >
                  {busyKey === `backup:${w.folderName}` ? (
                    <Loader2 size={14} className="spin" />
                  ) : (
                    <Archive size={14} />
                  )}
                  {isRu ? "Бэкап" : "Backup"}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Backups tab */}
      {subTab === "backups" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {backups.length === 0 ? (
            <div className="empty-state">
              <Archive size={28} style={{ opacity: 0.35 }} />
              <p>{isRu ? "Резервных копий пока нет" : "No backups yet"}</p>
            </div>
          ) : (
            backups.map((b) => (
              <div
                key={b.fileName}
                className="mod-row"
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{b.fileName}</div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    {formatBytes(b.sizeBytes)} · {formatDate(b.createdAt, lang)}
                  </div>
                </div>
                <div className="row-inline" style={{ gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: "6px 10px", fontSize: 12 }}
                    disabled={busyKey === `restore:${b.fileName}`}
                    onClick={() => handleRestore(b.fileName)}
                  >
                    <RotateCcw size={13} />
                    {isRu ? "Восстановить" : "Restore"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={isRu ? "Удалить бэкап" : "Delete backup"}
                    onClick={() => handleDeleteBackup(b.fileName)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Screenshots tab */}
      {subTab === "screenshots" && (
        <>
          {screenshots.length === 0 ? (
            <div className="empty-state">
              <Camera size={28} style={{ opacity: 0.35 }} />
              <p>{isRu ? "Скриншотов пока нет (нажми F2 в игре)" : "No screenshots yet (press F2 in-game)"}</p>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
                gap: 12,
              }}
            >
              {screenshots.map((s) => (
                <div
                  key={s.fileName}
                  className="mod-row"
                  style={{ padding: 8, display: "flex", flexDirection: "column", gap: 6 }}
                >
                  {s.dataUrl ? (
                    <img
                      src={s.dataUrl}
                      alt={s.fileName}
                      onClick={() => setPreviewUrl(s.dataUrl)}
                      style={{
                        width: "100%",
                        height: 125,
                        objectFit: "cover",
                        borderRadius: 8,
                        cursor: "zoom-in",
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: "100%",
                        height: 125,
                        borderRadius: 8,
                        background: "rgba(255,255,255,0.05)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Camera size={22} style={{ opacity: 0.4 }} />
                    </div>
                  )}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {s.fileName}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {formatBytes(s.sizeBytes)}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={isRu ? "Удалить скриншот" : "Delete screenshot"}
                      onClick={() => handleDeleteScreenshot(s.fileName)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {previewUrl && (
            <div
              className="modal-backdrop"
              onClick={() => setPreviewUrl(null)}
              style={{ cursor: "zoom-out" }}
            >
              <img
                src={previewUrl}
                alt="Preview"
                style={{ maxWidth: "90vw", maxHeight: "88vh", borderRadius: 12, boxShadow: "0 20px 60px rgba(0,0,0,0.6)" }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
});
