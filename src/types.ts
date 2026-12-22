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
  language: "auto" | "en" | "ru";
  strictHashVerification: boolean;
  reducedMotion?: boolean;
  emberIntensity?: "off" | "subtle" | "normal";
  autoBackupOnLaunch?: boolean;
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
  favorite?: boolean;
  playtimeSeconds?: number;
  customJvmArgs?: string | null;
  windowWidth?: number | null;
  windowHeight?: number | null;
  fullscreen?: boolean | null;
  notes?: string | null;
}

export interface ProfilePatch {
  name?: string;
  iconColor?: string;
  ramMb?: number;
  clearRam?: boolean;
  javaPath?: string;
  clearJava?: boolean;
  favorite?: boolean;
  customJvmArgs?: string;
  clearJvmArgs?: boolean;
  windowWidth?: number;
  windowHeight?: number;
  fullscreen?: boolean;
  clearResolution?: boolean;
  notes?: string;
}

export type ContentType = "mod" | "resourcepack" | "shader" | "datapack";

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

export interface ModUpdateInfo {
  projectId: string;
  fileName: string;
  name: string;
  currentVersion: string;
  latestVersionId: string;
  latestVersionNumber: string;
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

export type TabId = "profiles" | "mods" | "worlds" | "console" | "settings";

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
  checksumsUrl?: string | null;
}

export interface SecurityStatus {
  cspEnabled: boolean;
  strictHashVerification: boolean;
  httpsOnlyEnforced: boolean;
  trustedDomainsCount: number;
  zipSlipProtection: boolean;
  jvmArgSanitizer: boolean;
  javaBinaryValidation: boolean;
  encodedUpdaterExec: boolean;
  score: number;
}

export interface ModAuditEntry {
  fileName: string;
  name: string;
  status: "verified" | "tampered" | "unverified";
  sha512Short: string;
  expectedSha512Short: string | null;
  sizeBytes: number;
}

export interface ModAuditReport {
  profileId: string;
  total: number;
  verified: number;
  unverified: number;
  tampered: number;
  entries: ModAuditEntry[];
}

export interface UpdateProgress {
  stage: string;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
}

export interface SystemInfo {
  totalRamMb: number;
  recommendedRamMb: number;
  osName: string;
  arch: string;
}

export interface WorldInfo {
  folderName: string;
  name: string;
  sizeBytes: number;
  lastModified: string | null;
  iconBase64: string | null;
}

export interface BackupInfo {
  fileName: string;
  worldName: string;
  sizeBytes: number;
  createdAt: string | null;
}

export interface ScreenshotInfo {
  fileName: string;
  sizeBytes: number;
  createdAt: string | null;
  dataUrl: string | null;
}

export interface ContentFileInfo {
  fileName: string;
  enabled: boolean;
  sizeBytes: number;
  contentType: string;
}
