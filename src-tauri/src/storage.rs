use crate::models::{ActivityEntry, PersistedData};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use chrono::Utc;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use uuid::Uuid;

pub fn get_app_data_dir() -> PathBuf {
    let base = dirs::data_dir().unwrap_or_else(|| PathBuf::from("."));
    let dir = base.join("SYNC");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn get_data_file_path() -> PathBuf {
    get_app_data_dir().join("data.json")
}

pub fn get_vault_file_path() -> PathBuf {
    get_app_data_dir().join("vault.dat")
}

pub fn load_data() -> PersistedData {
    let path = get_data_file_path();
    if !path.exists() {
        let mut data = PersistedData::default();
        data.activity.push(ActivityEntry {
            id: Uuid::new_v4().to_string(),
            timestamp: Utc::now().to_rfc3339(),
            category: "system".to_string(),
            title: "SYNC Initialized".to_string(),
            details: "Local metadata store and DPAPI credential vault ready.".to_string(),
            level: "info".to_string(),
        });
        let _ = save_data(&data);
        return data;
    }

    match fs::read_to_string(&path) {
        Ok(contents) => serde_json::from_str::<PersistedData>(&contents).unwrap_or_default(),
        Err(_) => PersistedData::default(),
    }
}

pub fn save_data(data: &PersistedData) -> Result<(), String> {
    let path = get_data_file_path();
    let json = serde_json::to_string_pretty(data)
        .map_err(|e| format!("Failed to serialize app data: {}", e))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|e| format!("Failed to write app data: {}", e))?;
    fs::rename(&tmp_path, &path).map_err(|e| format!("Failed to commit app data: {}", e))?;
    Ok(())
}

// =========================================================================
// Windows DPAPI Protected Local Credential Vault
// =========================================================================

#[cfg(target_os = "windows")]
mod dpapi {
    use windows_sys::Win32::Foundation::LocalFree;
    use windows_sys::Win32::Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };

    pub fn protect(data: &[u8]) -> Result<Vec<u8>, String> {
        let mut in_blob = CRYPT_INTEGER_BLOB {
            cbData: data.len() as u32,
            pbData: data.as_ptr() as *mut u8,
        };
        let mut out_blob = CRYPT_INTEGER_BLOB {
            cbData: 0,
            pbData: std::ptr::null_mut(),
        };

        let ok = unsafe {
            CryptProtectData(
                &mut in_blob,
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null_mut(),
                std::ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };

        if ok == 0 {
            return Err("Windows DPAPI CryptProtectData failed".to_string());
        }

        let protected = unsafe {
            let slice = std::slice::from_raw_parts(out_blob.pbData, out_blob.cbData as usize);
            let vec = slice.to_vec();
            LocalFree(out_blob.pbData as _);
            vec
        };

        Ok(protected)
    }

    pub fn unprotect(encrypted: &[u8]) -> Result<Vec<u8>, String> {
        let mut in_blob = CRYPT_INTEGER_BLOB {
            cbData: encrypted.len() as u32,
            pbData: encrypted.as_ptr() as *mut u8,
        };
        let mut out_blob = CRYPT_INTEGER_BLOB {
            cbData: 0,
            pbData: std::ptr::null_mut(),
        };

        let ok = unsafe {
            CryptUnprotectData(
                &mut in_blob,
                std::ptr::null_mut(),
                std::ptr::null(),
                std::ptr::null_mut(),
                std::ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };

        if ok == 0 {
            return Err("Windows DPAPI CryptUnprotectData failed".to_string());
        }

        let plain = unsafe {
            let slice = std::slice::from_raw_parts(out_blob.pbData, out_blob.cbData as usize);
            let vec = slice.to_vec();
            LocalFree(out_blob.pbData as _);
            vec
        };

        Ok(plain)
    }
}

pub fn dpapi_available() -> bool {
    cfg!(target_os = "windows")
}

fn load_vault_map() -> HashMap<String, String> {
    let path = get_vault_file_path();
    if !path.exists() {
        return HashMap::new();
    }
    match fs::read_to_string(&path) {
        Ok(contents) => serde_json::from_str::<HashMap<String, String>>(&contents).unwrap_or_default(),
        Err(_) => HashMap::new(),
    }
}

fn save_vault_map(map: &HashMap<String, String>) -> Result<(), String> {
    let path = get_vault_file_path();
    let json = serde_json::to_string_pretty(map)
        .map_err(|e| format!("Failed to serialize vault: {}", e))?;
    fs::write(&path, json).map_err(|e| format!("Failed to save vault: {}", e))?;
    Ok(())
}

/// Store a protected note or authentication reference for an account using Windows DPAPI.
/// Plaintext is never written to disk.
pub fn store_secret(account_id: &str, secret_value: &str) -> Result<(), String> {
    let mut map = load_vault_map();
    if secret_value.trim().is_empty() {
        map.remove(account_id);
        return save_vault_map(&map);
    }

    #[cfg(target_os = "windows")]
    {
        let encrypted = dpapi::protect(secret_value.as_bytes())?;
        map.insert(account_id.to_string(), BASE64.encode(encrypted));
        save_vault_map(&map)
    }
    #[cfg(not(target_os = "windows"))]
    {
        Err("Windows DPAPI is only available on Windows".to_string())
    }
}

pub fn delete_secret(account_id: &str) -> Result<(), String> {
    let mut map = load_vault_map();
    map.remove(account_id);
    save_vault_map(&map)
}

pub fn has_secret(account_id: &str) -> bool {
    let map = load_vault_map();
    map.contains_key(account_id)
}

pub fn get_vault_count() -> usize {
    load_vault_map().len()
}

/// Retrieves a secret strictly when explicitly requested by the user inside the app.
pub fn reveal_secret(account_id: &str) -> Result<Option<String>, String> {
    let map = load_vault_map();
    let Some(b64) = map.get(account_id) else {
        return Ok(None);
    };

    #[cfg(target_os = "windows")]
    {
        let bytes = BASE64
            .decode(b64)
            .map_err(|e| format!("Vault data corrupted: {}", e))?;
        let plain = dpapi::unprotect(&bytes)?;
        let text = String::from_utf8(plain)
            .map_err(|e| format!("Vault UTF-8 error: {}", e))?;
        Ok(Some(text))
    }
    #[cfg(not(target_os = "windows"))]
    {
        Err("Windows DPAPI is only available on Windows".to_string())
    }
}

fn cookie_key(account_id: &str) -> String {
    format!("cookie:{}", account_id)
}

/// Stores a Roblox authentication cookie encrypted via Windows DPAPI.
/// Plaintext is never written to disk, logs, or returned to the UI after saving.
pub fn store_auth_cookie(account_id: &str, cookie: &str) -> Result<(), String> {
    store_secret(&cookie_key(account_id), cookie)
}

pub fn has_auth_cookie(account_id: &str) -> bool {
    has_secret(&cookie_key(account_id))
}

pub fn delete_auth_cookie(account_id: &str) -> Result<(), String> {
    delete_secret(&cookie_key(account_id))
}

/// Decrypts the auth cookie strictly in-memory for backend Roblox ticket exchange.
/// Never expose the return value to IPC responses or logs.
pub fn get_auth_cookie_internal(account_id: &str) -> Result<Option<String>, String> {
    reveal_secret(&cookie_key(account_id))
}
