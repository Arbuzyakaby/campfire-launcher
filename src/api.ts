import { invoke } from "@tauri-apps/api/core";
import type {
  InstallModResult,
  InstalledMod,
  JavaInfo,
  JavaRecommendation,
  LauncherSettings,
  LoaderType,
  McVersionSummary,
  ModAuditReport,
  ModrinthSearchResponse,
  Profile,
  SecurityStatus,
  UpdateInfo,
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

  launchGame: (profileId: string) => invoke<void>("launch_game", { profileId }),
  stopGame: () => invoke<void>("stop_game"),

  searchModrinth: (params: {
    query: string;
    mcVersion: string;
    loader?: string;
    sort: string;
    offset: number;
    limit: number;
  }) => invoke<ModrinthSearchResponse>("search_modrinth", params),

  installModrinthMod: (profileId: string, projectId: string) =>
    invoke<InstallModResult>("install_modrinth_mod", { profileId, projectId }),

  getInstalledMods: (profileId: string) =>
    invoke<InstalledMod[]>("get_installed_mods", { profileId }),
  toggleInstalledMod: (profileId: string, fileName: string) =>
    invoke<boolean>("toggle_installed_mod", { profileId, fileName }),
  deleteInstalledMod: (profileId: string, fileName: string) =>
    invoke<void>("delete_installed_mod", { profileId, fileName }),

  openFolder: (target: "data" | "instance" | "mods", profileId?: string) =>
    invoke<void>("open_folder", { target, profileId: profileId ?? null }),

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
