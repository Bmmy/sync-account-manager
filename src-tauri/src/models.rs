use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourcePreferences {
    pub preferred_cpu_percent: Option<u32>,
    pub memory_budget_mb: Option<u64>,
    pub alerts_enabled: bool,
    pub priority: String, // "below_normal" | "normal" | "above_normal" | "high"
}

impl Default for ResourcePreferences {
    fn default() -> Self {
        Self {
            preferred_cpu_percent: None,
            memory_budget_mb: Some(2048),
            alerts_enabled: true,
            priority: "normal".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub user_id: Option<u64>,
    pub avatar_url: Option<String>,
    pub description: Option<String>,
    pub tags: Vec<String>,
    pub is_favorite: bool,
    pub favorite_order: i32,
    pub is_main: bool,
    pub notes: String,
    pub default_place_id: Option<String>,
    pub has_secure_note: bool,
    #[serde(default)]
    pub has_auth_cookie: bool,
    pub resource_prefs: ResourcePreferences,
    pub created_at: String,
    pub last_launched_at: Option<String>,
    pub launch_count: u32,
    pub is_running: bool,
    pub active_pid: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountTag {
    pub id: String,
    pub name: String,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountGroup {
    pub id: String,
    pub name: String,
    pub description: String,
    pub color: String,
    pub account_ids: Vec<String>,
    pub is_favorite: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RobloxInstanceInfo {
    pub pid: u32,
    pub name: String,
    pub account_id: Option<String>,
    pub account_username: Option<String>,
    pub account_display_name: Option<String>,
    pub account_user_id: Option<u64>,
    pub avatar_url: Option<String>,
    pub is_managed: bool,
    pub cpu_percent: f32,
    pub memory_mb: f64,
    pub uptime_seconds: u64,
    pub launch_time: Option<String>,
    pub hwnd: Option<String>,
    pub window_title: String,
    pub window_status: String, // "Focused" | "Visible" | "Minimized" | "Loading"
    pub has_window: bool,
    pub status: String, // "Running" | "Starting" | "Warning"
    pub warning_message: Option<String>,
    pub priority: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyBinding {
    pub id: String,
    pub label: String,
    pub shortcut: String,
    pub action: String, // "focus_main" | "focus_account" | "show_sync" | "launch_selected" | "close_selected"
    pub target_account_id: Option<String>,
    pub launch_if_not_running: bool,
    pub enabled: bool,
    pub status: String, // "active" | "disabled" | "conflict"
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InputStep {
    pub key: String,          // "W", "A", "S", "D", "Space", "E", "Q", "Shift", etc.
    pub duration_ms: u64,
    pub delay_after_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InputPreset {
    pub id: String,
    pub name: String,
    pub description: String,
    pub steps: Vec<InputStep>,
    pub is_builtin: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InputExecutionStatus {
    pub is_running: bool,
    pub current_account: Option<String>,
    pub current_pid: Option<u32>,
    pub current_step: usize,
    pub total_steps: usize,
    pub current_rep: usize,
    pub total_reps: usize,
    pub message: String,
    pub target_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityEntry {
    pub id: String,
    pub timestamp: String,
    pub category: String, // "account" | "instance" | "hotkey" | "input" | "system" | "group"
    pub title: String,
    pub details: String,
    pub level: String, // "info" | "success" | "warning" | "error"
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub start_with_windows: bool,
    pub minimize_to_tray: bool,
    pub check_updates_on_start: bool,
    pub show_loading_screen: bool,
    pub animations_enabled: bool,
    pub card_density: String, // "comfortable" | "compact"
    pub monitor_refresh_ms: u64,
    pub cpu_alert_threshold: f32,
    pub ram_alert_threshold_mb: u64,
    pub alerts_enabled: bool,
    pub launch_delay_ms: u64,
    pub selected_account_id: Option<String>,
    #[serde(default)]
    pub default_launch_place_id: Option<String>,
    #[serde(default = "default_true")]
    pub snowfall_enabled: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            start_with_windows: false,
            minimize_to_tray: true,
            check_updates_on_start: true,
            show_loading_screen: true,
            animations_enabled: true,
            card_density: "comfortable".to_string(),
            monitor_refresh_ms: 1500,
            cpu_alert_threshold: 85.0,
            ram_alert_threshold_mb: 3072,
            alerts_enabled: true,
            launch_delay_ms: 2500,
            selected_account_id: None,
            default_launch_place_id: None,
            snowfall_enabled: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersistedData {
    pub version: u32,
    pub accounts: Vec<Account>,
    pub tags: Vec<AccountTag>,
    pub groups: Vec<AccountGroup>,
    pub hotkeys: Vec<HotkeyBinding>,
    pub presets: Vec<InputPreset>,
    pub activity: Vec<ActivityEntry>,
    pub settings: AppSettings,
    #[serde(default)]
    pub pid_account_map: HashMap<u32, String>,
}

impl Default for PersistedData {
    fn default() -> Self {
        Self {
            version: 1,
            accounts: Vec::new(),
            tags: default_tags(),
            groups: Vec::new(),
            hotkeys: default_hotkeys(),
            presets: default_presets(),
            activity: Vec::new(),
            settings: AppSettings::default(),
            pid_account_map: HashMap::new(),
        }
    }
}

pub fn default_tags() -> Vec<AccountTag> {
    vec![
        AccountTag {
            id: "tag-main".to_string(),
            name: "Main".to_string(),
            color: "#9333EA".to_string(),
        },
        AccountTag {
            id: "tag-trading".to_string(),
            name: "Trading".to_string(),
            color: "#A855F7".to_string(),
        },
        AccountTag {
            id: "tag-farming".to_string(),
            name: "Farming".to_string(),
            color: "#7C3AED".to_string(),
        },
        AccountTag {
            id: "tag-alt".to_string(),
            name: "Alternate".to_string(),
            color: "#6366F1".to_string(),
        },
        AccountTag {
            id: "tag-friends".to_string(),
            name: "Friends".to_string(),
            color: "#C084FC".to_string(),
        },
        AccountTag {
            id: "tag-testing".to_string(),
            name: "Testing".to_string(),
            color: "#8B5CF6".to_string(),
        },
    ]
}

pub fn default_hotkeys() -> Vec<HotkeyBinding> {
    vec![
        HotkeyBinding {
            id: "hk-main".to_string(),
            label: "Focus Main Account".to_string(),
            shortcut: "F1".to_string(),
            action: "focus_main".to_string(),
            target_account_id: None,
            launch_if_not_running: false,
            enabled: true,
            status: "disabled".to_string(),
            error_message: None,
        },
        HotkeyBinding {
            id: "hk-show".to_string(),
            label: "Show / Focus SYNC".to_string(),
            shortcut: "F4".to_string(),
            action: "show_sync".to_string(),
            target_account_id: None,
            launch_if_not_running: false,
            enabled: true,
            status: "disabled".to_string(),
            error_message: None,
        },
        HotkeyBinding {
            id: "hk-launch".to_string(),
            label: "Launch Selected Account".to_string(),
            shortcut: "F5".to_string(),
            action: "launch_selected".to_string(),
            target_account_id: None,
            launch_if_not_running: true,
            enabled: false,
            status: "disabled".to_string(),
            error_message: None,
        },
        HotkeyBinding {
            id: "hk-close".to_string(),
            label: "Close Selected Instance".to_string(),
            shortcut: "F6".to_string(),
            action: "close_selected".to_string(),
            target_account_id: None,
            launch_if_not_running: false,
            enabled: false,
            status: "disabled".to_string(),
            error_message: None,
        },
    ]
}

pub fn default_presets() -> Vec<InputPreset> {
    vec![
        InputPreset {
            id: "preset-walk-fwd".to_string(),
            name: "Walk Forward".to_string(),
            description: "Hold W to walk forward for a short burst".to_string(),
            steps: vec![InputStep {
                key: "W".to_string(),
                duration_ms: 850,
                delay_after_ms: 150,
            }],
            is_builtin: true,
        },
        InputPreset {
            id: "preset-walk-back".to_string(),
            name: "Walk Backward".to_string(),
            description: "Hold S to step backward".to_string(),
            steps: vec![InputStep {
                key: "S".to_string(),
                duration_ms: 850,
                delay_after_ms: 150,
            }],
            is_builtin: true,
        },
        InputPreset {
            id: "preset-jump".to_string(),
            name: "Jump".to_string(),
            description: "Tap Space to jump once per repetition".to_string(),
            steps: vec![InputStep {
                key: "Space".to_string(),
                duration_ms: 120,
                delay_after_ms: 350,
            }],
            is_builtin: true,
        },
        InputPreset {
            id: "preset-walk-jump".to_string(),
            name: "Walk & Jump".to_string(),
            description: "Walk forward then jump once".to_string(),
            steps: vec![
                InputStep {
                    key: "W".to_string(),
                    duration_ms: 600,
                    delay_after_ms: 80,
                },
                InputStep {
                    key: "Space".to_string(),
                    duration_ms: 120,
                    delay_after_ms: 250,
                },
            ],
            is_builtin: true,
        },
    ]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RobloxPublicProfile {
    pub user_id: u64,
    pub username: String,
    pub display_name: String,
    pub description: Option<String>,
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardStats {
    pub total_accounts: usize,
    pub running_accounts: usize,
    pub offline_accounts: usize,
    pub total_instances: usize,
    pub combined_cpu_percent: f32,
    pub combined_ram_mb: f64,
    pub system_ram_total_mb: f64,
    pub system_ram_used_mb: f64,
    pub roblox_installed: bool,
    pub roblox_version_path: Option<String>,
    pub active_hotkeys: usize,
    pub dpapi_available: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportBundle {
    pub app: String,
    pub version: String,
    pub exported_at: String,
    pub accounts: Vec<Account>,
    pub tags: Vec<AccountTag>,
    pub groups: Vec<AccountGroup>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub message: String,
}
