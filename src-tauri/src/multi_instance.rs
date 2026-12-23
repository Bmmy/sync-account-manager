use serde::{Deserialize, Serialize};
use std::sync::Mutex;

#[cfg(target_os = "windows")]
use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS, HANDLE};
#[cfg(target_os = "windows")]
use windows_sys::Win32::System::Threading::{CreateEventW, CreateMutexW};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MultiInstanceStatus {
    pub enabled: bool,
    pub owns_mutex: bool,
    pub owns_event: bool,
    pub status: String, // "active" | "blocked" | "disabled"
    pub message: String,
}

struct LockHandles {
    enabled: bool,
    mutex_handle: isize,
    event_handle: isize,
    owns_mutex: bool,
    owns_event: bool,
}

impl LockHandles {
    fn empty() -> Self {
        Self {
            enabled: false,
            mutex_handle: 0,
            event_handle: 0,
            owns_mutex: false,
            owns_event: false,
        }
    }

    fn release(&mut self) {
        #[cfg(target_os = "windows")]
        unsafe {
            if self.mutex_handle != 0 {
                CloseHandle(self.mutex_handle as HANDLE);
                self.mutex_handle = 0;
            }
            if self.event_handle != 0 {
                CloseHandle(self.event_handle as HANDLE);
                self.event_handle = 0;
            }
        }
        self.owns_mutex = false;
        self.owns_event = false;
    }
}

impl Drop for LockHandles {
    fn drop(&mut self) {
        self.release();
    }
}

/// Manages Windows named singleton objects (`ROBLOX_singletonMutex` / `ROBLOX_singletonEvent`)
/// strictly within SYNC's own process. Never modifies Roblox binaries, memory, or external handles.
pub struct MultiInstanceGuard {
    inner: Mutex<LockHandles>,
}

impl MultiInstanceGuard {
    pub fn new() -> Self {
        Self {
            inner: Mutex::new(LockHandles::empty()),
        }
    }

    #[cfg(target_os = "windows")]
    fn acquire_locked(h: &mut LockHandles) {
        h.release();
        h.enabled = true;

        unsafe {
            let mutex_name: Vec<u16> = "ROBLOX_singletonMutex\0".encode_utf16().collect();
            let event_name: Vec<u16> = "ROBLOX_singletonEvent\0".encode_utf16().collect();

            let m = CreateMutexW(std::ptr::null(), 1, mutex_name.as_ptr());
            let m_err = GetLastError();
            if !m.is_null() {
                h.mutex_handle = m as isize;
                h.owns_mutex = m_err != ERROR_ALREADY_EXISTS;
            }

            let e = CreateEventW(std::ptr::null(), 1, 0, event_name.as_ptr());
            let e_err = GetLastError();
            if !e.is_null() {
                h.event_handle = e as isize;
                h.owns_event = e_err != ERROR_ALREADY_EXISTS;
            }
        }
    }

    pub fn enable(&self) -> MultiInstanceStatus {
        let Ok(mut h) = self.inner.lock() else {
            return MultiInstanceStatus {
                enabled: false,
                owns_mutex: false,
                owns_event: false,
                status: "disabled".to_string(),
                message: "Internal lock error.".to_string(),
            };
        };

        #[cfg(target_os = "windows")]
        Self::acquire_locked(&mut h);

        Self::format_status(&h)
    }

    pub fn disable(&self) -> MultiInstanceStatus {
        let Ok(mut h) = self.inner.lock() else {
            return MultiInstanceStatus {
                enabled: false,
                owns_mutex: false,
                owns_event: false,
                status: "disabled".to_string(),
                message: "Internal lock error.".to_string(),
            };
        };
        h.release();
        h.enabled = false;
        Self::format_status(&h)
    }

    pub fn status(&self) -> MultiInstanceStatus {
        let Ok(h) = self.inner.lock() else {
            return MultiInstanceStatus {
                enabled: false,
                owns_mutex: false,
                owns_event: false,
                status: "disabled".to_string(),
                message: "Unavailable.".to_string(),
            };
        };
        Self::format_status(&h)
    }

    fn format_status(h: &LockHandles) -> MultiInstanceStatus {
        if !h.enabled {
            return MultiInstanceStatus {
                enabled: false,
                owns_mutex: false,
                owns_event: false,
                status: "disabled".to_string(),
                message: "Multi-instance mode is disabled.".to_string(),
            };
        }

        if h.owns_mutex && h.owns_event {
            MultiInstanceStatus {
                enabled: true,
                owns_mutex: true,
                owns_event: true,
                status: "active".to_string(),
                message: "SYNC owns ROBLOX_singletonMutex & ROBLOX_singletonEvent — multiple clients can launch independently.".to_string(),
            }
        } else {
            let mut already = Vec::new();
            if !h.owns_mutex {
                already.push("ROBLOX_singletonMutex");
            }
            if !h.owns_event {
                already.push("ROBLOX_singletonEvent");
            }
            MultiInstanceStatus {
                enabled: true,
                owns_mutex: h.owns_mutex,
                owns_event: h.owns_event,
                status: "blocked".to_string(),
                message: format!(
                    "{} already held by an existing process (likely Roblox opened before SYNC). Close existing Roblox clients and click Reclaim Lock.",
                    already.join(" & ")
                ),
            }
        }
    }
}
