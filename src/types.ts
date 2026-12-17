export type LoaderType = "vanilla" | "fabric" | "neoforge";

export interface LauncherSettings {
  username: string;
  ramMb: number;
  javaPath: string;
  theme: "dark" | "light";
  dataDir: string;
  closeOnLaunch: boolean;
  windowWidth: number;
  windowHeight: number;
  fullscreen: boolean;
  customJvmArgs: string;
  downloadConcurrency: number;
  openConsoleOnLaunch: boolean;
  onboardingCompleted: boolean;
  autoSelectJava: boolean;
}

export interface Profile {
  id: string;
  name: string;
  folderName?: string | null;
  mcVersion: string;
  loader: LoaderType;
  loaderVersion: string | null;
  iconColor: string;
  createdAt: string;
  lastPlayed: string | null;
  ramMb: number | null;
  javaPath?: string | null;
}

export interface McVersionSummary {
  id: string;
  versionType: string;
  releaseTime: string;
}

export interface JavaInfo {
  path: string;
  version: string;
  valid: boolean;
  majorVersion?: number | null;
  vendor?: string;
  arch?: string;
  source?: string;
}

export interface JavaRecommendation {
  mcVersion: string;
  requiredMajor: number;
  selected: JavaInfo | null;
  status: "exact" | "compatible" | "mismatch" | "missing";
  reason: string;
}

export interface LaunchProgress {
  profileId: string;
  stage: string;
  current: number;
  total: number;
  percent: number;
}

export interface GameLogEvent {
  id?: number;
  timestamp: string;
  level: "info" | "warn" | "error";
  line: string;
}

export interface GameStatusEvent {
  profileId: string | null;
  status: "idle" | "preparing" | "running";
  message: string | null;
}

export interface InstalledMod {
  fileName: string;
  enabled: boolean;
  sizeBytes: number;
  projectId: string | null;
  versionId: string | null;
  name: string;
  versionNumber: string | null;
  iconUrl: string | null;
  description: string | null;
}

export interface ModrinthHit {
  projectId: string;
  slug: string;
  title: string;
  description: string;
  author: string;
  downloads: number;
  iconUrl: string | null;
  categories: string[];
  versions: string[];
}

export interface ModrinthSearchResponse {
  hits: ModrinthHit[];
  totalHits: number;
  offset: number;
  limit: number;
}

export interface InstallModResult {
  installed: string[];
  skipped: string[];
}

export type TabId = "profiles" | "mods" | "console" | "settings";

export interface ToastItem {
  id: number;
  type: "success" | "error" | "info";
  text: string;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseName: string;
  releaseNotes: string;
  releaseUrl: string;
  publishedAt: string | null;
  downloadUrl: string | null;
  assetName: string | null;
  assetSize: number | null;
  installMode: "installer" | "portable";
}

export interface UpdateProgress {
  stage: string;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
}
