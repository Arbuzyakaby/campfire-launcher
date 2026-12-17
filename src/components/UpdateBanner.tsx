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

export const UpdateBanner = memo(function UpdateBanner({
  updateInfo,
  installing,
  progress,
  onInstall,
  onDismiss,
}: Props) {
  const { t } = useI18n();
  const [showNotes, setShowNotes] = useState(false);

  const percent = progress ? Math.round(progress.percent) : 0;
  const hasTotal = Boolean(progress && progress.totalBytes > 0);

  return (
    <div className="update-banner" role="region" aria-label="Доступно обновление">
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
              onClick={() => openUrl(updateInfo.releaseUrl).catch(() => {})}
            >
              <ExternalLink size={14} />
              {t("update.openRelease")}
            </button>
          )}

          {!installing && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Скрыть уведомление об обновлении"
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
            value={hasTotal ? progress!.percent : undefined}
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
          {updateInfo.releaseNotes.trim()}
        </div>
      )}
    </div>
  );
});
