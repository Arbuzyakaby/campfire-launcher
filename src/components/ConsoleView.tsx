import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { useI18n } from "../i18n";
import type { GameLogEvent } from "../types";

interface Props {
  logs: GameLogEvent[];
  onClear: () => void;
  onCopied: () => void;
}

export const ConsoleView = memo(function ConsoleView({
  logs,
  onClear,
  onCopied,
}: Props) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<"all" | "info" | "warn" | "error">("all");
  const boxRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);

  const visibleLogs = useMemo(
    () => (filter === "all" ? logs : logs.filter((l) => l.level === filter)),
    [logs, filter]
  );

  function handleScroll() {
    const el = boxRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 48;
  }

  useEffect(() => {
    const el = boxRef.current;
    if (el && stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [visibleLogs.length]);

  function handleCopy() {
    const text = visibleLogs
      .map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.line}`)
      .join("\n");
    navigator.clipboard
      .writeText(text)
      .then(onCopied)
      .catch(() => {});
  }

  return (
    <div className="view-enter">
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <div className="segmented">
          {(["all", "info", "warn", "error"] as const).map((lvl) => (
            <button
              key={lvl}
              className={`segmented-btn ${filter === lvl ? "active" : ""}`}
              style={{ padding: "5px 11px", fontSize: 12 }}
              onClick={() => setFilter(lvl)}
            >
              {lvl === "all" ? t("console.all") : lvl.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="row-inline">
          <button
            className="btn btn-secondary"
            onClick={handleCopy}
            disabled={visibleLogs.length === 0}
          >
            <Copy size={15} />
            {t("console.copy")}
          </button>
          <button
            className="btn btn-secondary"
            onClick={onClear}
            disabled={logs.length === 0}
          >
            <Trash2 size={15} />
            {t("console.clear")}
          </button>
        </div>
      </div>

      <div className="console-shell">
        <div className="console-topbar">
          <div className="console-dots">
            <span className="console-dot" style={{ background: "#ef4444" }} />
            <span className="console-dot" style={{ background: "#f59e0b" }} />
            <span className="console-dot" style={{ background: "#22c55e" }} />
          </div>
          <span style={{ fontSize: 11.5, color: "#b5a89b", fontWeight: 600 }}>
            campfire-runtime · {visibleLogs.length} {t("console.lines")}
          </span>
        </div>

        <div className="console-box" ref={boxRef} onScroll={handleScroll}>
          {visibleLogs.length === 0 ? (
            <div style={{ color: "#9e9285" }}>
              {t("console.empty")}
            </div>
          ) : (
            visibleLogs.map((entry, i) => (
              <div
                key={entry.id ?? i}
                className={`log-line ${
                  entry.level === "error"
                    ? "log-error"
                    : entry.level === "warn"
                    ? "log-warn"
                    : ""
                }`}
              >
                <span className="log-time">[{entry.timestamp}]</span>
                <span>{entry.line}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
});
