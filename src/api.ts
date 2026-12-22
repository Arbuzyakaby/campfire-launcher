import { invoke } from "@tauri-apps/api/core";
import type {
  BackupInfo,
  ContentFileInfo,
  ContentType,
  InstallModResult,
  InstalledMod,
  JavaInfo,
  JavaRecommendation,
  LauncherSettings,
  LoaderType,
  McVersionSummary,
  ModAuditReport,
  ModUpdateInfo,
  ModrinthSearchResponse,
  Profile,
  ProfilePatch,
  ScreenshotInfo,
  SecurityStatus,
  SystemInfo,
  UpdateInfo,
  WorldInfo,
} from "./types";

export const api = {
  getSettings: () => invoke<LauncherSettings>("get_settings"),
  updateSettings: (settings: LauncherSettings) =>
    invoke<LauncherSettings>("update_settings", { settings }),

  getProfiles: () => invoke<Profile[]>("get_profiles"),
  createProfile: (params: {
    name: string;
    mcVersion: string;
    loader: LoaderType;
    loaderVersion: string | null;
    iconColor: string;
    ramMb?: number | null;
    javaPath?: string | null;
  }) => invoke<Profile>("create_profile", params),
  updateProfile: (profileId: string, patch: ProfilePatch) =>
    invoke<Profile>("update_profile", { profileId, patch }),
  duplicateProfile: (profileId: string) =>
    invoke<Profile>("duplicate_profile", { profileId }),
  exportProfile: (profileId: string) =>
    invoke<string>("export_profile", { profileId }),
  deleteProfile: (profileId: string, deleteFiles: boolean) =>
    invoke<void>("delete_profile", { profileId, deleteFiles }),

  getMcVersions: () => invoke<McVersionSummary[]>("get_mc_versions"),
  getFabricLoaders: (mcVersion: string) =>
    invoke<string[]>("get_fabric_loaders", { mcVersion }),
  getNeoforgeLoaders: (mcVersion: string) =>
    invoke<string[]>("get_neoforge_loaders", { mcVersion }),

  detectJava: (force = false) => invoke<JavaInfo[]>("detect_java", { force }),
  verifyJava: (path: string) => invoke<JavaInfo>("verify_java", { path }),
  recommendJavaForVersion: (mcVersion: string) =>
    invoke<JavaRecommendation>("recommend_java_for_version", { mcVersion }),

  getSystemInfo: () => invoke<SystemInfo>("get_system_info"),

  launchGame: (profileId: string) => invoke<void>("launch_game", { profileId }),
  stopGame: () => invoke<void>("stop_game"),

  searchModrinth: (params: {
    query: string;
    mcVersion: string;
    loader?: string;
    sort: string;
    offset: number;
    limit: number;
    projectType?: ContentType;
  }) => invoke<ModrinthSearchResponse>("search_modrinth", params),

  installModrinthMod: (
    profileId: string,
    projectId: string,
    forceUpdate = false
  ) =>
    invoke<InstallModResult>("install_modrinth_mod", {
      profileId,
      projectId,
      forceUpdate,
    }),

  checkModUpdates: (profileId: string) =>
    invoke<ModUpdateInfo[]>("check_mod_updates", { profileId }),

  installModrinthContent: (
    profileId: string,
    projectId: string,
    contentType: Exclude<ContentType, "mod">
  ) =>
    invoke<string>("install_modrinth_content", {
      profileId,
      projectId,
      contentType,
    }),

  getInstalledMods: (profileId: string) =>
    invoke<InstalledMod[]>("get_installed_mods", { profileId }),
  toggleInstalledMod: (profileId: string, fileName: string) =>
    invoke<boolean>("toggle_installed_mod", { profileId, fileName }),
  deleteInstalledMod: (profileId: string, fileName: string) =>
    invoke<void>("delete_installed_mod", { profileId, fileName }),

  listContentFiles: (
    profileId: string,
    contentType: Exclude<ContentType, "mod">
  ) =>
    invoke<ContentFileInfo[]>("list_content_files", { profileId, contentType }),
  toggleContentFile: (
    profileId: string,
    contentType: Exclude<ContentType, "mod">,
    fileName: string
  ) =>
    invoke<boolean>("toggle_content_file", {
      profileId,
      contentType,
      fileName,
    }),
  deleteContentFile: (
    profileId: string,
    contentType: Exclude<ContentType, "mod">,
    fileName: string
  ) =>
    invoke<void>("delete_content_file", { profileId, contentType, fileName }),

  listWorlds: (profileId: string) =>
    invoke<WorldInfo[]>("list_worlds", { profileId }),
  backupWorld: (profileId: string, worldFolder: string) =>
    invoke<BackupInfo>("backup_world", { profileId, worldFolder }),
  listBackups: (profileId: string) =>
    invoke<BackupInfo[]>("list_backups", { profileId }),
  restoreBackup: (profileId: string, fileName: string) =>
    invoke<void>("restore_backup", { profileId, fileName }),
  deleteBackup: (profileId: string, fileName: string) =>
    invoke<void>("delete_backup", { profileId, fileName }),

  listScreenshots: (profileId: string) =>
    invoke<ScreenshotInfo[]>("list_screenshots", { profileId }),
  deleteScreenshot: (profileId: string, fileName: string) =>
    invoke<void>("delete_screenshot", { profileId, fileName }),

  saveLogsFile: (content: string) =>
    invoke<string>("save_logs_file", { content }),

  openFolder: (
    target:
      | "data"
      | "instance"
      | "mods"
      | "resourcepacks"
      | "shaderpacks"
      | "datapacks"
      | "backups"
      | "screenshots"
      | "saves"
      | "logs"
      | "exports",
    profileId?: string
  ) => invoke<void>("open_folder", { target, profileId: profileId ?? null }),

  getAppVersion: () => invoke<string>("get_app_version"),
  checkForUpdates: () => invoke<UpdateInfo>("check_for_updates"),
  installUpdate: (
    downloadUrl: string,
    assetName: string,
    checksumsUrl?: string | null
  ) =>
    invoke<void>("install_update", {
      downloadUrl,
      assetName,
      checksumsUrl: checksumsUrl ?? null,
    }),

  getSecurityStatus: () => invoke<SecurityStatus>("get_security_status"),
  auditProfileMods: (profileId: string) =>
    invoke<ModAuditReport>("audit_profile_mods", { profileId }),
};
