export interface ResourcePreferences {
  preferredCpuPercent: number | null;
  memoryBudgetMb: number | null;
  alertsEnabled: boolean;
  priority: "below_normal" | "normal" | "above_normal" | "high" | string;
}

export interface Account {
  id: string;
  username: string;
  displayName: string;
  userId: number | null;
  avatarUrl: string | null;
  description: string | null;
  tags: string[];
  isFavorite: boolean;
  favoriteOrder: number;
  isMain: boolean;
  notes: string;
  defaultPlaceId: string | null;
  hasSecureNote: boolean;
  hasAuthCookie: boolean;
  resourcePrefs: ResourcePreferences;
  createdAt: string;
  lastLaunchedAt: string | null;
  launchCount: number;
  isRunning: boolean;
  activePid: number | null;
}

export interface AccountTag {
  id: string;
  name: string;
  color: string;
}

export interface AccountGroup {
  id: string;
  name: string;
  description: string;
  color: string;
  accountIds: string[];
  isFavorite: boolean;
  createdAt: string;
}

export interface RobloxInstanceInfo {
  pid: number;
  name: string;
  accountId: string | null;
  accountUsername: string | null;
  accountDisplayName: string | null;
  accountUserId: number | null;
  avatarUrl: string | null;
  isManaged: boolean;
  cpuPercent: number;
  memoryMb: number;
  uptimeSeconds: number;
  launchTime: string | null;
  hwnd: string | null;
  windowTitle: string;
  windowStatus: "Focused" | "Visible" | "Minimized" | "Loading" | string;
  hasWindow: boolean;
  status: "Running" | "Starting" | "Warning" | string;
  warningMessage: string | null;
  priority: string;
}

export interface MultiInstanceStatus {
  enabled: boolean;
  ownsMutex: boolean;
  ownsEvent: boolean;
  status: "active" | "blocked" | "disabled" | string;
  message: string;
}

export interface DiagnosticEntry {
  timestamp: string;
  level: "info" | "success" | "warning" | "error" | string;
  event: string;
  account: string | null;
  detail: string;
}

export interface DiagnosticLogResponse {
  logFile: string;
  entries: DiagnosticEntry[];
}

export interface HotkeyBinding {
  id: string;
  label: string;
  shortcut: string;
  action: "focus_main" | "focus_account" | "show_sync" | "launch_selected" | "close_selected" | string;
  targetAccountId: string | null;
  launchIfNotRunning: boolean;
  enabled: boolean;
  status: "active" | "disabled" | "conflict" | string;
  errorMessage: string | null;
}

export interface InputStep {
  key: string;
  durationMs: number;
  delayAfterMs: number;
}

export interface InputPreset {
  id: string;
  name: string;
  description: string;
  steps: InputStep[];
  isBuiltin: boolean;
}

export interface InputExecutionStatus {
  isRunning: boolean;
  currentAccount: string | null;
  currentPid: number | null;
  currentStep: number;
  totalSteps: number;
  currentRep: number;
  totalReps: number;
  message: string;
  targetCount: number;
}

export interface ActivityEntry {
  id: string;
  timestamp: string;
  category: "account" | "instance" | "hotkey" | "input" | "system" | "group" | string;
  title: string;
  details: string;
  level: "info" | "success" | "warning" | "error" | string;
}

export interface AppSettings {
  startWithWindows: boolean;
  minimizeToTray: boolean;
  checkUpdatesOnStart: boolean;
  showLoadingScreen: boolean;
  animationsEnabled: boolean;
  cardDensity: "comfortable" | "compact" | string;
  monitorRefreshMs: number;
  cpuAlertThreshold: number;
  ramAlertThresholdMb: number;
  alertsEnabled: boolean;
  launchDelayMs: number;
  selectedAccountId: string | null;
  defaultLaunchPlaceId: string | null;
  snowfallEnabled: boolean;
}

export interface PersistedData {
  version: number;
  accounts: Account[];
  tags: AccountTag[];
  groups: AccountGroup[];
  hotkeys: HotkeyBinding[];
  presets: InputPreset[];
  activity: ActivityEntry[];
  settings: AppSettings;
}

export interface RobloxPublicProfile {
  userId: number;
  username: string;
  displayName: string;
  description: string | null;
  avatarUrl: string | null;
}

export interface DashboardStats {
  totalAccounts: number;
  runningAccounts: number;
  offlineAccounts: number;
  totalInstances: number;
  combinedCpuPercent: number;
  combinedRamMb: number;
  systemRamTotalMb: number;
  systemRamUsedMb: number;
  robloxInstalled: boolean;
  robloxVersionPath: string | null;
  activeHotkeys: number;
  dpapiAvailable: boolean;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  message: string;
}

export interface StorageInfo {
  dataDir: string;
  dataFile: string;
  vaultFile: string;
  vaultEntries: number;
  dpapiEnabled: boolean;
}

export type PageId =
  | "overview"
  | "accounts"
  | "multi-instance"
  | "groups"
  | "process-monitor"
  | "input-control"
  | "activity"
  | "settings";

export interface ToastItem {
  id: string;
  type: "info" | "success" | "warning" | "error";
  message: string;
}
