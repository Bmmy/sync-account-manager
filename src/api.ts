import { invoke } from "@tauri-apps/api/core";
import type {
  Account,
  AccountGroup,
  AccountTag,
  AppSettings,
  DashboardStats,
  DiagnosticLogResponse,
  HotkeyBinding,
  InputExecutionStatus,
  InputPreset,
  InputStep,
  MultiInstanceStatus,
  PersistedData,
  ResourcePreferences,
  RobloxInstanceInfo,
  RobloxPublicProfile,
  StorageInfo,
  UpdateCheckResult,
} from "./types";

export const api = {
  getAppState: () => invoke<PersistedData>("get_app_state"),
  getDashboardStats: () => invoke<DashboardStats>("get_dashboard_stats"),
  checkForUpdates: () => invoke<UpdateCheckResult>("check_for_updates"),
  getStorageInfo: () => invoke<StorageInfo>("get_storage_info"),
  showMainWindow: () => invoke<void>("show_main_window"),
  getWindowsUsername: () => invoke<string>("get_windows_username"),
  openExternalUrl: (url: string) => invoke<void>("open_external_url", { url }),

  // Accounts
  lookupRobloxProfile: (query: string) =>
    invoke<RobloxPublicProfile>("lookup_roblox_profile", { query }),
  validateRobloxCookie: (cookie: string) =>
    invoke<RobloxPublicProfile>("validate_roblox_cookie", { cookie }),
  addAccount: (payload: {
    username: string;
    displayName?: string;
    userId?: number;
    avatarUrl?: string;
    description?: string;
    tags: string[];
    isFavorite: boolean;
    isMain: boolean;
    notes: string;
    defaultPlaceId?: string;
    secureNote?: string;
    authCookie?: string;
  }) => invoke<Account>("add_account", { payload }),
  updateAccount: (payload: {
    id: string;
    displayName?: string;
    tags: string[];
    isFavorite: boolean;
    isMain: boolean;
    notes: string;
    defaultPlaceId?: string;
    secureNote?: string;
    authCookie?: string;
    resourcePrefs: ResourcePreferences;
  }) => invoke<Account>("update_account", { payload }),
  deleteAccount: (accountId: string) =>
    invoke<void>("delete_account", { accountId }),
  refreshAccount: (accountId: string) =>
    invoke<Account>("refresh_account", { accountId }),
  toggleFavorite: (accountId: string) =>
    invoke<Account>("toggle_favorite", { accountId }),
  reorderFavorites: (orderedIds: string[]) =>
    invoke<void>("reorder_favorites", { orderedIds }),
  setMainAccount: (accountId: string) =>
    invoke<void>("set_main_account", { accountId }),
  revealSecureNote: (accountId: string) =>
    invoke<string | null>("reveal_secure_note", { accountId }),
  openRobloxLoginPage: () => invoke<void>("open_roblox_login_page"),

  // Tags
  createTag: (name: string, color: string) =>
    invoke<AccountTag>("create_tag", { name, color }),
  updateTag: (tagId: string, name: string, color: string) =>
    invoke<AccountTag>("update_tag", { tagId, name, color }),
  deleteTag: (tagId: string) => invoke<void>("delete_tag", { tagId }),

  // Groups
  createGroup: (
    name: string,
    description: string,
    color: string,
    accountIds: string[]
  ) => invoke<AccountGroup>("create_group", { name, description, color, accountIds }),
  updateGroup: (
    groupId: string,
    name: string,
    description: string,
    color: string,
    accountIds: string[],
    isFavorite: boolean
  ) =>
    invoke<AccountGroup>("update_group", {
      groupId,
      name,
      description,
      color,
      accountIds,
      isFavorite,
    }),
  deleteGroup: (groupId: string) => invoke<void>("delete_group", { groupId }),
  closeGroup: (groupId: string) => invoke<number>("close_group", { groupId }),

  // Multi-Instance & Process Monitor
  getRunningInstances: () =>
    invoke<RobloxInstanceInfo[]>("get_running_instances"),
  launchAccount: (accountId: string, placeId?: string) =>
    invoke<number | null>("launch_account", { accountId, placeId }),
  launchMultipleAccounts: (accountIds: string[]) =>
    invoke<string[]>("launch_multiple_accounts", { accountIds }),
  focusInstance: (pid: number) => invoke<void>("focus_instance", { pid }),
  closeInstance: (pid: number) => invoke<void>("close_instance", { pid }),
  forceCloseInstance: (pid: number) =>
    invoke<void>("force_close_instance_cmd", { pid }),
  closeAllInstances: () => invoke<number>("close_all_instances"),
  assignPidToAccount: (pid: number, accountId: string | null) =>
    invoke<void>("assign_pid_to_account", { pid, accountId }),
  setInstancePriority: (pid: number, priority: string) =>
    invoke<void>("set_instance_priority", { pid, priority }),
  getMultiInstanceStatus: () =>
    invoke<MultiInstanceStatus>("get_multi_instance_status"),
  setMultiInstanceEnabled: (enabled: boolean) =>
    invoke<MultiInstanceStatus>("set_multi_instance_enabled", { enabled }),
  reclaimMultiInstanceLock: () =>
    invoke<MultiInstanceStatus>("reclaim_multi_instance_lock"),
  getDiagnosticLogs: () =>
    invoke<DiagnosticLogResponse>("get_diagnostic_logs"),
  clearDiagnosticLogs: () => invoke<void>("clear_diagnostic_logs"),

  // Hotkeys
  saveHotkey: (binding: HotkeyBinding) =>
    invoke<HotkeyBinding[]>("save_hotkey", { binding }),
  deleteHotkey: (hotkeyId: string) =>
    invoke<HotkeyBinding[]>("delete_hotkey", { hotkeyId }),
  reloadHotkeys: () => invoke<HotkeyBinding[]>("reload_hotkeys"),

  // Input Control
  executeInputSequence: (
    targetPids: number[],
    steps: InputStep[],
    repetitions: number
  ) =>
    invoke<void>("execute_input_sequence", {
      targetPids,
      steps,
      repetitions,
    }),
  stopInputSequence: () => invoke<void>("stop_input_sequence"),
  getInputStatus: () => invoke<InputExecutionStatus>("get_input_status"),
  saveInputPreset: (preset: InputPreset) =>
    invoke<InputPreset[]>("save_input_preset", { preset }),
  deleteInputPreset: (presetId: string) =>
    invoke<InputPreset[]>("delete_input_preset", { presetId }),

  // Activity & Settings
  clearActivity: () => invoke<void>("clear_activity"),
  updateSettings: (settings: AppSettings) =>
    invoke<AppSettings>("update_settings", { settings }),
  exportMetadataJson: () => invoke<string>("export_metadata_json"),
  importMetadataJson: (json: string) =>
    invoke<PersistedData>("import_metadata_json", { json }),
  resetAllSettings: () => invoke<AppSettings>("reset_all_settings"),
};
