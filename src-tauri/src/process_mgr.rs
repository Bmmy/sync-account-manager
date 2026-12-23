use crate::models::{PersistedData, RobloxInstanceInfo};
use std::collections::HashMap;
use std::sync::Mutex;
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};

#[cfg(target_os = "windows")]
use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM};
#[cfg(target_os = "windows")]
use windows_sys::Win32::System::Threading::{
    AttachThreadInput, GetCurrentThreadId, OpenProcess, SetPriorityClass, TerminateProcess,
    ABOVE_NORMAL_PRIORITY_CLASS, BELOW_NORMAL_PRIORITY_CLASS, HIGH_PRIORITY_CLASS,
    NORMAL_PRIORITY_CLASS, PROCESS_SET_INFORMATION, PROCESS_TERMINATE,
};
#[cfg(target_os = "windows")]
use windows_sys::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetForegroundWindow, GetWindowTextLengthW, GetWindowTextW,
    GetWindowThreadProcessId, IsIconic, IsWindowVisible, PostMessageW, SetForegroundWindow,
    ShowWindow, SW_RESTORE, WM_CLOSE,
};

pub struct WindowSnapshot {
    pub hwnd: isize,
    pub title: String,
    pub minimized: bool,
    pub focused: bool,
}

pub struct ProcessMonitor {
    system: Mutex<System>,
    cpu_count: f32,
}

impl ProcessMonitor {
    pub fn new() -> Self {
        let mut system = System::new();
        system.refresh_memory();
        system.refresh_cpu_all();
        let cpu_count = system.cpus().len().max(1) as f32;
        Self {
            system: Mutex::new(system),
            cpu_count,
        }
    }

    pub fn get_system_memory(&self) -> (f64, f64) {
        if let Ok(mut sys) = self.system.lock() {
            sys.refresh_memory();
            let total_mb = sys.total_memory() as f64 / (1024.0 * 1024.0);
            let used_mb = sys.used_memory() as f64 / (1024.0 * 1024.0);
            (total_mb, used_mb)
        } else {
            (0.0, 0.0)
        }
    }

    pub fn snapshot_roblox_instances(&self, data: &PersistedData) -> Vec<RobloxInstanceInfo> {
        let windows = enumerate_process_windows();
        let mut results = Vec::new();

        let Ok(mut sys) = self.system.lock() else {
            return results;
        };

        sys.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing().with_cpu().with_memory(),
        );

        let now_secs = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);

        for (pid, proc_info) in sys.processes() {
            let name = proc_info.name().to_string_lossy().to_string();
            let lower = name.to_lowercase();
            if lower != "robloxplayerbeta.exe" && lower != "robloxplayer.exe" {
                continue;
            }

            let pid_u32 = pid.as_u32();
            let cpu_percent = (proc_info.cpu_usage() / self.cpu_count).clamp(0.0, 100.0);
            let memory_mb = proc_info.memory() as f64 / (1024.0 * 1024.0);
            let start_time = proc_info.start_time();
            let uptime_seconds = now_secs.saturating_sub(start_time);

            let win = windows.get(&pid_u32);
            let (has_window, window_title, window_status, hwnd) = match win {
                Some(w) => {
                    let ws = if w.focused {
                        "Focused"
                    } else if w.minimized {
                        "Minimized"
                    } else {
                        "Visible"
                    };
                    (
                        true,
                        w.title.clone(),
                        ws.to_string(),
                        Some(format!("0x{:08X}", w.hwnd)),
                    )
                }
                None => (false, "Initializing...".to_string(), "Loading".to_string(), None),
            };

            let launch_time = chrono::DateTime::<chrono::Utc>::from_timestamp(start_time as i64, 0)
                .map(|dt| dt.to_rfc3339());

            let account_id = data.pid_account_map.get(&pid_u32).cloned();
            let account = account_id
                .as_ref()
                .and_then(|aid| data.accounts.iter().find(|a| &a.id == aid));

            let mut warning_message = None;
            let mut priority = "normal".to_string();
            let mut status = if has_window { "Running" } else { "Starting" }.to_string();

            if let Some(acc) = account {
                priority = acc.resource_prefs.priority.clone();
                if acc.resource_prefs.alerts_enabled && data.settings.alerts_enabled {
                    if let Some(budget) = acc.resource_prefs.memory_budget_mb {
                        if memory_mb > budget as f64 {
                            warning_message = Some(format!(
                                "RAM {:.0} MB exceeds budget {} MB",
                                memory_mb, budget
                            ));
                            status = "Warning".to_string();
                        }
                    }
                    if let Some(cpu_lim) = acc.resource_prefs.preferred_cpu_percent {
                        if cpu_percent > cpu_lim as f32 {
                            warning_message = Some(format!(
                                "CPU {:.1}% exceeds target {}%",
                                cpu_percent, cpu_lim
                            ));
                            status = "Warning".to_string();
                        }
                    }
                }
            } else if data.settings.alerts_enabled {
                if memory_mb > data.settings.ram_alert_threshold_mb as f64 {
                    warning_message = Some(format!(
                        "RAM {:.0} MB exceeds global alert ({} MB)",
                        memory_mb, data.settings.ram_alert_threshold_mb
                    ));
                    status = "Warning".to_string();
                } else if cpu_percent > data.settings.cpu_alert_threshold {
                    warning_message = Some(format!(
                        "CPU {:.1}% exceeds global alert ({:.0}%)",
                        cpu_percent, data.settings.cpu_alert_threshold
                    ));
                    status = "Warning".to_string();
                }
            }

            results.push(RobloxInstanceInfo {
                pid: pid_u32,
                name,
                account_id: account.map(|a| a.id.clone()),
                account_username: account.map(|a| a.username.clone()),
                account_display_name: account.map(|a| a.display_name.clone()),
                account_user_id: account.and_then(|a| a.user_id),
                avatar_url: account.and_then(|a| a.avatar_url.clone()),
                is_managed: account.is_some(),
                cpu_percent: (cpu_percent * 10.0).round() / 10.0,
                memory_mb: (memory_mb * 10.0).round() / 10.0,
                uptime_seconds,
                launch_time,
                hwnd,
                window_title,
                window_status,
                has_window,
                status,
                warning_message,
                priority,
            });
        }

        results.sort_by(|a, b| {
            b.is_managed
                .cmp(&a.is_managed)
                .then_with(|| a.pid.cmp(&b.pid))
        });

        results
    }

    pub fn is_pid_alive(&self, pid: u32) -> bool {
        if let Ok(mut sys) = self.system.lock() {
            sys.refresh_processes(ProcessesToUpdate::Some(&[Pid::from_u32(pid)]), true);
            sys.process(Pid::from_u32(pid)).is_some()
        } else {
            false
        }
    }
}

#[cfg(target_os = "windows")]
struct EnumState {
    foreground: HWND,
    map: HashMap<u32, WindowSnapshot>,
}

#[cfg(target_os = "windows")]
unsafe extern "system" fn enum_windows_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let state = &mut *(lparam as *mut EnumState);

    if IsWindowVisible(hwnd) == 0 {
        return 1;
    }

    let len = GetWindowTextLengthW(hwnd);
    if len <= 0 {
        return 1;
    }

    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, &mut pid);
    if pid == 0 {
        return 1;
    }

    let mut buf = vec![0u16; (len + 1) as usize];
    let copied = GetWindowTextW(hwnd, buf.as_mut_ptr(), len + 1);
    let title = String::from_utf16_lossy(&buf[..copied.max(0) as usize]);

    let minimized = IsIconic(hwnd) != 0;
    let focused = hwnd == state.foreground;

    let replace = match state.map.get(&pid) {
        None => true,
        Some(existing) => {
            if title.to_lowercase().contains("roblox")
                && !existing.title.to_lowercase().contains("roblox")
            {
                true
            } else {
                title.len() > existing.title.len()
            }
        }
    };

    if replace {
        state.map.insert(
            pid,
            WindowSnapshot {
                hwnd: hwnd as isize,
                title,
                minimized,
                focused,
            },
        );
    }

    1
}

pub fn enumerate_process_windows() -> HashMap<u32, WindowSnapshot> {
    #[cfg(target_os = "windows")]
    unsafe {
        let mut state = EnumState {
            foreground: GetForegroundWindow(),
            map: HashMap::new(),
        };
        EnumWindows(
            Some(enum_windows_cb),
            &mut state as *mut EnumState as LPARAM,
        );
        state.map
    }
    #[cfg(not(target_os = "windows"))]
    {
        HashMap::new()
    }
}

pub fn find_window_for_pid(pid: u32) -> Option<WindowSnapshot> {
    enumerate_process_windows().remove(&pid)
}

pub fn focus_window_by_pid(pid: u32) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let win = find_window_for_pid(pid)
            .ok_or_else(|| format!("No visible window found for PID {}", pid))?;
        let hwnd = win.hwnd as HWND;

        unsafe {
            if IsIconic(hwnd) != 0 {
                ShowWindow(hwnd, SW_RESTORE);
            }

            let fg = GetForegroundWindow();
            let fg_thread = if !fg.is_null() {
                GetWindowThreadProcessId(fg, std::ptr::null_mut())
            } else {
                0
            };
            let cur_thread = GetCurrentThreadId();
            let target_thread = GetWindowThreadProcessId(hwnd, std::ptr::null_mut());

            let attached_fg = fg_thread != 0 && fg_thread != cur_thread
                && AttachThreadInput(cur_thread, fg_thread, 1) != 0;
            let attached_target = target_thread != 0 && target_thread != cur_thread
                && AttachThreadInput(cur_thread, target_thread, 1) != 0;

            let _ = SetForegroundWindow(hwnd);

            if attached_target {
                AttachThreadInput(cur_thread, target_thread, 0);
            }
            if attached_fg {
                AttachThreadInput(cur_thread, fg_thread, 0);
            }
        }
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = pid;
        Err("Window focusing is only supported on Windows".to_string())
    }
}

pub fn close_instance_gracefully(pid: u32) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        if let Some(win) = find_window_for_pid(pid) {
            unsafe {
                let res = PostMessageW(win.hwnd as HWND, WM_CLOSE, 0, 0);
                if res == 0 {
                    return Err(format!("Failed to send close message to PID {}", pid));
                }
            }
            Ok(())
        } else {
            Err(format!("No window found for PID {}. You can use Force Close if needed.", pid))
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = pid;
        Err("Only supported on Windows".to_string())
    }
}

/// Only called when the user explicitly confirms Force Close.
pub fn force_close_instance(pid: u32) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    unsafe {
        let handle = OpenProcess(PROCESS_TERMINATE, 0, pid);
        if handle.is_null() {
            return Err(format!("Could not open PID {} for termination", pid));
        }
        let ok = TerminateProcess(handle, 1);
        windows_sys::Win32::Foundation::CloseHandle(handle);
        if ok == 0 {
            return Err(format!("Failed to terminate PID {}", pid));
        }
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = pid;
        Err("Only supported on Windows".to_string())
    }
}

pub fn set_process_priority(pid: u32, priority: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    unsafe {
        let class = match priority {
            "below_normal" => BELOW_NORMAL_PRIORITY_CLASS,
            "above_normal" => ABOVE_NORMAL_PRIORITY_CLASS,
            "high" => HIGH_PRIORITY_CLASS,
            _ => NORMAL_PRIORITY_CLASS,
        };
        let handle = OpenProcess(PROCESS_SET_INFORMATION, 0, pid);
        if handle.is_null() {
            return Err(format!("Could not open PID {} to set priority", pid));
        }
        let ok = SetPriorityClass(handle, class);
        windows_sys::Win32::Foundation::CloseHandle(handle);
        if ok == 0 {
            return Err(format!("Failed to apply priority class to PID {}", pid));
        }
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (pid, priority);
        Err("Only supported on Windows".to_string())
    }
}
