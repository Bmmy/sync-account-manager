use winreg::enums::*;
use winreg::RegKey;

const RUN_KEY_PATH: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const APP_VALUE_NAME: &str = "SYNC";

pub fn is_start_with_windows_enabled() -> bool {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    match hkcu.open_subkey_with_flags(RUN_KEY_PATH, KEY_READ) {
        Ok(key) => key.get_value::<String, _>(APP_VALUE_NAME).is_ok(),
        Err(_) => false,
    }
}

pub fn set_start_with_windows(enabled: bool) -> Result<(), String> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu
        .create_subkey(RUN_KEY_PATH)
        .map_err(|e| format!("Failed to open startup registry key: {}", e))?;

    if enabled {
        let exe = std::env::current_exe()
            .map_err(|e| format!("Failed to resolve executable path: {}", e))?;
        let val = format!("\"{}\"", exe.to_string_lossy());
        key.set_value(APP_VALUE_NAME, &val)
            .map_err(|e| format!("Failed to write startup registry value: {}", e))?;
    } else {
        let _ = key.delete_value(APP_VALUE_NAME);
    }

    Ok(())
}
