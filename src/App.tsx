import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  AlertCircle,
  CheckCircle2,
  Flame,
  FolderOpen,
  Info,
  Layers,
  Moon,
  Package,
  Plus,
  Settings,
  Sun,
  Terminal,
  X,
} from "lucide-react";
import { api } from "./api";
import { ConsoleView } from "./components/ConsoleView";
import { CreateProfileModal } from "./components/CreateProfileModal";
import { LaunchPanel } from "./components/LaunchPanel";
import { ModsView } from "./components/ModsView";
import { OnboardingWizard } from "./components/OnboardingWizard";
import { ProfilesView } from "./components/ProfilesView";
import { SettingsView } from "./components/SettingsView";
import { UpdateBanner } from "./components/UpdateBanner";
import { createTranslator, I18nContext, resolveLanguage } from "./i18n";
import type {
  GameLogEvent,
  GameStatusEvent,
  LaunchProgress,
  LauncherSettings,
  Profile,
  TabId,
  ToastItem,
  UpdateInfo,
  UpdateProgress,
} from "./types";

export default function App() {
  const [tab, setTab] = useState<TabId>("profiles");
  const [settings, setSettings] = useState<LauncherSettings | null>(null);
  const [usernameDraft, setUsernameDraft] = useState("Player");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(
    null
  );
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [gameStatus, setGameStatus] = useState<GameStatusEvent>({
    profileId: null,
    status: "idle",
    message: null,
  });
  const [launchingProfileId, setLaunchingProfileId] = useState<string | null>(
    null
  );
  const [progress, setProgress] = useState<LaunchProgress | null>(null);
  const [logs, setLogs] = useState<GameLogEvent[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [appVersion, setAppVersion] = useState("1.5.0");
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress | null>(
    null
  );
  const [forceOnboarding, setForceOnboarding] = useState(false);

  const toastTimersRef = useRef<Map<number, number>>(new Map());
  const logSeqRef = useRef(0);
  const logBufferRef = useRef<GameLogEvent[]>([]);
  const logFlushTimerRef = useRef<number | null>(null);

  const dismissToast = useCallback((id: number) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (type: "success" | "error" | "info", text: string) => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
      const timer = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
      toastTimersRef.current.set(id, timer);
    },
    []
  );

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
      if (logFlushTimerRef.current !== null) {
        window.clearTimeout(logFlushTimerRef.current);
      }
    };
  }, []);

  // Initial load
  useEffect(() => {
    Promise.all([api.getSettings(), api.getProfiles(), api.getAppVersion()])
      .then(([s, p, ver]) => {
        setSettings(s);
        setUsernameDraft(s.username);
        setProfiles(p);
        setAppVersion(ver);
        if (p.length > 0) {
          const newest = [...p].sort((a, b) =>
            (b.lastPlayed ?? b.createdAt).localeCompare(
              a.lastPlayed ?? a.createdAt
            )
          )[0];
          setSelectedProfileId(newest.id);
        }
        document.documentElement.setAttribute("data-theme", s.theme);
      })
      .catch((e) => addToast("error", String(e)));
  }, [addToast]);

  const lang = useMemo(
    () => resolveLanguage(settings?.language),
    [settings?.language]
  );
  const t = useMemo(() => createTranslator(lang), [lang]);
  const i18nValue = useMemo(() => ({ lang, t }), [lang, t]);

  const handleCheckUpdates = useCallback(
    async (silent = false) => {
      setCheckingUpdate(true);
      try {
        const info = await api.checkForUpdates();
        setUpdateInfo(info);
        if (info.hasUpdate) {
          setUpdateDismissed(false);
          if (!silent) {
            addToast("info", `${t("toast.newVersion")} v${info.latestVersion}`);
          }
        } else if (!silent) {
          addToast("success", `${t("toast.latestInstalled")} v${info.currentVersion}`);
        }
      } catch (e) {
        if (!silent) {
          addToast("error", String(e));
        }
      } finally {
        setCheckingUpdate(false);
      }
    },
    [addToast, t]
  );

  const handleInstallUpdate = useCallback(async () => {
    if (!updateInfo?.downloadUrl || !updateInfo.assetName) return;
    setInstallingUpdate(true);
    setUpdateProgress({
      stage: t("launch.preparing"),
      downloadedBytes: 0,
      totalBytes: updateInfo.assetSize ?? 0,
      percent: 0,
    });
    try {
      await api.installUpdate(
        updateInfo.downloadUrl,
        updateInfo.assetName,
        updateInfo.checksumsUrl
      );
    } catch (e) {
      setInstallingUpdate(false);
      setUpdateProgress(null);
      addToast("error", String(e));
    }
  }, [updateInfo, addToast, t]);

  // Silent update check once on startup
  const didInitialUpdateCheckRef = useRef(false);
  useEffect(() => {
    if (didInitialUpdateCheckRef.current) return;
    didInitialUpdateCheckRef.current = true;
    const timer = window.setTimeout(() => {
      handleCheckUpdates(true);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [handleCheckUpdates]);

  // Listen to backend Tauri events (with log batching to avoid re-render storms)
  useEffect(() => {
    let cancelled = false;

    const flushLogs = () => {
      logFlushTimerRef.current = null;
      if (cancelled || logBufferRef.current.length === 0) return;
      const batch = logBufferRef.current;
      logBufferRef.current = [];
      setLogs((prev) => {
        const next = prev.concat(batch);
        return next.length > 1500 ? next.slice(-1500) : next;
      });
    };

    const unlistenProgress = listen<LaunchProgress>("launch-progress", (e) => {
      if (!cancelled) setProgress(e.payload);
    });
    const unlistenUpdateProgress = listen<UpdateProgress>(
      "update-progress",
      (e) => {
        if (!cancelled) setUpdateProgress(e.payload);
      }
    );
    const unlistenLog = listen<GameLogEvent>("game-log", (e) => {
      if (cancelled) return;
      logBufferRef.current.push({ ...e.payload, id: ++logSeqRef.current });
      if (logFlushTimerRef.current === null) {
        logFlushTimerRef.current = window.setTimeout(flushLogs, 60);
      }
    });
    const unlistenStatus = listen<GameStatusEvent>("game-status", (e) => {
      if (cancelled) return;
      setGameStatus(e.payload);
      if (e.payload.status === "idle") {
        setProgress(null);
        setLaunchingProfileId(null);
        api.getProfiles().then((p) => { if (!cancelled) setProfiles(p); }).catch(() => {});
        if (e.payload.message) {
          addToast("error", e.payload.message);
        }
      } else if (e.payload.status === "running") {
        setProgress(null);
        api.getProfiles().then((p) => { if (!cancelled) setProfiles(p); }).catch(() => {});
        if (e.payload.message) {
          addToast("success", e.payload.message);
        }
      }
    });

    return () => {
      cancelled = true;
      if (logFlushTimerRef.current !== null) {
        window.clearTimeout(logFlushTimerRef.current);
        logFlushTimerRef.current = null;
      }
      logBufferRef.current = [];
      unlistenProgress.then((u) => u());
      unlistenUpdateProgress.then((u) => u());
      unlistenLog.then((u) => u());
      unlistenStatus.then((u) => u());
    };
  }, [addToast]);

  const handleSaveSettings = useCallback(
    async (next: LauncherSettings) => {
      const saved = await api.updateSettings(next);
      setSettings(saved);
      setUsernameDraft(saved.username);
      document.documentElement.setAttribute("data-theme", saved.theme);
    },
    []
  );

  async function toggleTheme() {
    if (!settings) return;
    try {
      const nextTheme = settings.theme === "dark" ? "light" : "dark";
      await handleSaveSettings({ ...settings, theme: nextTheme });
    } catch (e) {
      addToast("error", String(e));
    }
  }

  const commitUsername = useCallback(async () => {
    if (!settings) return;
    const clean = usernameDraft.trim() || "Player";
    if (clean !== settings.username) {
      try {
        await handleSaveSettings({ ...settings, username: clean });
        addToast("info", `${t("toast.nickChanged")} ${clean}`);
      } catch (e) {
        addToast("error", String(e));
      }
    } else {
      setUsernameDraft(clean);
    }
  }, [settings, usernameDraft, handleSaveSettings, addToast, t]);

  const handleLaunch = useCallback(
    async (profile: Profile) => {
      try {
        setLaunchingProfileId(profile.id);
        await commitUsername();
        if (settings?.openConsoleOnLaunch) {
          setTab("console");
        }
        await api.launchGame(profile.id);
      } catch (e) {
        setLaunchingProfileId(null);
        addToast("error", String(e));
      }
    },
    [commitUsername, settings?.openConsoleOnLaunch, addToast]
  );

  const handleStop = useCallback(async () => {
    try {
      await api.stopGame();
    } catch (e) {
      addToast("error", String(e));
    }
  }, [addToast]);

  const handleDeleteProfile = useCallback(
    async (profile: Profile) => {
      try {
        await api.deleteProfile(profile.id, true);
        setProfiles((prev) => {
          const rest = prev.filter((p) => p.id !== profile.id);
          if (selectedProfileId === profile.id) {
            setSelectedProfileId(rest[0]?.id ?? null);
          }
          return rest;
        });
        addToast("info", `${t("toast.profileDeleted")} ${profile.name}`);
      } catch (e) {
        addToast("error", String(e));
      }
    },
    [selectedProfileId, addToast, t]
  );

  const handleQuickCreate = useCallback(
    async (loader: "fabric" | "vanilla") => {
      try {
        const versions = await api.getMcVersions();
        const latestRelease =
          versions.find((v) => v.versionType === "release") ?? versions[0];
        if (!latestRelease) {
          addToast("error", "Не удалось получить список версий Minecraft");
          return;
        }

        let loaderVersion: string | null = null;
        let targetVersion = latestRelease.id;

        if (loader === "fabric") {
          const releases = versions
            .filter((v) => v.versionType === "release")
            .slice(0, 6);
          for (const rel of releases) {
            try {
              const loaders = await api.getFabricLoaders(rel.id);
              if (loaders.length > 0) {
                targetVersion = rel.id;
                loaderVersion = loaders[0];
                break;
              }
            } catch {
              // Try next release
            }
          }
          if (!loaderVersion) {
            addToast("error", "Не найден Fabric Loader для последних версий");
            return;
          }
        }

        const created = await api.createProfile({
          name:
            loader === "fabric"
              ? `Fabric ${targetVersion}`
              : `Vanilla ${targetVersion}`,
          mcVersion: targetVersion,
          loader,
          loaderVersion,
          iconColor: loader === "fabric" ? "#f97316" : "#22c55e",
        });

        setProfiles((prev) => [...prev, created]);
        setSelectedProfileId(created.id);
        addToast("success", `${t("toast.profileCreated")} ${created.name}`);
      } catch (e) {
        addToast("error", String(e));
      }
    },
    [addToast, t]
  );

  const handleOpenCreateModal = useCallback(() => setShowCreateModal(true), []);
  const handleCloseCreateModal = useCallback(() => setShowCreateModal(false), []);
  const handleProfileCreated = useCallback(
    (created: Profile) => {
      setProfiles((prev) => [...prev, created]);
      setSelectedProfileId(created.id);
      setShowCreateModal(false);
      addToast("success", `${t("toast.profileCreated")} ${created.name}`);
    },
    [addToast, t]
  );
  const handleCreateError = useCallback(
    (msg: string) => addToast("error", msg),
    [addToast]
  );
  const handleDismissUpdate = useCallback(() => setUpdateDismissed(true), []);
  const handleRerunOnboarding = useCallback(() => setForceOnboarding(true), []);
  const handleOpenMods = useCallback((profile: Profile) => {
    setSelectedProfileId(profile.id);
    setTab("mods");
  }, []);
  const handleOpenConsole = useCallback(() => setTab("console"), []);
  const handleClearLogs = useCallback(() => setLogs([]), []);
  const handleLogsCopied = useCallback(
    () => addToast("info", t("toast.logsCopied")),
    [addToast, t]
  );

  const theme = settings?.theme ?? "dark";
  const launchTargetProfile = useMemo(
    () =>
      profiles.find(
        (p) => p.id === (gameStatus.profileId ?? launchingProfileId)
      ) ?? null,
    [profiles, gameStatus.profileId, launchingProfileId]
  );
  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) ?? profiles[0] ?? null,
    [profiles, selectedProfileId]
  );

  async function handleHeaderOpenFolder() {
    try {
      if (tab === "mods" && activeProfile) {
        await api.openFolder("mods", activeProfile.id);
      } else if (tab === "profiles" && activeProfile) {
        await api.openFolder("instance", activeProfile.id);
      } else {
        await api.openFolder("data");
      }
    } catch (e) {
      addToast("error", String(e));
    }
  }

  const handleCompleteOnboarding = useCallback(
    async (nextSettings: LauncherSettings, quickCreateFabric: boolean) => {
      await handleSaveSettings(nextSettings);
      setForceOnboarding(false);
      if (quickCreateFabric) {
        addToast("info", "Создаём стартовую сборку Fabric...");
        await handleQuickCreate("fabric");
      } else {
        addToast("success", `Добро пожаловать, ${nextSettings.username}!`);
      }
    },
    [handleSaveSettings, handleQuickCreate, addToast]
  );

  const handlePreviewTheme = useCallback((nextTheme: "dark" | "light") => {
    document.documentElement.setAttribute("data-theme", nextTheme);
  }, []);

  const showOnboarding = Boolean(
    settings && (!settings.onboardingCompleted || forceOnboarding)
  );
  const showUpdateBanner = Boolean(
    updateInfo?.hasUpdate && !updateDismissed && !showOnboarding
  );

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const headerMeta = useMemo(() => {
    const map: Record<TabId, { title: string; subtitle: string }> = {
      profiles: { title: t("nav.profiles"), subtitle: t("tab.profiles.sub") },
      mods: { title: t("nav.mods"), subtitle: t("tab.mods.sub") },
      console: { title: t("nav.console"), subtitle: t("tab.console.sub") },
      settings: { title: t("nav.settings"), subtitle: t("tab.settings.sub") },
    };
    return map[tab];
  }, [tab, t]);

  return (
    <I18nContext.Provider value={i18nValue}>
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Flame size={20} />
          </div>
          <div>
            <div className="brand-title">Campfire</div>
            <div className="brand-sub">Minecraft Launcher</div>
          </div>
        </div>

        <nav className="nav-list">
          <button
            className={`nav-item ${tab === "profiles" ? "active" : ""}`}
            onClick={() => setTab("profiles")}
          >
            <Layers size={17} />
            {t("nav.profiles")}
            <span className="nav-badge">{profiles.length}</span>
          </button>

          <button
            className={`nav-item ${tab === "mods" ? "active" : ""}`}
            onClick={() => setTab("mods")}
          >
            <Package size={17} />
            {t("nav.mods")}
          </button>

          <button
            className={`nav-item ${tab === "console" ? "active" : ""}`}
            onClick={() => setTab("console")}
          >
            <Terminal size={17} />
            {t("nav.console")}
            {logs.length > 0 && (
              <span className="nav-badge">{logs.length}</span>
            )}
          </button>

          <button
            className={`nav-item ${tab === "settings" ? "active" : ""}`}
            onClick={() => setTab("settings")}
          >
            <Settings size={17} />
            {t("nav.settings")}
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="player-card">
            <div className="player-avatar">
              {(usernameDraft.trim() || "P").slice(0, 1).toUpperCase()}
            </div>
            <div className="player-info">
              <div className="player-label">{t("sidebar.offlineNick")}</div>
              <input
                className="player-input"
                value={usernameDraft}
                maxLength={16}
                onChange={(e) => setUsernameDraft(e.target.value)}
                onBlur={commitUsername}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    (e.target as HTMLInputElement).blur();
                  }
                }}
              />
            </div>
          </div>

          <div
            role="button"
            tabIndex={0}
            className={`theme-pill ${theme === "light" ? "is-light" : ""}`}
            onClick={toggleTheme}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleTheme();
              }
            }}
            aria-label="Toggle theme"
          >
            <div className="theme-pill-slider" />
            <span className={`theme-pill-opt ${theme === "dark" ? "is-active" : ""}`}>
              <Moon size={13} />
              {t("sidebar.dark")}
            </span>
            <span className={`theme-pill-opt ${theme === "light" ? "is-active" : ""}`}>
              <Sun size={13} />
              {t("sidebar.light")}
            </span>
          </div>
        </div>
      </aside>

      <div className="main-column">
        {/* Unified Top Header Bar */}
        <header className="app-topbar">
          <div className="topbar-left">
            <h1 className="topbar-title">{headerMeta.title}</h1>
            <span className="topbar-sep">·</span>
            <span className="topbar-sub">{headerMeta.subtitle}</span>
          </div>

          <div className="topbar-actions">
            <button
              className="btn btn-secondary topbar-btn"
              onClick={handleHeaderOpenFolder}
            >
              <FolderOpen size={15} />
              {tab === "mods" && activeProfile
                ? t("topbar.modsFolder")
                : tab === "profiles" && activeProfile
                ? t("topbar.instanceFolder")
                : t("topbar.dataFolder")}
            </button>

            <button
              className="btn btn-primary topbar-btn"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus size={15} />
              {t("topbar.newProfile")}
            </button>
          </div>
        </header>

        <main className="main-scroll">
          {showUpdateBanner && updateInfo && (
            <UpdateBanner
              updateInfo={updateInfo}
              installing={installingUpdate}
              progress={updateProgress}
              onInstall={handleInstallUpdate}
              onDismiss={handleDismissUpdate}
            />
          )}

          {tab === "profiles" && (
            <ProfilesView
              profiles={profiles}
              selectedProfileId={selectedProfileId}
              onSelectProfile={setSelectedProfileId}
              gameStatus={gameStatus}
              onCreateClick={handleOpenCreateModal}
              onQuickCreate={handleQuickCreate}
              onLaunch={handleLaunch}
              onStop={handleStop}
              onOpenMods={handleOpenMods}
              onDelete={handleDeleteProfile}
              onToast={addToast}
            />
          )}

          {tab === "mods" && (
            <ModsView
              profiles={profiles}
              selectedProfileId={selectedProfileId}
              onSelectProfile={setSelectedProfileId}
              onCreateProfileClick={handleOpenCreateModal}
              onToast={addToast}
            />
          )}

          {tab === "console" && (
            <ConsoleView
              logs={logs}
              onClear={handleClearLogs}
              onCopied={handleLogsCopied}
            />
          )}

          {tab === "settings" && settings && (
            <SettingsView
              settings={settings}
              appVersion={appVersion}
              activeProfileId={activeProfile?.id ?? null}
              updateInfo={updateInfo}
              checkingUpdate={checkingUpdate}
              installingUpdate={installingUpdate}
              updateProgress={updateProgress}
              onCheckUpdates={handleCheckUpdates}
              onInstallUpdate={handleInstallUpdate}
              onRerunOnboarding={handleRerunOnboarding}
              onSave={handleSaveSettings}
              onToast={addToast}
            />
          )}
        </main>

        <LaunchPanel
          gameStatus={gameStatus}
          progress={progress}
          profile={launchTargetProfile}
          onOpenConsole={handleOpenConsole}
          onStop={handleStop}
        />
      </div>

      {showOnboarding && settings && (
        <OnboardingWizard
          settings={settings}
          appVersion={appVersion}
          hasProfiles={profiles.length > 0}
          onPreviewTheme={handlePreviewTheme}
          onComplete={handleCompleteOnboarding}
        />
      )}

      {showCreateModal && (
        <CreateProfileModal
          defaultRamMb={settings?.ramMb ?? 4096}
          onClose={handleCloseCreateModal}
          onCreated={handleProfileCreated}
          onError={handleCreateError}
        />
      )}

      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            <span className={`toast-icon ${t.type}`}>
              {t.type === "success" ? (
                <CheckCircle2 size={16} />
              ) : t.type === "error" ? (
                <AlertCircle size={16} />
              ) : (
                <Info size={16} />
              )}
            </span>
            <span className="toast-text">{t.text}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Закрыть уведомление"
              onClick={() => dismissToast(t.id)}
            >
              <X size={14} />
            </button>
            <span className={`toast-timer ${t.type}`} />
          </div>
        ))}
      </div>
    </div>
    </I18nContext.Provider>
  );
}
