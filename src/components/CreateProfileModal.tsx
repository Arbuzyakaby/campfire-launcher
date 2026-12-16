import { useEffect, useMemo, useState } from "react";
import { Loader2, X } from "lucide-react";
import { api } from "../api";
import type { LoaderType, McVersionSummary, Profile } from "../types";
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

interface Props {
  onClose: () => void;
  onCreated: (profile: Profile) => void;
  onError: (msg: string) => void;
}

export function CreateProfileModal({ onClose, onCreated, onError }: Props) {
  const [name, setName] = useState("");
  const [loader, setLoader] = useState<LoaderType>("fabric");
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [versions, setVersions] = useState<McVersionSummary[]>([]);
  const [mcVersion, setMcVersion] = useState("");
  const [loaderVersions, setLoaderVersions] = useState<string[]>([]);
  const [loaderVersion, setLoaderVersion] = useState<string>("");
  const [iconColor, setIconColor] = useState(COLORS[0]);
  const [loadingVersions, setLoadingVersions] = useState(true);
  const [loadingLoader, setLoadingLoader] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getMcVersions()
      .then((list) => {
        if (!active) return;
        setVersions(list);
        const firstRelease = list.find((v) => v.versionType === "release");
        if (firstRelease) {
          setMcVersion(firstRelease.id);
        } else if (list[0]) {
          setMcVersion(list[0].id);
        }
      })
      .catch((e) => onError(String(e)))
      .finally(() => {
        if (active) setLoadingVersions(false);
      });
    return () => {
      active = false;
    };
  }, [onError]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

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

  const filteredVersions = useMemo(
    () =>
      showSnapshots
        ? versions
        : versions.filter((v) => v.versionType === "release"),
    [showSnapshots, versions]
  );

  // If snapshots are turned off while a snapshot is selected, switch to the first visible version
  useEffect(() => {
    if (
      filteredVersions.length > 0 &&
      mcVersion &&
      !filteredVersions.some((v) => v.id === mcVersion)
    ) {
      setMcVersion(filteredVersions[0].id);
    }
  }, [filteredVersions, mcVersion]);

  const loaderDisplayName =
    loader === "fabric"
      ? "Fabric"
      : loader === "neoforge"
      ? "NeoForge"
      : "Vanilla";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const finalName = name.trim() || `${loaderDisplayName} ${mcVersion}`;
    if (!mcVersion) {
      onError("Выберите версию Minecraft");
      return;
    }
    if (loader !== "vanilla" && !loaderVersion) {
      onError(`${loaderDisplayName} не поддерживает версию ${mcVersion}`);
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
      });
      onCreated(created);
    } catch (err) {
      onError(String(err));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <h2 style={{ fontSize: 18, fontWeight: 700 }}>Новая сборка</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="form-group">
          <label className="form-label">Название сборки</label>
          <input
            className="input"
            placeholder={
              mcVersion
                ? `${loaderDisplayName} ${mcVersion}`
                : "Например: Уютное выживание"
            }
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>

        <div className="form-group">
          <label className="form-label">Загрузчик</label>
          <div className="segmented" style={{ width: "100%" }}>
            <button
              type="button"
              style={{ flex: 1 }}
              className={`segmented-btn ${loader === "fabric" ? "active" : ""}`}
              onClick={() => setLoader("fabric")}
            >
              Fabric
            </button>
            <button
              type="button"
              style={{ flex: 1 }}
              className={`segmented-btn ${loader === "neoforge" ? "active" : ""}`}
              onClick={() => setLoader("neoforge")}
            >
              NeoForge
            </button>
            <button
              type="button"
              style={{ flex: 1 }}
              className={`segmented-btn ${loader === "vanilla" ? "active" : ""}`}
              onClick={() => setLoader("vanilla")}
            >
              Vanilla
            </button>
          </div>
        </div>

        <div className="form-group">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <label className="form-label">Версия Minecraft</label>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 12,
                color: "var(--text-secondary)",
              }}
            >
              <span>Снапшоты</span>
              <ToggleSwitch
                checked={showSnapshots}
                label="Показать снапшоты"
                onChange={setShowSnapshots}
              />
            </div>
          </div>
          {loadingVersions ? (
            <div className="row-inline" style={{ fontSize: 13, color: "var(--text-muted)" }}>
              <Loader2 size={15} className="spin" /> Загрузка версий Mojang...
            </div>
          ) : (
            <select
              className="select"
              value={mcVersion}
              onChange={(e) => setMcVersion(e.target.value)}
            >
              {filteredVersions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id} {v.versionType !== "release" ? `(${v.versionType})` : ""}
                </option>
              ))}
            </select>
          )}
        </div>

        {loader !== "vanilla" && (
          <div className="form-group">
            <label className="form-label">
              Версия {loaderDisplayName}
            </label>
            {loadingLoader ? (
              <div className="row-inline" style={{ fontSize: 13, color: "var(--text-muted)" }}>
                <Loader2 size={15} className="spin" /> Поиск версий {loaderDisplayName}...
              </div>
            ) : loaderVersions.length > 0 ? (
              <select
                className="select"
                value={loaderVersion}
                onChange={(e) => setLoaderVersion(e.target.value)}
              >
                {loaderVersions.map((ver) => (
                  <option key={ver} value={ver}>
                    {ver}
                  </option>
                ))}
              </select>
            ) : (
              <div style={{ fontSize: 12.5, color: "var(--danger)" }}>
                Для версии {mcVersion} не найден {loaderDisplayName}
              </div>
            )}
          </div>
        )}

        <div className="form-group">
          <label className="form-label">Цвет иконки</label>
          <div className="color-swatches">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`swatch ${iconColor === c ? "selected" : ""}`}
                style={{ background: c }}
                onClick={() => setIconColor(c)}
              />
            ))}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            marginTop: 4,
          }}
        >
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Отмена
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={creating || loadingVersions || loadingLoader}
          >
            {creating && <Loader2 size={15} className="spin" />}
            Создать сборку
          </button>
        </div>
      </form>
    </div>
  );
}
