use crate::diagnostics::DiagnosticLogger;
use crate::hotkeys::HotkeyManager;
use crate::input_ctrl::InputController;
use crate::models::*;
use crate::multi_instance::{MultiInstanceGuard, MultiInstanceStatus};
use crate::process_mgr::{
    close_instance_gracefully, focus_window_by_pid, force_close_instance, set_process_priority,
    ProcessMonitor,
};
use crate::roblox;
use crate::startup;
use crate::storage;
use chrono::Utc;
use std::collections::HashSet;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

pub struct AppState {
    pub data: Arc<Mutex<PersistedData>>,
    pub monitor: Arc<ProcessMonitor>,
    pub hotkeys: Arc<HotkeyManager>,
    pub input_ctrl: InputController,
    pub multi_instance: Arc<MultiInstanceGuard>,
    pub diagnostics: Arc<DiagnosticLogger>,
}

pub fn push_activity(
    data: &mut PersistedData,
    category: &str,
    title: impl Into<String>,
    details: impl Into<String>,
    level: &str,
) {
    data.activity.insert(
        0,
        ActivityEntry {
            id: Uuid::new_v4().to_string(),
            timestamp: Utc::now().to_rfc3339(),
            category: category.to_string(),
            title: title.into(),
            details: details.into(),
            level: level.to_string(),
        },
    );
    if data.activity.len() > 250 {
        data.activity.truncate(250);
    }
}

pub fn sync_running_flags(data: &mut PersistedData, instances: &[RobloxInstanceInfo]) {
    let active_pids: HashSet<u32> = instances.iter().map(|i| i.pid).collect();
    data.pid_account_map.retain(|pid, _| active_pids.contains(pid));

    for acc in &mut data.accounts {
        let pid = data
            .pid_account_map
            .iter()
            .find(|(_, aid)| *aid == &acc.id)
            .map(|(pid, _)| *pid);
        acc.is_running = pid.is_some();
        acc.active_pid = pid;
        acc.has_secure_note = storage::has_secret(&acc.id);
        acc.has_auth_cookie = storage::has_auth_cookie(&acc.id);
    }
}

fn apply_hotkey_statuses(data: &mut PersistedData, hotkeys: &HotkeyManager) {
    let res = hotkeys.reload(data.hotkeys.clone());
    for hk in &mut data.hotkeys {
        if let Some((status, err)) = res.statuses.get(&hk.id) {
            hk.status = status.clone();
            hk.error_message = err.clone();
        }
    }
}

#[tauri::command]
pub fn get_app_state(state: State<'_, AppState>) -> Result<PersistedData, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let instances = state.monitor.snapshot_roblox_instances(&data);
    sync_running_flags(&mut data, &instances);
    data.settings.start_with_windows = startup::is_start_with_windows_enabled();
    Ok(data.clone())
}

#[tauri::command]
pub fn get_dashboard_stats(state: State<'_, AppState>) -> Result<DashboardStats, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let instances = state.monitor.snapshot_roblox_instances(&data);
    sync_running_flags(&mut data, &instances);

    let total_accounts = data.accounts.len();
    let running_accounts = data.accounts.iter().filter(|a| a.is_running).count();
    let offline_accounts = total_accounts.saturating_sub(running_accounts);
    let total_instances = instances.len();
    let combined_cpu_percent: f32 = instances.iter().map(|i| i.cpu_percent).sum();
    let combined_ram_mb: f64 = instances.iter().map(|i| i.memory_mb).sum();
    let (system_ram_total_mb, system_ram_used_mb) = state.monitor.get_system_memory();
    let roblox_path = roblox::find_roblox_executable();
    let active_hotkeys = data.hotkeys.iter().filter(|h| h.status == "active").count();

    Ok(DashboardStats {
        total_accounts,
        running_accounts,
        offline_accounts,
        total_instances,
        combined_cpu_percent: (combined_cpu_percent * 10.0).round() / 10.0,
        combined_ram_mb: (combined_ram_mb * 10.0).round() / 10.0,
        system_ram_total_mb: (system_ram_total_mb * 10.0).round() / 10.0,
        system_ram_used_mb: (system_ram_used_mb * 10.0).round() / 10.0,
        roblox_installed: roblox_path.is_some() || roblox::is_roblox_protocol_registered(),
        roblox_version_path: roblox_path.map(|p| p.to_string_lossy().to_string()),
        active_hotkeys,
        dpapi_available: storage::dpapi_available(),
    })
}

#[tauri::command]
pub fn check_for_updates() -> UpdateCheckResult {
    let current = env!("CARGO_PKG_VERSION").to_string();
    UpdateCheckResult {
        current_version: current.clone(),
        latest_version: current,
        update_available: false,
        message: "You are running the latest local release of SYNC.".to_string(),
    }
}

// =========================================================================
// Account Management
// =========================================================================

#[tauri::command]
pub async fn lookup_roblox_profile(query: String) -> Result<RobloxPublicProfile, String> {
    let trimmed = query.trim().trim_start_matches('@');
    if trimmed.is_empty() {
        return Err("Enter a Roblox username or numeric User ID".to_string());
    }
    if trimmed.chars().all(|c| c.is_ascii_digit()) {
        let id = trimmed
            .parse::<u64>()
            .map_err(|_| "Invalid Roblox User ID".to_string())?;
        roblox::fetch_profile_by_id(id).await
    } else {
        roblox::fetch_profile_by_username(trimmed).await
    }
}

#[tauri::command]
pub async fn validate_roblox_cookie(cookie: String) -> Result<RobloxPublicProfile, String> {
    roblox::validate_cookie(&cookie).await
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddAccountPayload {
    pub username: String,
    pub display_name: Option<String>,
    pub user_id: Option<u64>,
    pub avatar_url: Option<String>,
    pub description: Option<String>,
    pub tags: Vec<String>,
    pub is_favorite: bool,
    pub is_main: bool,
    pub notes: String,
    pub default_place_id: Option<String>,
    pub secure_note: Option<String>,
    pub auth_cookie: Option<String>,
}

#[tauri::command]
pub fn add_account(
    payload: AddAccountPayload,
    state: State<'_, AppState>,
) -> Result<Account, String> {
    let username = payload.username.trim().trim_start_matches('@').to_string();
    if username.is_empty() {
        return Err("Username is required".to_string());
    }

    let mut data = state.data.lock().map_err(|_| "State lock failed")?;

    if data
        .accounts
        .iter()
        .any(|a| a.username.eq_ignore_ascii_case(&username))
    {
        return Err(format!("Account '{}' is already saved in SYNC", username));
    }

    if let Some(uid) = payload.user_id {
        if let Some(existing) = data.accounts.iter().find(|a| a.user_id == Some(uid)) {
            return Err(format!(
                "Roblox User ID {} is already saved as @{} in SYNC",
                uid, existing.username
            ));
        }
    }

    let id = Uuid::new_v4().to_string();
    let has_sec = if let Some(ref sec) = payload.secure_note {
        if !sec.trim().is_empty() {
            storage::store_secret(&id, sec.trim())?;
            true
        } else {
            false
        }
    } else {
        false
    };

    let has_cookie = if let Some(ref ck) = payload.auth_cookie {
        if !ck.trim().is_empty() {
            storage::store_auth_cookie(&id, ck.trim())?;
            true
        } else {
            false
        }
    } else {
        false
    };

    if payload.is_main {
        for acc in &mut data.accounts {
            acc.is_main = false;
        }
    }

    let max_fav = data
        .accounts
        .iter()
        .filter(|a| a.is_favorite)
        .map(|a| a.favorite_order)
        .max()
        .unwrap_or(0);

    let account = Account {
        id: id.clone(),
        username: username.clone(),
        display_name: payload
            .display_name
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| username.clone()),
        user_id: payload.user_id,
        avatar_url: payload.avatar_url,
        description: payload.description,
        tags: payload.tags,
        is_favorite: payload.is_favorite,
        favorite_order: if payload.is_favorite { max_fav + 1 } else { 0 },
        is_main: payload.is_main,
        notes: payload.notes,
        default_place_id: payload
            .default_place_id
            .filter(|s| !s.trim().is_empty()),
        has_secure_note: has_sec,
        has_auth_cookie: has_cookie,
        resource_prefs: ResourcePreferences::default(),
        created_at: Utc::now().to_rfc3339(),
        last_launched_at: None,
        launch_count: 0,
        is_running: false,
        active_pid: None,
    };

    data.accounts.push(account.clone());
    if data.settings.selected_account_id.is_none() {
        data.settings.selected_account_id = Some(id.clone());
    }

    push_activity(
        &mut data,
        "account",
        "Account Added",
        format!("Saved @{} to your SYNC library.", username),
        "success",
    );
    storage::save_data(&data)?;
    Ok(account)
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAccountPayload {
    pub id: String,
    pub display_name: Option<String>,
    pub tags: Vec<String>,
    pub is_favorite: bool,
    pub is_main: bool,
    pub notes: String,
    pub default_place_id: Option<String>,
    pub secure_note: Option<String>, // None = leave unchanged, Some("") = clear, Some(x) = update
    pub auth_cookie: Option<String>, // None = leave unchanged, Some("") = clear, Some(x) = update
    pub resource_prefs: ResourcePreferences,
}

#[tauri::command]
pub fn update_account(
    payload: UpdateAccountPayload,
    state: State<'_, AppState>,
) -> Result<Account, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;

    if payload.is_main {
        for acc in &mut data.accounts {
            acc.is_main = false;
        }
    }

    let acc_idx = data
        .accounts
        .iter()
        .position(|a| a.id == payload.id)
        .ok_or_else(|| "Account not found".to_string())?;

    if let Some(sec) = payload.secure_note {
        if sec.trim().is_empty() {
            storage::delete_secret(&payload.id)?;
            data.accounts[acc_idx].has_secure_note = false;
        } else {
            storage::store_secret(&payload.id, sec.trim())?;
            data.accounts[acc_idx].has_secure_note = true;
        }
    }

    if let Some(ck) = payload.auth_cookie {
        if ck.trim().is_empty() {
            storage::delete_auth_cookie(&payload.id)?;
            data.accounts[acc_idx].has_auth_cookie = false;
        } else {
            storage::store_auth_cookie(&payload.id, ck.trim())?;
            data.accounts[acc_idx].has_auth_cookie = true;
        }
    }

    let acc = &mut data.accounts[acc_idx];
    if let Some(dn) = payload.display_name {
        if !dn.trim().is_empty() {
            acc.display_name = dn.trim().to_string();
        }
    }
    acc.tags = payload.tags;
    acc.is_favorite = payload.is_favorite;
    acc.is_main = payload.is_main;
    acc.notes = payload.notes;
    acc.default_place_id = payload.default_place_id.filter(|s| !s.trim().is_empty());
    acc.resource_prefs = payload.resource_prefs;

    // Apply priority immediately if running
    if let Some(pid) = acc.active_pid {
        let _ = set_process_priority(pid, &acc.resource_prefs.priority);
    }

    let updated = acc.clone();
    push_activity(
        &mut data,
        "account",
        "Account Updated",
        format!("Updated settings for @{}.", updated.username),
        "info",
    );
    storage::save_data(&data)?;
    Ok(updated)
}

#[tauri::command]
pub fn delete_account(account_id: String, state: State<'_, AppState>) -> Result<(), String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let idx = data
        .accounts
        .iter()
        .position(|a| a.id == account_id)
        .ok_or_else(|| "Account not found".to_string())?;
    let removed = data.accounts.remove(idx);

    let _ = storage::delete_secret(&account_id);
    let _ = storage::delete_auth_cookie(&account_id);
    data.pid_account_map.retain(|_, aid| aid != &account_id);
    for group in &mut data.groups {
        group.account_ids.retain(|id| id != &account_id);
    }
    for hk in &mut data.hotkeys {
        if hk.target_account_id.as_deref() == Some(account_id.as_str()) {
            hk.target_account_id = None;
        }
    }
    if data.settings.selected_account_id.as_deref() == Some(account_id.as_str()) {
        data.settings.selected_account_id = data.accounts.first().map(|a| a.id.clone());
    }

    push_activity(
        &mut data,
        "account",
        "Account Removed",
        format!("Removed @{} and cleared its protected vault entry.", removed.username),
        "warning",
    );
    storage::save_data(&data)?;
    Ok(())
}

#[tauri::command]
pub async fn refresh_account(
    account_id: String,
    state: State<'_, AppState>,
) -> Result<Account, String> {
    let (user_id, username) = {
        let data = state.data.lock().map_err(|_| "State lock failed")?;
        let acc = data
            .accounts
            .iter()
            .find(|a| a.id == account_id)
            .ok_or_else(|| "Account not found".to_string())?;
        (acc.user_id, acc.username.clone())
    };

    let profile = match user_id {
        Some(id) => roblox::fetch_profile_by_id(id).await?,
        None => roblox::fetch_profile_by_username(&username).await?,
    };

    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let acc = data
        .accounts
        .iter_mut()
        .find(|a| a.id == account_id)
        .ok_or_else(|| "Account not found".to_string())?;

    acc.user_id = Some(profile.user_id);
    acc.username = profile.username.clone();
    acc.display_name = profile.display_name;
    acc.description = profile.description;
    acc.avatar_url = profile.avatar_url;

    let updated = acc.clone();
    push_activity(
        &mut data,
        "account",
        "Profile Refreshed",
        format!("Synced public profile & avatar for @{}.", profile.username),
        "info",
    );
    storage::save_data(&data)?;
    Ok(updated)
}

#[tauri::command]
pub fn toggle_favorite(account_id: String, state: State<'_, AppState>) -> Result<Account, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let max_fav = data
        .accounts
        .iter()
        .filter(|a| a.is_favorite)
        .map(|a| a.favorite_order)
        .max()
        .unwrap_or(0);

    let acc = data
        .accounts
        .iter_mut()
        .find(|a| a.id == account_id)
        .ok_or_else(|| "Account not found".to_string())?;
    acc.is_favorite = !acc.is_favorite;
    if acc.is_favorite {
        acc.favorite_order = max_fav + 1;
    }
    let updated = acc.clone();
    storage::save_data(&data)?;
    Ok(updated)
}

#[tauri::command]
pub fn reorder_favorites(ordered_ids: Vec<String>, state: State<'_, AppState>) -> Result<(), String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    for (idx, id) in ordered_ids.iter().enumerate() {
        if let Some(acc) = data.accounts.iter_mut().find(|a| &a.id == id) {
            acc.favorite_order = idx as i32;
        }
    }
    storage::save_data(&data)?;
    Ok(())
}

#[tauri::command]
pub fn set_main_account(account_id: String, state: State<'_, AppState>) -> Result<(), String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let mut name = String::new();
    for acc in &mut data.accounts {
        if acc.id == account_id {
            acc.is_main = true;
            name = acc.username.clone();
        } else {
            acc.is_main = false;
        }
    }
    if !name.is_empty() {
        push_activity(
            &mut data,
            "account",
            "Main Account Changed",
            format!("@{} is now your primary hotkey account.", name),
            "info",
        );
    }
    storage::save_data(&data)?;
    Ok(())
}

#[tauri::command]
pub fn reveal_secure_note(account_id: String) -> Result<Option<String>, String> {
    storage::reveal_secret(&account_id)
}

#[tauri::command]
pub fn open_roblox_login_page() -> Result<(), String> {
    roblox::open_roblox_login()
}

// =========================================================================
// Tags
// =========================================================================

#[tauri::command]
pub fn create_tag(
    name: String,
    color: String,
    state: State<'_, AppState>,
) -> Result<AccountTag, String> {
    let clean = name.trim().to_string();
    if clean.is_empty() {
        return Err("Tag name cannot be empty".to_string());
    }
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    if data.tags.iter().any(|t| t.name.eq_ignore_ascii_case(&clean)) {
        return Err("Tag already exists".to_string());
    }
    let tag = AccountTag {
        id: format!("tag-{}", Uuid::new_v4()),
        name: clean,
        color: if color.trim().is_empty() {
            "#9333EA".to_string()
        } else {
            color
        },
    };
    data.tags.push(tag.clone());
    storage::save_data(&data)?;
    Ok(tag)
}

#[tauri::command]
pub fn update_tag(
    tag_id: String,
    name: String,
    color: String,
    state: State<'_, AppState>,
) -> Result<AccountTag, String> {
    let clean = name.trim().to_string();
    if clean.is_empty() {
        return Err("Tag name cannot be empty".to_string());
    }
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let tag = data
        .tags
        .iter_mut()
        .find(|t| t.id == tag_id)
        .ok_or_else(|| "Tag not found".to_string())?;
    tag.name = clean;
    if !color.trim().is_empty() {
        tag.color = color;
    }
    let updated = tag.clone();
    storage::save_data(&data)?;
    Ok(updated)
}

#[tauri::command]
pub fn delete_tag(tag_id: String, state: State<'_, AppState>) -> Result<(), String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    data.tags.retain(|t| t.id != tag_id);
    for acc in &mut data.accounts {
        acc.tags.retain(|id| id != &tag_id);
    }
    storage::save_data(&data)?;
    Ok(())
}

// =========================================================================
// Groups
// =========================================================================

#[tauri::command]
pub fn create_group(
    name: String,
    description: String,
    color: String,
    account_ids: Vec<String>,
    state: State<'_, AppState>,
) -> Result<AccountGroup, String> {
    let clean = name.trim().to_string();
    if clean.is_empty() {
        return Err("Group name cannot be empty".to_string());
    }
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let group = AccountGroup {
        id: format!("grp-{}", Uuid::new_v4()),
        name: clean.clone(),
        description,
        color: if color.trim().is_empty() {
            "#9333EA".to_string()
        } else {
            color
        },
        account_ids,
        is_favorite: false,
        created_at: Utc::now().to_rfc3339(),
    };
    data.groups.push(group.clone());
    push_activity(
        &mut data,
        "group",
        "Group Created",
        format!("Created group '{}'.", clean),
        "success",
    );
    storage::save_data(&data)?;
    Ok(group)
}

#[tauri::command]
pub fn update_group(
    group_id: String,
    name: String,
    description: String,
    color: String,
    account_ids: Vec<String>,
    is_favorite: bool,
    state: State<'_, AppState>,
) -> Result<AccountGroup, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let group = data
        .groups
        .iter_mut()
        .find(|g| g.id == group_id)
        .ok_or_else(|| "Group not found".to_string())?;
    group.name = name.trim().to_string();
    group.description = description;
    group.color = color;
    group.account_ids = account_ids;
    group.is_favorite = is_favorite;
    let updated = group.clone();
    storage::save_data(&data)?;
    Ok(updated)
}

#[tauri::command]
pub fn delete_group(group_id: String, state: State<'_, AppState>) -> Result<(), String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    data.groups.retain(|g| g.id != group_id);
    storage::save_data(&data)?;
    Ok(())
}

// =========================================================================
// Multi-Instance & Process Monitor
// =========================================================================

#[tauri::command]
pub fn get_running_instances(state: State<'_, AppState>) -> Result<Vec<RobloxInstanceInfo>, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let instances = state.monitor.snapshot_roblox_instances(&data);
    sync_running_flags(&mut data, &instances);
    Ok(instances)
}

pub fn launch_account_internal(
    account_id: &str,
    data: &Arc<Mutex<PersistedData>>,
    monitor: &Arc<ProcessMonitor>,
    multi_instance: Option<&Arc<MultiInstanceGuard>>,
    diagnostics: Option<&Arc<DiagnosticLogger>>,
) -> Result<Option<u32>, String> {
    launch_account_with_place(account_id, None, data, monitor, multi_instance, diagnostics)
}

pub fn launch_account_with_place(
    account_id: &str,
    override_place_id: Option<String>,
    data: &Arc<Mutex<PersistedData>>,
    monitor: &Arc<ProcessMonitor>,
    multi_instance: Option<&Arc<MultiInstanceGuard>>,
    diagnostics: Option<&Arc<DiagnosticLogger>>,
) -> Result<Option<u32>, String> {
    let (username, user_id, place_id, priority, existing_pids) = {
        let guard = data.lock().map_err(|_| "State lock failed")?;
        let acc = guard
            .accounts
            .iter()
            .find(|a| a.id == account_id)
            .ok_or_else(|| "Account not found".to_string())?;
        let existing: HashSet<u32> = monitor
            .snapshot_roblox_instances(&guard)
            .into_iter()
            .map(|i| i.pid)
            .collect();
        let resolved_place = override_place_id
            .filter(|s| !s.trim().is_empty())
            .or_else(|| acc.default_place_id.clone().filter(|s| !s.trim().is_empty()))
            .or_else(|| {
                guard
                    .settings
                    .default_launch_place_id
                    .clone()
                    .filter(|s| !s.trim().is_empty())
            });
        (
            acc.username.clone(),
            acc.user_id,
            resolved_place,
            acc.resource_prefs.priority.clone(),
            existing,
        )
    };

    if let Some(diag) = diagnostics {
        diag.log(
            "info",
            "LAUNCH_REQUEST",
            Some(&username),
            format!(
                "Selected @{} (User ID: {:?}, Place ID: {}). Existing Roblox PIDs: {:?}",
                username,
                user_id,
                place_id.as_deref().unwrap_or("none"),
                existing_pids
            ),
        );
    }

    if let Some(mi) = multi_instance {
        let st = mi.status();
        if let Some(diag) = diagnostics {
            diag.log(
                if st.status == "active" { "info" } else { "warning" },
                "SINGLETON_STATUS",
                Some(&username),
                format!("Multi-instance lock: {} — {}", st.status, st.message),
            );
        }
        // Warn clearly if another Roblox client is running and SYNC doesn't own the singleton lock
        if !existing_pids.is_empty() && st.status == "blocked" {
            let msg = "Another Roblox instance is already running and owns ROBLOX_singletonMutex. Close existing Roblox clients once so SYNC can hold the singleton lock, then relaunch your accounts through SYNC.";
            if let Some(diag) = diagnostics {
                diag.log("error", "LAUNCH_BLOCKED", Some(&username), msg);
            }
            return Err(msg.to_string());
        }
    }

    // If account has a DPAPI-protected auth cookie, verify identity FIRST then exchange for a one-time Roblox auth ticket
    let launched_pid = match storage::get_auth_cookie_internal(account_id) {
        Ok(Some(cookie)) => {
            if let Some(diag) = diagnostics {
                diag.log(
                    "info",
                    "AUTH_IDENTITY_CHECK",
                    Some(&username),
                    "Verifying DPAPI session belongs strictly to the selected account...",
                );
            }

            let verified = match roblox::verify_cookie_identity_blocking(&cookie, user_id, &username) {
                Ok(p) => p,
                Err(err) => {
                    if let Some(diag) = diagnostics {
                        diag.log("error", "AUTH_IDENTITY_MISMATCH", Some(&username), &err);
                    }
                    return Err(err);
                }
            };

            if let Some(diag) = diagnostics {
                diag.log(
                    "success",
                    "AUTH_IDENTITY_OK",
                    Some(&verified.username),
                    format!(
                        "Verified session identity: @{} (User ID {}).",
                        verified.username, verified.user_id
                    ),
                );
            }

            // Warn clearly if launching without a Place ID (home app shares RobloxCookies.dat)
            if place_id.is_none() {
                if let Some(diag) = diagnostics {
                    diag.log(
                        "warning",
                        "SHARED_SESSION_WARNING",
                        Some(&verified.username),
                        "No Place ID set — Roblox desktop app (launchmode:app) reads shared %LOCALAPPDATA%\\Roblox\\LocalStorage\\RobloxCookies.dat instead of the per-launch auth ticket. Set a Place ID for guaranteed isolated multi-account sessions.",
                    );
                }
            }

            if let Some(diag) = diagnostics {
                diag.log(
                    "info",
                    "AUTH_TICKET_START",
                    Some(&verified.username),
                    "Requesting single-use Roblox auth ticket...",
                );
            }
            match roblox::fetch_auth_ticket_blocking(&cookie) {
                Ok(ticket) => {
                    if let Some(diag) = diagnostics {
                        diag.log(
                            "success",
                            "AUTH_TICKET_OK",
                            Some(&verified.username),
                            format!(
                                "Auth ticket received. Spawning RobloxPlayerBeta.exe directly ({})...",
                                if place_id.is_some() { "launchmode:play" } else { "launchmode:app" }
                            ),
                        );
                    }
                    roblox::launch_roblox_with_ticket(&ticket, place_id.as_deref()).map_err(|e| {
                        if let Some(diag) = diagnostics {
                            diag.log("error", "SPAWN_FAILED", Some(&verified.username), &e);
                        }
                        e
                    })?
                }
                Err(err) => {
                    if let Some(diag) = diagnostics {
                        diag.log(
                            "error",
                            "AUTH_TICKET_FAILED",
                            Some(&verified.username),
                            format!("Auth ticket failed: {}", err),
                        );
                    }
                    return Err(format!(
                        "Authentication ticket failed for @{}: {}",
                        verified.username, err
                    ));
                }
            }
        }
        Ok(None) => {
            if let Some(diag) = diagnostics {
                diag.log(
                    "info",
                    "UNAUTH_LAUNCH",
                    Some(&username),
                    "No stored auth cookie — launching default Roblox client.",
                );
            }
            roblox::launch_roblox(place_id.as_deref()).map_err(|e| {
                if let Some(diag) = diagnostics {
                    diag.log("error", "SPAWN_FAILED", Some(&username), &e);
                }
                e
            })?
        }
        Err(err) => {
            if let Some(diag) = diagnostics {
                diag.log(
                    "error",
                    "VAULT_READ_FAILED",
                    Some(&username),
                    format!("DPAPI vault read error: {}", err),
                );
            }
            return Err(format!("Could not read stored credential for @{}: {}", username, err));
        }
    };

    // Poll up to 8 seconds for the newly created RobloxPlayerBeta.exe process
    let mut tracked_pid = launched_pid;
    if tracked_pid.is_none() {
        for _ in 0..16 {
            std::thread::sleep(std::time::Duration::from_millis(500));
            let Ok(guard) = data.lock() else { break };
            let after = monitor.snapshot_roblox_instances(&guard);
            if let Some(found) = after
                .into_iter()
                .find(|i| !existing_pids.contains(&i.pid) && !guard.pid_account_map.contains_key(&i.pid))
            {
                tracked_pid = Some(found.pid);
                break;
            }
        }
    }

    // Verify the spawned process stays alive (catches silent single-instance self-exit)
    if let Some(pid) = tracked_pid {
        if let Some(diag) = diagnostics {
            diag.log(
                "info",
                "PROCESS_DETECTED",
                Some(&username),
                format!("Detected RobloxPlayerBeta.exe PID {}. Verifying stability...", pid),
            );
        }
        std::thread::sleep(std::time::Duration::from_millis(1200));
        if !monitor.is_pid_alive(pid) {
            let msg = format!(
                "Roblox client PID {} started for @{} but exited immediately. This usually happens if another process holds ROBLOX_singletonMutex or the launch ticket was rejected.",
                pid, username
            );
            if let Some(diag) = diagnostics {
                diag.log("error", "PROCESS_EXITED_EARLY", Some(&username), &msg);
            }
            return Err(msg);
        }
    } else if let Some(diag) = diagnostics {
        diag.log(
            "warning",
            "PROCESS_NOT_DETECTED",
            Some(&username),
            "No new RobloxPlayerBeta.exe PID appeared within 8 seconds. Check diagnostics or click Refresh.",
        );
    }

    let mut guard = data.lock().map_err(|_| "State lock failed")?;
    if let Some(pid) = tracked_pid {
        guard.pid_account_map.insert(pid, account_id.to_string());
        let _ = set_process_priority(pid, &priority);
    }

    if let Some(acc) = guard.accounts.iter_mut().find(|a| a.id == account_id) {
        acc.last_launched_at = Some(Utc::now().to_rfc3339());
        acc.launch_count += 1;
        if let Some(pid) = tracked_pid {
            acc.active_pid = Some(pid);
            acc.is_running = true;
        }
    }

    let detail = match tracked_pid {
        Some(pid) => format!("Launched @{} (PID {}).", username, pid),
        None => format!("Sent Roblox launch request for @{} (PID still initializing).", username),
    };
    if let Some(diag) = diagnostics {
        diag.log("success", "LAUNCH_COMPLETE", Some(&username), &detail);
    }
    push_activity(&mut guard, "instance", "Instance Launched", detail, "success");
    let _ = storage::save_data(&guard);
    Ok(tracked_pid)
}

#[tauri::command]
pub async fn launch_account(
    account_id: String,
    place_id: Option<String>,
    state: State<'_, AppState>,
) -> Result<Option<u32>, String> {
    let data = state.data.clone();
    let monitor = state.monitor.clone();
    let mi = state.multi_instance.clone();
    let diag = state.diagnostics.clone();
    tokio::task::spawn_blocking(move || {
        launch_account_with_place(&account_id, place_id, &data, &monitor, Some(&mi), Some(&diag))
    })
    .await
    .map_err(|e| format!("Launch task error: {}", e))?
}

#[tauri::command]
pub async fn launch_multiple_accounts(
    account_ids: Vec<String>,
    state: State<'_, AppState>,
) -> Result<Vec<String>, String> {
    let delay_ms = state
        .data
        .lock()
        .map(|d| d.settings.launch_delay_ms)
        .unwrap_or(2000);
    let mut results = Vec::new();
    for (idx, aid) in account_ids.iter().enumerate() {
        let data = state.data.clone();
        let monitor = state.monitor.clone();
        let mi = state.multi_instance.clone();
        let diag = state.diagnostics.clone();
        let aid_c = aid.clone();
        match tokio::task::spawn_blocking(move || {
            launch_account_internal(&aid_c, &data, &monitor, Some(&mi), Some(&diag))
        })
        .await
        {
            Ok(Ok(pid)) => results.push(format!("{}:ok:{:?}", aid, pid)),
            Ok(Err(e)) => results.push(format!("{}:err:{}", aid, e)),
            Err(e) => results.push(format!("{}:err:{}", aid, e)),
        }
        if idx + 1 < account_ids.len() {
            tokio::time::sleep(std::time::Duration::from_millis(delay_ms.clamp(500, 10000))).await;
        }
    }
    Ok(results)
}

#[tauri::command]
pub fn get_multi_instance_status(state: State<'_, AppState>) -> MultiInstanceStatus {
    state.multi_instance.status()
}

#[tauri::command]
pub fn set_multi_instance_enabled(
    enabled: bool,
    state: State<'_, AppState>,
) -> MultiInstanceStatus {
    let status = if enabled {
        state.multi_instance.enable()
    } else {
        state.multi_instance.disable()
    };
    state.diagnostics.log(
        if status.status == "active" { "success" } else { "info" },
        "MULTI_INSTANCE_TOGGLE",
        None,
        &status.message,
    );
    status
}

#[tauri::command]
pub fn reclaim_multi_instance_lock(state: State<'_, AppState>) -> MultiInstanceStatus {
    let status = state.multi_instance.enable();
    state.diagnostics.log(
        if status.status == "active" { "success" } else { "warning" },
        "MULTI_INSTANCE_RECLAIM",
        None,
        &status.message,
    );
    status
}

#[tauri::command]
pub fn get_diagnostic_logs(state: State<'_, AppState>) -> serde_json::Value {
    serde_json::json!({
        "logFile": DiagnosticLogger::log_file_path(),
        "entries": state.diagnostics.recent(),
    })
}

#[tauri::command]
pub fn clear_diagnostic_logs(state: State<'_, AppState>) {
    state.diagnostics.clear();
}

#[tauri::command]
pub fn focus_instance(pid: u32) -> Result<(), String> {
    focus_window_by_pid(pid)
}

#[tauri::command]
pub fn close_instance(pid: u32, state: State<'_, AppState>) -> Result<(), String> {
    let res = close_instance_gracefully(pid);
    if let Ok(mut data) = state.data.lock() {
        push_activity(
            &mut data,
            "instance",
            "Close Requested",
            format!("Sent graceful close request to PID {}.", pid),
            "info",
        );
        let _ = storage::save_data(&data);
    }
    res
}

#[tauri::command]
pub fn force_close_instance_cmd(pid: u32, state: State<'_, AppState>) -> Result<(), String> {
    let res = force_close_instance(pid);
    if let Ok(mut data) = state.data.lock() {
        data.pid_account_map.remove(&pid);
        push_activity(
            &mut data,
            "instance",
            "Instance Force Closed",
            format!("User terminated PID {}.", pid),
            "warning",
        );
        let _ = storage::save_data(&data);
    }
    res
}

#[tauri::command]
pub fn close_all_instances(state: State<'_, AppState>) -> Result<usize, String> {
    let data = state.data.lock().map_err(|_| "State lock failed")?;
    let instances = state.monitor.snapshot_roblox_instances(&data);
    let mut closed = 0;
    for inst in instances {
        if close_instance_gracefully(inst.pid).is_ok() {
            closed += 1;
        }
    }
    drop(data);

    if let Ok(mut d) = state.data.lock() {
        push_activity(
            &mut d,
            "instance",
            "Close All Requested",
            format!("Sent graceful close to {} Roblox instance(s).", closed),
            "info",
        );
        let _ = storage::save_data(&d);
    }
    Ok(closed)
}

#[tauri::command]
pub fn close_group(group_id: String, state: State<'_, AppState>) -> Result<usize, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let group = data
        .groups
        .iter()
        .find(|g| g.id == group_id)
        .ok_or_else(|| "Group not found".to_string())?
        .clone();

    let mut closed = 0;
    for (pid, aid) in &data.pid_account_map {
        if group.account_ids.contains(aid) && close_instance_gracefully(*pid).is_ok() {
            closed += 1;
        }
    }

    push_activity(
        &mut data,
        "group",
        "Group Closed",
        format!("Sent close request to {} instance(s) in '{}'.", closed, group.name),
        "info",
    );
    let _ = storage::save_data(&data);
    Ok(closed)
}

#[tauri::command]
pub fn assign_pid_to_account(
    pid: u32,
    account_id: Option<String>,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    match account_id {
        Some(aid) if !aid.is_empty() => {
            data.pid_account_map.insert(pid, aid);
        }
        _ => {
            data.pid_account_map.remove(&pid);
        }
    }
    let instances = state.monitor.snapshot_roblox_instances(&data);
    sync_running_flags(&mut data, &instances);
    storage::save_data(&data)?;
    Ok(())
}

#[tauri::command]
pub fn set_instance_priority(pid: u32, priority: String) -> Result<(), String> {
    set_process_priority(pid, &priority)
}

// =========================================================================
// Hotkeys
// =========================================================================

#[tauri::command]
pub fn save_hotkey(
    binding: HotkeyBinding,
    state: State<'_, AppState>,
) -> Result<Vec<HotkeyBinding>, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    if let Some(existing) = data.hotkeys.iter_mut().find(|h| h.id == binding.id) {
        *existing = binding;
    } else {
        let mut b = binding;
        if b.id.trim().is_empty() {
            b.id = format!("hk-{}", Uuid::new_v4());
        }
        data.hotkeys.push(b);
    }
    apply_hotkey_statuses(&mut data, &state.hotkeys);
    push_activity(
        &mut data,
        "hotkey",
        "Hotkeys Updated",
        "Reloaded global keyboard shortcuts.",
        "info",
    );
    storage::save_data(&data)?;
    Ok(data.hotkeys.clone())
}

#[tauri::command]
pub fn delete_hotkey(hotkey_id: String, state: State<'_, AppState>) -> Result<Vec<HotkeyBinding>, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    data.hotkeys.retain(|h| h.id != hotkey_id);
    apply_hotkey_statuses(&mut data, &state.hotkeys);
    storage::save_data(&data)?;
    Ok(data.hotkeys.clone())
}

#[tauri::command]
pub fn reload_hotkeys(state: State<'_, AppState>) -> Result<Vec<HotkeyBinding>, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    apply_hotkey_statuses(&mut data, &state.hotkeys);
    storage::save_data(&data)?;
    Ok(data.hotkeys.clone())
}

// =========================================================================
// Input Control
// =========================================================================

#[tauri::command]
pub fn execute_input_sequence(
    target_pids: Vec<u32>,
    steps: Vec<InputStep>,
    repetitions: usize,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    let instances = state.monitor.snapshot_roblox_instances(&data);

    let targets: Vec<(u32, String)> = target_pids
        .into_iter()
        .filter_map(|pid| {
            instances.iter().find(|i| i.pid == pid).map(|i| {
                let label = i
                    .account_username
                    .clone()
                    .unwrap_or_else(|| format!("Roblox (PID {})", pid));
                (pid, label)
            })
        })
        .collect();

    if targets.is_empty() {
        return Err("None of the selected Roblox instances are currently running.".to_string());
    }

    state.input_ctrl.execute(targets.clone(), steps, repetitions)?;
    push_activity(
        &mut data,
        "input",
        "Input Control Executed",
        format!(
            "User-initiated input sequence started across {} instance(s) ({} rep(s)).",
            targets.len(),
            repetitions
        ),
        "info",
    );
    let _ = storage::save_data(&data);
    Ok(())
}

#[tauri::command]
pub fn stop_input_sequence(state: State<'_, AppState>) {
    state.input_ctrl.stop();
}

#[tauri::command]
pub fn get_input_status(state: State<'_, AppState>) -> InputExecutionStatus {
    state.input_ctrl.get_status()
}

#[tauri::command]
pub fn save_input_preset(
    preset: InputPreset,
    state: State<'_, AppState>,
) -> Result<Vec<InputPreset>, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    if let Some(existing) = data.presets.iter_mut().find(|p| p.id == preset.id) {
        *existing = preset;
    } else {
        let mut p = preset;
        if p.id.trim().is_empty() {
            p.id = format!("preset-{}", Uuid::new_v4());
        }
        p.is_builtin = false;
        data.presets.push(p);
    }
    storage::save_data(&data)?;
    Ok(data.presets.clone())
}

#[tauri::command]
pub fn delete_input_preset(
    preset_id: String,
    state: State<'_, AppState>,
) -> Result<Vec<InputPreset>, String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    data.presets.retain(|p| p.id != preset_id || p.is_builtin);
    storage::save_data(&data)?;
    Ok(data.presets.clone())
}

// =========================================================================
// Activity, Settings & Storage
// =========================================================================

#[tauri::command]
pub fn clear_activity(state: State<'_, AppState>) -> Result<(), String> {
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    data.activity.clear();
    storage::save_data(&data)?;
    Ok(())
}

#[tauri::command]
pub fn update_settings(
    settings: AppSettings,
    state: State<'_, AppState>,
) -> Result<AppSettings, String> {
    let _ = startup::set_start_with_windows(settings.start_with_windows);
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    data.settings = settings;
    data.settings.start_with_windows = startup::is_start_with_windows_enabled();
    storage::save_data(&data)?;
    Ok(data.settings.clone())
}

#[tauri::command]
pub fn export_metadata_json(state: State<'_, AppState>) -> Result<String, String> {
    let data = state.data.lock().map_err(|_| "State lock failed")?;
    let bundle = ExportBundle {
        app: "SYNC".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        exported_at: Utc::now().to_rfc3339(),
        accounts: data.accounts.clone(),
        tags: data.tags.clone(),
        groups: data.groups.clone(),
    };
    serde_json::to_string_pretty(&bundle).map_err(|e| format!("Export failed: {}", e))
}

#[tauri::command]
pub fn import_metadata_json(
    json: String,
    state: State<'_, AppState>,
) -> Result<PersistedData, String> {
    let bundle: ExportBundle = serde_json::from_str(&json)
        .map_err(|e| format!("Invalid SYNC metadata JSON: {}", e))?;
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;

    let mut added = 0usize;
    for tag in bundle.tags {
        if !data.tags.iter().any(|t| t.id == tag.id || t.name.eq_ignore_ascii_case(&tag.name)) {
            data.tags.push(tag);
        }
    }
    for mut acc in bundle.accounts {
        if !data
            .accounts
            .iter()
            .any(|a| a.username.eq_ignore_ascii_case(&acc.username))
        {
            acc.is_running = false;
            acc.active_pid = None;
            acc.has_secure_note = false;
            data.accounts.push(acc);
            added += 1;
        }
    }
    for grp in bundle.groups {
        if !data.groups.iter().any(|g| g.id == grp.id) {
            data.groups.push(grp);
        }
    }

    push_activity(
        &mut data,
        "system",
        "Metadata Imported",
        format!("Imported {} new account(s) from backup JSON.", added),
        "success",
    );
    storage::save_data(&data)?;
    Ok(data.clone())
}

#[tauri::command]
pub fn reset_all_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    let _ = startup::set_start_with_windows(false);
    let mut data = state.data.lock().map_err(|_| "State lock failed")?;
    data.settings = AppSettings::default();
    data.hotkeys = default_hotkeys();
    apply_hotkey_statuses(&mut data, &state.hotkeys);
    push_activity(
        &mut data,
        "system",
        "Settings Reset",
        "Restored default SYNC settings and hotkey configuration.",
        "warning",
    );
    storage::save_data(&data)?;
    Ok(data.settings.clone())
}

#[tauri::command]
pub fn get_storage_info() -> serde_json::Value {
    serde_json::json!({
        "dataDir": storage::get_app_data_dir().to_string_lossy().to_string(),
        "dataFile": storage::get_data_file_path().to_string_lossy().to_string(),
        "vaultFile": storage::get_vault_file_path().to_string_lossy().to_string(),
        "vaultEntries": storage::get_vault_count(),
        "dpapiEnabled": storage::dpapi_available(),
    })
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

#[tauri::command]
pub fn get_windows_username() -> String {
    std::env::var("USERNAME")
        .or_else(|_| std::env::var("USER"))
        .unwrap_or_else(|_| "User".to_string())
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Only HTTPS URLs are permitted.".to_string());
    }
    roblox::open_uri_shell(&url)
}
