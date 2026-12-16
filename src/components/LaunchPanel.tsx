import { memo, useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Square,
  Terminal,
} from "lucide-react";
import type { GameStatusEvent, LaunchProgress, Profile } from "../types";
import { ProgressRing } from "./Controls";

interface LaunchPanelProps {
  gameStatus: GameStatusEvent;
  progress: LaunchProgress | null;
  profile: Profile | null;
  onOpenConsole: () => void;
  onStop: () => void;
}

const PIPELINE_STEPS = [
  { id: "profile", label: "Профиль" },
  { id: "libs", label: "Библиотеки" },
  { id: "assets", label: "Ресурсы" },
  { id: "launch", label: "Запуск" },
];

function inferStepIndex(stage: string | undefined): number {
  if (!stage) return 0;
  const s = stage.toLowerCase();
  if (s.includes("запуск minecraft")) return 3;
  if (s.includes("ресурс") || s.includes("ассет")) return 2;
  if (
    s.includes("библиотек") ||
    s.includes("клиент") ||
    s.includes("neoforge") ||
    s.includes("fabric") ||
    s.includes("процессор")
  ) {
    return 1;
  }
  return 0;
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function loaderLabel(loader: Profile["loader"]): string {
  if (loader === "fabric") return "Fabric";
  if (loader === "neoforge") return "NeoForge";
  return "Vanilla";
}

export const LaunchPanel = memo(function LaunchPanel({
  gameStatus,
  progress,
  profile,
  onOpenConsole,
  onStop,
}: LaunchPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const isPreparing = gameStatus.status === "preparing";
  const isRunning = gameStatus.status === "running";

  useEffect(() => {
    if (!isPreparing) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [isPreparing]);

  if (gameStatus.status === "idle") return null;

  if (isRunning) {
    return (
      <div className="status-bar status-bar-running" role="status" aria-live="polite">
        <span className="status-dot" />
        <div className="status-running-info">
          <span className="status-running-title">
            Игра запущена: {profile?.name ?? "Minecraft"}
          </span>
          {profile && (
            <span className="status-running-meta">
              {profile.mcVersion} · {loaderLabel(profile.loader)}
            </span>
          )}
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ padding: "6px 12px" }}
          onClick={onOpenConsole}
        >
          <Terminal size={14} />
          Логи
        </button>
        <button
          type="button"
          className="btn btn-danger"
          style={{ padding: "6px 12px" }}
          onClick={onStop}
        >
          <Square size={13} />
          Остановить
        </button>
      </div>
    );
  }

  const stageText = progress?.stage || "Подготовка к запуску...";
  const hasCounts = Boolean(progress && progress.total > 0);
  const percent = hasCounts ? Math.round(progress!.percent) : 0;
  const activeStep = inferStepIndex(progress?.stage);

  if (collapsed) {
    return (
      <div className="status-bar launch-bar-compact" role="status" aria-live="polite">
        <ProgressRing value={percent} size={34} />
        <div className="launch-compact-text">
          <span className="launch-compact-title">
            {profile?.name ?? "Minecraft"} — {stageText}
          </span>
          <progress
            className="cf-progress cf-progress-compact"
            max={100}
            value={hasCounts ? progress!.percent : undefined}
            aria-label={stageText}
          />
        </div>
        <span className="launch-counter">
          {hasCounts ? `${progress!.current} / ${progress!.total}` : formatElapsed(elapsedSec)}
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          title="Развернуть меню загрузки"
          onClick={() => setCollapsed(false)}
        >
          <ChevronUp size={16} />
        </button>
      </div>
    );
  }

  return (
    <section className="launch-panel" role="status" aria-live="polite">
      <div className="launch-panel-header">
        <div className="launch-panel-identity">
          <div
            className="launch-profile-badge"
            style={{ background: profile?.iconColor ?? "#f97316" }}
          >
            <Flame size={16} />
          </div>
          <div>
            <div className="launch-panel-title">
              <span>{profile?.name ?? "Запуск Minecraft"}</span>
              {profile && (
                <span className="launch-loader-pill">
                  {profile.mcVersion} · {loaderLabel(profile.loader)}
                </span>
              )}
            </div>
            <div className="launch-panel-stage">{stageText}</div>
          </div>
        </div>

        <div className="launch-panel-actions">
          <span className="launch-elapsed" title="Прошло времени">
            {formatElapsed(elapsedSec)}
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "6px 11px", fontSize: 12.5 }}
            onClick={onOpenConsole}
          >
            <Terminal size={13} />
            Консоль
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            title="Свернуть"
            onClick={() => setCollapsed(true)}
          >
            <ChevronDown size={16} />
          </button>
        </div>
      </div>

      <div className="launch-panel-progress-row">
        <ProgressRing value={percent} size={42} />
        <div className="launch-progress-col">
          <progress
            className="cf-progress"
            max={100}
            value={hasCounts ? progress!.percent : undefined}
            aria-label={stageText}
          />
          <div className="launch-progress-meta">
            <span>
              {hasCounts
                ? `Файлов: ${progress!.current} из ${progress!.total}`
                : "Определение параметров и файлов..."}
            </span>
            <span className="launch-percent-text">
              {hasCounts ? `${percent}%` : "..."}
            </span>
          </div>
        </div>
      </div>

      <div className="launch-steps">
        {PIPELINE_STEPS.map((step, idx) => {
          const isDone = idx < activeStep;
          const isActive = idx === activeStep;
          return (
            <div
              key={step.id}
              className={`launch-step ${isDone ? "is-done" : ""} ${
                isActive ? "is-active" : ""
              }`}
            >
              <span className="launch-step-dot">
                {isDone ? <Check size={11} /> : idx + 1}
              </span>
              <span className="launch-step-label">{step.label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
});
