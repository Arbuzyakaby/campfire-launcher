import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  Copy,
  Download,
  Search,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import { useI18n } from "../i18n";
import type { GameLogEvent } from "../types";

interface Props {
  logs: GameLogEvent[];
  onClear: () => void;
  onCopied: () => void;
  onNavigate?: (tab: "mods" | "settings") => void;
  onSaved?: (path: string) => void;
  onError?: (msg: string) => void;
}

interface CrashHint {
  id: string;
  title: string;
  detail: string;
  actionLabel?: string;
  target?: "mods" | "settings";
}

function detectCrashHint(logs: GameLogEvent[], lang: "en" | "ru"): CrashHint | null {
  if (logs.length === 0) return null;
  const recentText = logs.slice(-250).map((l) => l.line).join("\n");
  const lower = recentText.toLowerCase();

  if (lower.includes("outofmemoryerror") || lower.includes("java heap space")) {
    return lang === "ru"
      ? {
          id: "oom",
          title: "Недостаточно оперативной памяти (OutOfMemoryError)",
          detail: "Выдели больше RAM в настройках лаунчера или конкретной сборки.",
          actionLabel: "Открыть настройки",
          target: "settings",
        }
      : {
          id: "oom",
          title: "Out of memory (OutOfMemoryError)",
          detail: "Allocate more RAM in Settings or in the instance editor.",
          actionLabel: "Open Settings",
          target: "settings",
        };
  }

  if (
    lower.includes("unsupportedclassversionerror") ||
    lower.includes("compiled by a more recent version of the java runtime")
  ) {
    return lang === "ru"
      ? {
          id: "java-ver",
          title: "Неподходящая версия Java",
          detail: "Включи «Умный автовыбор Java» в настройках, чтобы лаунчер сам выбрал нужный JDK.",
          actionLabel: "Настроить Java",
          target: "settings",
        }
      : {
          id: "java-ver",
          title: "Incompatible Java version",
          detail: "Enable Smart Java Auto-Selection in Settings to use the right JDK automatically.",
          actionLabel: "Configure Java",
          target: "settings",
        };
  }

  if (
    lower.includes("requires fabric-api") ||
    lower.includes("could not find required mod: fabric-api") ||
    lower.includes("missing required dependency")
  ) {
    return lang === "ru"
      ? {
          id: "missing-dep",
          title: "Отсутствует обязательный мод-зависимость",
          detail: "Похоже, не хватает Fabric API или другой библиотеки. Проверь список модов.",
          actionLabel: "Открыть моды",
          target: "mods",
        }
      : {
          id: "missing-dep",
          title: "Missing required mod dependency",
          detail: "It looks like Fabric API or another library is missing. Check your Mods tab.",
          actionLabel: "Open Mods",
          target: "mods",
        };
  }

  if (lower.includes("duplicate mod") || lower.includes("incompatible mod set")) {
    return lang === "ru"
      ? {
          id: "dup-mod",
          title: "Конфликт или дубликат модов",
          detail: "В папке mods найдены дублирующиеся или несовместимые файлы. Отключи лишние.",
          actionLabel: "Открыть моды",
          target: "mods",
        }
      : {
          id: "dup-mod",
          title: "Duplicate or incompatible mods detected",
          detail: "Check the Mods tab to disable conflicting or duplicated JAR files.",
          actionLabel: "Open Mods",
          target: "mods",
        };
  }

  if (lower.includes("mixinapplyerror") || lower.includes("mixintransformererror")) {
    return lang === "ru"
      ? {
          id: "mixin",
          title: "Ошибка Mixin при загрузке модов",
          detail: "Один из модов несовместим с текущей версией игры или другим модом.",
          actionLabel: "Открыть моды",
          target: "mods",
        }
      : {
          id: "mixin",
          title: "Mixin error while loading mods",
          detail: "One of your mods is incompatible with this game version or another mod.",
          actionLabel: "Open Mods",
          target: "mods",
        };
  }

  return null;
}

export const ConsoleView = memo(function ConsoleView({
  logs,
  onClear,
  onCopied,
  onNavigate,
  onSaved,
  onError,
}: Props) {
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<"all" | "info" | "warn" | "error">("all");
  const [search, setSearch] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [saving, setSaving] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const visibleLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (filter !== "all" && l.level !== filter) return false;
      if (q && !l.line.toLowerCase().includes(q) && !l.timestamp.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [logs, filter, search]);

  const lastLogKey = visibleLogs.length > 0 ? visibleLogs[visibleLogs.length - 1].id ?? visibleLogs.length : 0;

  const crashHint = useMemo(() => detectCrashHint(logs, lang), [logs, lang]);

  function handleScroll() {
    const el = boxRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom > 64 && autoScroll) {
      setAutoScroll(false);
    } else if (distanceFromBottom < 24 && !autoScroll) {
      setAutoScroll(true);
    }
  }

  useEffect(() => {
    const el = boxRef.current;
    if (el && autoScroll) {
      el.scrollTop = el.scrollHeight;
    }
  }, [lastLogKey, autoScroll]);

  function buildText() {
    return visibleLogs
      .map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.line}`)
      .join("\n");
  }

  function handleCopy() {
    navigator.clipboard
      .writeText(buildText())
      .then(onCopied)
      .catch(() => onError?.(lang === "ru" ? "Не удалось скопировать логи" : "Failed to copy logs"));
  }

  async function handleSave() {
    if (visibleLogs.length === 0 || saving) return;
    setSaving(true);
    try {
      const savedPath = await api.saveLogsFile(buildText());
      onSaved?.(savedPath);
    } catch (e) {
      onError?.(String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="view-enter">
      {crashHint && (
        <div
          className="status-bar"
          role="alert"
          style={{
            marginBottom: 12,
            borderColor: "rgba(245, 158, 11, 0.45)",
            background: "rgba(245, 158, 11, 0.08)",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <AlertTriangle size={18} style={{ color: "#f59e0b", flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{crashHint.title}</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{crashHint.detail}</div>
            </div>
          </div>
          {crashHint.target && onNavigate && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: "6px 12px", fontSize: 12, flexShrink: 0 }}
              onClick={() => onNavigate(crashHint.target!)}
            >
              {crashHint.actionLabel}
            </button>
          )}
        </div>
      )}

      <div className="toolbar" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <div className="row-inline" style={{ gap: 8, flexWrap: "wrap" }}>
          <div className="segmented" role="tablist" aria-label={lang === "ru" ? "Фильтр уровня логов" : "Log level filter"}>
            {(["all", "info", "warn", "error"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                role="tab"
                aria-selected={filter === lvl}
                className={`segmented-btn ${filter === lvl ? "active" : ""}`}
                style={{ padding: "5px 11px", fontSize: 12 }}
                onClick={() => setFilter(lvl)}
              >
                {lvl === "all" ? t("console.all") : lvl.toUpperCase()}
              </button>
            ))}
          </div>

          <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
            <Search
              size={14}
              style={{
                position: "absolute",
                left: 10,
                color: "var(--text-muted)",
                pointerEvents: "none",
              }}
            />
            <input
              type="search"
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === "ru" ? "Поиск по логам..." : "Search logs..."}
              aria-label={lang === "ru" ? "Поиск по логам" : "Search logs"}
              style={{ paddingLeft: 30, width: 190, height: 32, fontSize: 12.5 }}
            />
          </div>
        </div>

        <div className="row-inline" style={{ gap: 6 }}>
          <button
            type="button"
            className={`btn ${autoScroll ? "btn-primary" : "btn-secondary"}`}
            style={{ padding: "6px 10px", fontSize: 12 }}
            onClick={() => setAutoScroll((v) => !v)}
            title={lang === "ru" ? "Автопрокрутка" : "Auto-scroll"}
          >
            <ArrowDownToLine size={14} />
            {lang === "ru" ? "Авто" : "Auto"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleSave}
            disabled={visibleLogs.length === 0 || saving}
            style={{ padding: "6px 10px", fontSize: 12 }}
          >
            <Download size={14} />
            {lang === "ru" ? "Сохранить" : "Save"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleCopy}
            disabled={visibleLogs.length === 0}
            style={{ padding: "6px 10px", fontSize: 12 }}
          >
            <Copy size={14} />
            {t("console.copy")}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClear}
            disabled={logs.length === 0}
            style={{ padding: "6px 10px", fontSize: 12 }}
          >
            <Trash2 size={14} />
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
            <div style={{ color: "#9e9285" }}>{t("console.empty")}</div>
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
