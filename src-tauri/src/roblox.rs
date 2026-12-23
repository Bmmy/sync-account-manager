use crate::models::RobloxPublicProfile;
use serde::Deserialize;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use winreg::enums::*;
use winreg::RegKey;

#[derive(Debug, Deserialize)]
struct UsernameLookupResponse {
    data: Vec<UsernameLookupItem>,
}

#[derive(Debug, Deserialize)]
struct UsernameLookupItem {
    id: u64,
    name: String,
    #[serde(rename = "displayName")]
    display_name: String,
}

#[derive(Debug, Deserialize)]
struct UserByIdResponse {
    id: u64,
    name: String,
    #[serde(rename = "displayName")]
    display_name: String,
    description: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AvatarThumbnailResponse {
    data: Vec<AvatarThumbnailItem>,
}

#[derive(Debug, Deserialize)]
struct AvatarThumbnailItem {
    #[serde(rename = "targetId")]
    _target_id: u64,
    state: String,
    #[serde(rename = "imageUrl")]
    image_url: Option<String>,
}

fn build_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .user_agent("SYNC-Desktop/1.0")
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))
}

pub async fn fetch_profile_by_username(username: &str) -> Result<RobloxPublicProfile, String> {
    let clean = username.trim().trim_start_matches('@');
    if clean.is_empty() {
        return Err("Username cannot be empty".to_string());
    }

    let client = build_client()?;
    let body = serde_json::json!({
        "usernames": [clean],
        "excludeBannedUsers": false
    });

    let resp = client
        .post("https://users.roblox.com/v1/usernames/users")
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Network error reaching Roblox API: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Roblox API returned status {}", resp.status()));
    }

    let parsed: UsernameLookupResponse = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Roblox response: {}", e))?;

    let item = parsed
        .data
        .into_iter()
        .next()
        .ok_or_else(|| format!("Roblox user '{}' not found", clean))?;

    let avatar_url = fetch_avatar_headshot(item.id).await.ok().flatten();
    let description = fetch_user_description(item.id).await.ok().flatten();

    Ok(RobloxPublicProfile {
        user_id: item.id,
        username: item.name,
        display_name: item.display_name,
        description,
        avatar_url,
    })
}

pub async fn fetch_profile_by_id(user_id: u64) -> Result<RobloxPublicProfile, String> {
    let client = build_client()?;
    let url = format!("https://users.roblox.com/v1/users/{}", user_id);
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Network error reaching Roblox API: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Roblox user ID {} not found (HTTP {})", user_id, resp.status()));
    }

    let parsed: UserByIdResponse = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Roblox user response: {}", e))?;

    let avatar_url = fetch_avatar_headshot(parsed.id).await.ok().flatten();

    Ok(RobloxPublicProfile {
        user_id: parsed.id,
        username: parsed.name,
        display_name: parsed.display_name,
        description: parsed.description,
        avatar_url,
    })
}

async fn fetch_user_description(user_id: u64) -> Result<Option<String>, String> {
    let client = build_client()?;
    let url = format!("https://users.roblox.com/v1/users/{}", user_id);
    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Ok(None);
    }
    let parsed: UserByIdResponse = resp.json().await.map_err(|e| e.to_string())?;
    Ok(parsed.description)
}

pub async fn fetch_avatar_headshot(user_id: u64) -> Result<Option<String>, String> {
    let client = build_client()?;
    let url = format!(
        "https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds={}&size=150x150&format=Png&isCircular=false",
        user_id
    );
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Failed to fetch avatar: {}", e))?;

    if !resp.status().is_success() {
        return Ok(None);
    }

    let parsed: AvatarThumbnailResponse = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse avatar response: {}", e))?;

    Ok(parsed
        .data
        .into_iter()
        .next()
        .filter(|i| i.state == "Completed")
        .and_then(|i| i.image_url))
}

/// Detects the installed RobloxPlayerBeta.exe path on Windows.
pub fn find_roblox_executable() -> Option<PathBuf> {
    // 1. Check %LOCALAPPDATA%\Roblox\Versions\version-*\RobloxPlayerBeta.exe
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let versions_dir = PathBuf::from(&local_app_data).join("Roblox").join("Versions");
        if versions_dir.exists() {
            if let Ok(entries) = fs::read_dir(&versions_dir) {
                let mut candidates: Vec<(std::time::SystemTime, PathBuf)> = Vec::new();
                for entry in entries.flatten() {
                    let exe = entry.path().join("RobloxPlayerBeta.exe");
                    if exe.exists() {
                        let mtime = entry
                            .metadata()
                            .and_then(|m| m.modified())
                            .unwrap_or(std::time::UNIX_EPOCH);
                        candidates.push((mtime, exe));
                    }
                }
                candidates.sort_by(|a, b| b.0.cmp(&a.0));
                if let Some((_, best)) = candidates.into_iter().next() {
                    return Some(best);
                }
            }
        }
    }

    // 2. Check HKCU\Software\Classes\roblox-player\shell\open\command
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if let Ok(key) = hkcu.open_subkey(r"Software\Classes\roblox-player\shell\open\command") {
        if let Ok(cmd) = key.get_value::<String, _>("") {
            if let Some(start) = cmd.find('"') {
                if let Some(end) = cmd[start + 1..].find('"') {
                    let path = PathBuf::from(&cmd[start + 1..start + 1 + end]);
                    if path.exists() {
                        return Some(path);
                    }
                }
            }
        }
    }

    // 3. Check Program Files (x86)\Roblox\Versions
    if let Ok(pf86) = std::env::var("ProgramFiles(x86)") {
        let versions_dir = PathBuf::from(&pf86).join("Roblox").join("Versions");
        if versions_dir.exists() {
            if let Ok(entries) = fs::read_dir(&versions_dir) {
                for entry in entries.flatten() {
                    let exe = entry.path().join("RobloxPlayerBeta.exe");
                    if exe.exists() {
                        return Some(exe);
                    }
                }
            }
        }
    }

    None
}

pub fn is_roblox_protocol_registered() -> bool {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if hkcu.open_subkey(r"Software\Classes\roblox-player").is_ok() {
        return true;
    }
    let hkcr = RegKey::predef(HKEY_CLASSES_ROOT);
    hkcr.open_subkey("roblox-player").is_ok()
}

/// Launches Roblox using supported Windows methods:
/// - If a Place ID is provided, opens the official `roblox://placeId={id}` URI.
/// - Otherwise launches the detected `RobloxPlayerBeta.exe` directly (returning its PID)
///   or falls back to opening `roblox-player:` / Roblox web login.
pub fn launch_roblox(place_id: Option<&str>) -> Result<Option<u32>, String> {
    if let Some(pid_str) = place_id.map(str::trim).filter(|s| !s.is_empty()) {
        if !pid_str.chars().all(|c| c.is_ascii_digit()) {
            return Err("Place ID must contain only digits".to_string());
        }
        let uri = format!("roblox://placeId={}", pid_str);
        Command::new("cmd")
            .args(["/C", "start", "", &uri])
            .spawn()
            .map_err(|e| format!("Failed to launch Roblox URI: {}", e))?;
        return Ok(None);
    }

    if let Some(exe) = find_roblox_executable() {
        let child = Command::new(&exe)
            .spawn()
            .map_err(|e| format!("Failed to start RobloxPlayerBeta.exe: {}", e))?;
        return Ok(Some(child.id()));
    }

    if is_roblox_protocol_registered() {
        Command::new("cmd")
            .args(["/C", "start", "", "roblox-player:"])
            .spawn()
            .map_err(|e| format!("Failed to open roblox-player protocol: {}", e))?;
        return Ok(None);
    }

    Err("Roblox Player was not found on this PC. Install Roblox from roblox.com to launch instances directly.".to_string())
}

/// Opens the official Roblox login page in the user's default browser.
pub fn open_roblox_login() -> Result<(), String> {
    Command::new("cmd")
        .args(["/C", "start", "", "https://www.roblox.com/login"])
        .spawn()
        .map_err(|e| format!("Failed to open browser: {}", e))?;
    Ok(())
}

fn sanitize_cookie(raw: &str) -> String {
    let trimmed = raw.trim().trim_matches('"').trim_matches('\'');
    trimmed
        .strip_prefix(".ROBLOSECURITY=")
        .unwrap_or(trimmed)
        .trim()
        .to_string()
}

/// Validates a Roblox .ROBLOSECURITY session cookie against Roblox's official
/// authenticated user endpoint and returns the account's profile + avatar.
/// Never logs the cookie.
pub async fn validate_cookie(raw_cookie: &str) -> Result<RobloxPublicProfile, String> {
    let cookie = sanitize_cookie(raw_cookie);
    if cookie.len() < 20 {
        return Err("Invalid cookie format. Paste the full .ROBLOSECURITY value.".to_string());
    }

    let client = build_client()?;
    let resp = client
        .get("https://users.roblox.com/v1/users/authenticated")
        .header("Cookie", format!(".ROBLOSECURITY={}", cookie))
        .send()
        .await
        .map_err(|e| format!("Network error reaching Roblox auth endpoint: {}", e))?;

    if resp.status().as_u16() == 401 {
        return Err("Authentication failed: cookie is invalid or expired.".to_string());
    }
    if !resp.status().is_success() {
        return Err(format!("Roblox returned HTTP {} while validating cookie.", resp.status()));
    }

    let parsed: UserByIdResponse = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse authenticated profile: {}", e))?;

    let avatar_url = fetch_avatar_headshot(parsed.id).await.ok().flatten();
    let description = fetch_user_description(parsed.id).await.ok().flatten();

    Ok(RobloxPublicProfile {
        user_id: parsed.id,
        username: parsed.name,
        display_name: parsed.display_name,
        description,
        avatar_url,
    })
}

/// Exchanges a DPAPI-protected cookie for a single-use Roblox launch authentication ticket.
/// Never logs the cookie or ticket.
pub fn fetch_auth_ticket_blocking(raw_cookie: &str) -> Result<String, String> {
    let cookie = sanitize_cookie(raw_cookie);
    if cookie.is_empty() {
        return Err("Empty stored credential".to_string());
    }

    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| format!("Runtime init failed: {}", e))?;

    rt.block_on(async move {
        let client = build_client()?;
        let cookie_header = format!(".ROBLOSECURITY={}", cookie);

        // Step 1: Obtain x-csrf-token
        let first = client
            .post("https://auth.roblox.com/v1/authentication-ticket/")
            .header("Cookie", &cookie_header)
            .header("Referer", "https://www.roblox.com/")
            .header("Content-Type", "application/json")
            .body("{}")
            .send()
            .await
            .map_err(|e| format!("Network error requesting auth ticket: {}", e))?;

        let csrf = first
            .headers()
            .get("x-csrf-token")
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());

        let Some(csrf_token) = csrf else {
            if first.status().as_u16() == 401 {
                return Err("Stored session expired — please re-authenticate this account.".to_string());
            }
            return Err("Could not obtain Roblox CSRF token for launch ticket.".to_string());
        };

        // Step 2: Request authentication ticket with CSRF token
        let second = client
            .post("https://auth.roblox.com/v1/authentication-ticket/")
            .header("Cookie", &cookie_header)
            .header("X-CSRF-TOKEN", csrf_token)
            .header("Referer", "https://www.roblox.com/")
            .header("Content-Type", "application/json")
            .body("{}")
            .send()
            .await
            .map_err(|e| format!("Network error exchanging auth ticket: {}", e))?;

        if let Some(ticket) = second
            .headers()
            .get("rbx-authentication-ticket")
            .and_then(|v| v.to_str().ok())
        {
            return Ok(ticket.to_string());
        }

        if second.status().as_u16() == 401 {
            return Err("Stored session expired — please re-authenticate this account.".to_string());
        }
        Err(format!("Failed to retrieve auth ticket (HTTP {}).", second.status()))
    })
}

/// Opens a URI cleanly using Win32 ShellExecuteW (avoids cmd.exe truncation/escaping bugs).
#[cfg(target_os = "windows")]
pub fn open_uri_shell(uri: &str) -> Result<(), String> {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let op: Vec<u16> = "open\0".encode_utf16().collect();
    let target: Vec<u16> = format!("{}\0", uri).encode_utf16().collect();

    let res = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            op.as_ptr(),
            target.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };

    if (res as isize) <= 32 {
        return Err(format!("ShellExecuteW failed with code {}", res as isize));
    }
    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn open_uri_shell(_uri: &str) -> Result<(), String> {
    Err("Only supported on Windows".to_string())
}

/// Verifies that a DPAPI-stored cookie actually authenticates as the expected Roblox account.
/// Aborts immediately on identity mismatch to prevent wrong-account launches or mislabeling.
/// Never logs the cookie.
pub fn verify_cookie_identity_blocking(
    raw_cookie: &str,
    expected_user_id: Option<u64>,
    expected_username: &str,
) -> Result<RobloxPublicProfile, String> {
    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| format!("Runtime init failed: {}", e))?;

    let profile = rt.block_on(validate_cookie(raw_cookie))?;

    if let Some(exp_id) = expected_user_id {
        if profile.user_id != exp_id {
            return Err(format!(
                "Authentication session mismatch: selected @{} (ID {}) but stored credential belongs to @{} (ID {}). Launch aborted.",
                expected_username, exp_id, profile.username, profile.user_id
            ));
        }
    } else if !profile.username.eq_ignore_ascii_case(expected_username) {
        return Err(format!(
            "Authentication session mismatch: selected @{} but stored credential belongs to @{} (ID {}). Launch aborted.",
            expected_username, profile.username, profile.user_id
        ));
    }

    Ok(profile)
}

/// Launches Roblox using the official `roblox-player:` URI with a single-use authentication ticket.
/// Spawns `RobloxPlayerBeta.exe` directly so Windows returns the exact child PID.
/// Never logs the ticket.
pub fn launch_roblox_with_ticket(ticket: &str, place_id: Option<&str>) -> Result<Option<u32>, String> {
    let now_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);

    let browser_tracker_id: u64 = (now_ms as u64)
        .wrapping_mul(6364136223846793005)
        .wrapping_add(1);

    let clean_place = place_id
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit()));

    let uri = if let Some(pid) = clean_place {
        format!(
            "roblox-player:1+launchmode:play+gameinfo:{}+launchtime:{}+placelauncherurl:https%3A%2F%2Fassetgame.roblox.com%2Fgame%2FPlaceLauncher.ashx%3Frequest%3DRequestGame%26browserTrackerId%3D{}%26placeId%3D{}%26isPlayTogetherGame%3Dfalse+browsertrackerid:{}+robloxLocale:en_us+gameLocale:en_us",
            ticket, now_ms, browser_tracker_id, pid, browser_tracker_id
        )
    } else {
        format!(
            "roblox-player:1+launchmode:app+gameinfo:{}+launchtime:{}+browsertrackerid:{}+robloxLocale:en_us+gameLocale:en_us",
            ticket, now_ms, browser_tracker_id
        )
    };

    if let Some(exe) = find_roblox_executable() {
        let child = Command::new(&exe)
            .arg(&uri)
            .spawn()
            .map_err(|e| format!("Failed to spawn RobloxPlayerBeta.exe directly: {}", e))?;
        return Ok(Some(child.id()));
    }

    open_uri_shell(&uri)?;
    Ok(None)
}
