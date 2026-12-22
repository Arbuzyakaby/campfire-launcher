import { useEffect, useState } from "react";
import { Loader2, Save, X } from "lucide-react";
import { api } from "../api";
import { useI18n } from "../i18n";
import type { JavaInfo, Profile, ProfilePatch } from "../types";

interface EditProfileModalProps {
  profile: Profile;
  onClose: () => void;
  onSaved: (updated: Profile) => void;
  onError: (msg: string) => void;
}

const COLORS = [
  "#f97316",
  "#ea580c",
  "#f59e0b",
  "#10b981",
  "#0ea5e9",
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
];

export function EditProfileModal({
  profile,
  onClose,
  onSaved,
  onError,
}: EditProfileModalProps) {
  const { lang } = useI18n();
  const isRu = lang === "ru";

  const [name, setName] = useState(profile.name);
  const [iconColor, setIconColor] = useState(profile.iconColor);
  const [useCustomRam, setUseCustomRam] = useState(profile.ramMb != null);
  const [ramMb, setRamMb] = useState(profile.ramMb ?? 4096);
  const [javaPath, setJavaPath] = useState(profile.javaPath ?? "");
  const [customJvmArgs, setCustomJvmArgs] = useState(profile.customJvmArgs ?? "");
  const [notes, setNotes] = useState(profile.notes ?? "");
  const [useCustomRes, setUseCustomRes] = useState(
    profile.windowWidth != null || profile.fullscreen != null
  );
  const [windowWidth, setWindowWidth] = useState(profile.windowWidth ?? 1280);
  const [windowHeight, setWindowHeight] = useState(profile.windowHeight ?? 720);
  const [fullscreen, setFullscreen] = useState(profile.fullscreen ?? false);
  const [javas, setJavas] = useState<JavaInfo[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .detectJava(false)
      .then((list) => {
        if (active) setJavas(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const patch: ProfilePatch = {
        name: name.trim(),
        iconColor,
        notes: notes.trim(),
      };
      if (useCustomRam) {
        patch.ramMb = ramMb;
      } else {
        patch.clearRam = true;
      }
      if (javaPath.trim()) {
        patch.javaPath = javaPath.trim();
      } else {
        patch.clearJava = true;
      }
      if (customJvmArgs.trim()) {
        patch.customJvmArgs = customJvmArgs.trim();
      } else {
        patch.clearJvmArgs = true;
      }
      if (useCustomRes) {
        patch.windowWidth = windowWidth;
        patch.windowHeight = windowHeight;
        patch.fullscreen = fullscreen;
      } else {
        patch.clearResolution = true;
      }

      const updated = await api.updateProfile(profile.id, patch);
      onSaved(updated);
      onClose();
    } catch (err) {
      onError(String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isRu ? "Редактирование сборки" : "Edit Instance"}
      onClick={() => !saving && onClose()}
    >
      <div
        className="modal-card"
        style={{ maxWidth: 540, width: "100%" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 style={{ margin: 0 }}>
              {isRu ? "Настройки сборки" : "Instance Settings"}
            </h3>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {profile.mcVersion} · {profile.loader.toUpperCase()}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label={isRu ? "Закрыть" : "Close"}
            onClick={onClose}
            disabled={saving}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="field">
            <label className="field-label" htmlFor="edit-profile-name">
              {isRu ? "Название" : "Name"}
            </label>
            <input
              id="edit-profile-name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={48}
              required
            />
          </div>

          <div className="field">
            <span className="field-label">{isRu ? "Цвет иконки" : "Icon color"}</span>
            <div style={{ display: "flex", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`${isRu ? "Цвет" : "Color"} ${c}`}
                  onClick={() => setIconColor(c)}
                  style={{
                    width: 26,
                    height: 26,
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

          <div className="field">
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={useCustomRam}
                onChange={(e) => setUseCustomRam(e.target.checked)}
              />
              {isRu ? "Индивидуальный объём RAM" : "Custom RAM override"}
            </label>
            {useCustomRam && (
              <div style={{ marginTop: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                  <span>{isRu ? "Выделено" : "Allocated"}</span>
                  <strong>{(ramMb / 1024).toFixed(1)} {isRu ? "ГБ" : "GB"} ({ramMb} MB)</strong>
                </div>
                <input
                  type="range"
                  min={1024}
                  max={32768}
                  step={512}
                  value={ramMb}
                  onChange={(e) => setRamMb(Number(e.target.value))}
                  style={{ width: "100%" }}
                />
              </div>
            )}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="edit-profile-java">
              {isRu ? "Java (пусто = автовыбор)" : "Java override (empty = auto)"}
            </label>
            <input
              id="edit-profile-java"
              className="input"
              list="edit-profile-java-list"
              value={javaPath}
              onChange={(e) => setJavaPath(e.target.value)}
              placeholder={isRu ? "Использовать глобальную / авто" : "Use global / auto-select"}
            />
            <datalist id="edit-profile-java-list">
              {javas.map((j) => (
                <option key={j.path} value={j.path}>
                  {j.vendor} {j.majorVersion ?? ""}
                </option>
              ))}
            </datalist>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="edit-profile-jvm">
              {isRu ? "Кастомные JVM-аргументы" : "Custom JVM arguments"}
            </label>
            <input
              id="edit-profile-jvm"
              className="input"
              value={customJvmArgs}
              onChange={(e) => setCustomJvmArgs(e.target.value)}
              placeholder="-XX:+UseZGC -XX:+ZGenerational"
            />
          </div>

          <div className="field">
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={useCustomRes}
                onChange={(e) => setUseCustomRes(e.target.checked)}
              />
              {isRu ? "Своё разрешение окна" : "Custom window resolution"}
            </label>
            {useCustomRes && (
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, flexWrap: "wrap" }}>
                <input
                  type="number"
                  className="input"
                  style={{ width: 96 }}
                  min={640}
                  max={3840}
                  value={windowWidth}
                  onChange={(e) => setWindowWidth(Number(e.target.value))}
                  disabled={fullscreen}
                />
                <span>×</span>
                <input
                  type="number"
                  className="input"
                  style={{ width: 96 }}
                  min={480}
                  max={2160}
                  value={windowHeight}
                  onChange={(e) => setWindowHeight(Number(e.target.value))}
                  disabled={fullscreen}
                />
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                  <input
                    type="checkbox"
                    checked={fullscreen}
                    onChange={(e) => setFullscreen(e.target.checked)}
                  />
                  {isRu ? "Полный экран" : "Fullscreen"}
                </label>
              </div>
            )}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="edit-profile-notes">
              {isRu ? "Заметки" : "Notes"}
            </label>
            <textarea
              id="edit-profile-notes"
              className="input"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isRu ? "Например: мир для игры с друзьями..." : "e.g. SMP server pack with friends..."}
              style={{ resize: "vertical" }}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              {isRu ? "Отмена" : "Cancel"}
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || !name.trim()}>
              {saving ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
              {isRu ? "Сохранить" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
