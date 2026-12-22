import { memo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useI18n } from "../i18n";
import type { UpdateInfo, UpdateProgress } from "../types";

interface Props {
  updateInfo: UpdateInfo;
  installing: boolean;
  progress: UpdateProgress | null;
  onInstall: () => void;
  onDismiss: () => void;
}

function formatBytes(bytes: number, mbLabel: string, kbLabel: string): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} ${mbLabel}`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} ${kbLabel}`;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={i}
          style={{
            background: "rgba(255,255,255,0.08)",
            padding: "1px 5px",
            borderRadius: 4,
            fontSize: "0.9em",
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return <span key={i}>{part}</span>;
  });
}

function renderReleaseNotes(markdown: string) {
  const lines = markdown.trim().split(/\r?\n/);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return <div key={idx} style={{ height: 4 }} />;
        if (line.startsWith("### ")) {
          return (
            <div key={idx} style={{ fontWeight: 700, fontSize: 12.5, marginTop: 4 }}>
              {renderInlineMarkdown(line.slice(4))}
            </div>
          );
        }
        if (line.startsWith("## ") || line.startsWith("# ")) {
          const text = line.replace(/^#{1,2}\s+/, "");
          return (
            <div key={idx} style={{ fontWeight: 800, fontSize: 13.5, marginTop: 6 }}>
              {renderInlineMarkdown(text)}
            </div>
          );
        }
        if (line.startsWith("- ") || line.startsWith("* ")) {
          return (
            <div key={idx} style={{ paddingLeft: 12, display: "flex", gap: 6, fontSize: 12.5 }}>
              <span style={{ opacity: 0.6 }}>•</span>
              <span>{renderInlineMarkdown(line.slice(2))}</span>
            </div>
          );
        }
        return (
          <div key={idx} style={{ fontSize: 12.5 }}>
            {renderInlineMarkdown(line)}
          </div>
        );
      })}
    </div>
  );
}

export const UpdateBanner = memo(function UpdateBanner({
  updateInfo,
  installing,
  progress,
  onInstall,
  onDismiss,
}: Props) {
  const { t, lang } = useI18n();
  const [showNotes, setShowNotes] = useState(false);

  const percent = progress ? Math.max(0, Math.min(100, Math.round(progress.percent))) : 0;
  const hasTotal = Boolean(progress && progress.totalBytes > 0);

  return (
    <div
      className="update-banner"
      role="region"
      aria-label={lang === "ru" ? "Доступно обновление" : "Update available"}
    >
      <div className="update-banner-main">
        <div className="update-banner-icon">
          <Sparkles size={18} />
        </div>

        <div className="update-banner-copy">
          <div className="update-banner-title-row">
            <span className="update-banner-title">
              {t("update.available")} v{updateInfo.latestVersion}
            </span>
            <span className="update-version-badge">
              v{updateInfo.currentVersion} → v{updateInfo.latestVersion}
            </span>
            {updateInfo.assetSize ? (
              <span className="update-size-meta">
                {formatBytes(updateInfo.assetSize, t("common.mb"), t("common.kb"))}
              </span>
            ) : null}
          </div>
          <div className="update-banner-sub">
            {installing
              ? progress?.stage ?? t("launch.preparing")
              : t("update.sub")}
          </div>
        </div>

        <div className="update-banner-actions">
          {updateInfo.releaseNotes.trim() && !installing && (
            <button
              type="button"
              className="btn btn-ghost update-notes-btn"
              onClick={() => setShowNotes((v) => !v)}
            >
              {t("update.whatsNew")}
              {showNotes ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          )}

          {updateInfo.downloadUrl && updateInfo.assetName ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: "8px 15px", fontSize: 12.5 }}
              disabled={installing}
              onClick={onInstall}
            >
              {installing ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <Download size={14} />
              )}
              {installing ? `${percent}%` : t("update.installBtn")}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: "8px 15px", fontSize: 12.5 }}
              onClick={() => openUrl(updateInfo.releaseUrl).catch((e) => console.error(e))}
            >
              <ExternalLink size={14} />
              {t("update.openRelease")}
            </button>
          )}

          {!installing && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label={
                lang === "ru"
                  ? "Скрыть уведомление об обновлении"
                  : "Dismiss update notification"
              }
              onClick={onDismiss}
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {installing && (
        <div className="update-progress-wrap">
          <progress
            className="cf-progress cf-progress-compact"
            max={100}
            value={hasTotal ? Math.max(0, Math.min(100, progress!.percent)) : undefined}
          />
          <div className="update-progress-meta">
            <span>{progress?.stage ?? t("common.downloading")}</span>
            <span>
              {hasTotal
                ? `${formatBytes(progress!.downloadedBytes, t("common.mb"), t("common.kb"))} / ${formatBytes(
                    progress!.totalBytes,
                    t("common.mb"),
                    t("common.kb")
                  )} (${percent}%)`
                : "..."}
            </span>
          </div>
        </div>
      )}

      {showNotes && !installing && updateInfo.releaseNotes.trim() && (
        <div className="update-notes-box">
          {renderReleaseNotes(updateInfo.releaseNotes)}
        </div>
      )}
    </div>
  );
});
