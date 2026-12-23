use crate::models::HotkeyBinding;
use std::collections::HashMap;
use std::sync::mpsc::{self, Sender};
use std::thread;

#[cfg(target_os = "windows")]
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT, MOD_SHIFT, MOD_WIN,
    VK_BACK, VK_DELETE, VK_DOWN, VK_END, VK_ESCAPE, VK_F1, VK_F10, VK_F11, VK_F12, VK_F2, VK_F3,
    VK_F4, VK_F5, VK_F6, VK_F7, VK_F8, VK_F9, VK_HOME, VK_INSERT, VK_LEFT, VK_NEXT, VK_PRIOR,
    VK_RETURN, VK_RIGHT, VK_SPACE, VK_TAB, VK_UP,
};
#[cfg(target_os = "windows")]
use windows_sys::Win32::UI::WindowsAndMessaging::{
    PeekMessageW, MSG, PM_REMOVE, WM_HOTKEY,
};

pub struct HotkeyUpdateResult {
    pub statuses: HashMap<String, (String, Option<String>)>, // binding_id -> (status, error)
}

enum HotkeyCommand {
    Reload {
        bindings: Vec<HotkeyBinding>,
        reply: Sender<HotkeyUpdateResult>,
    },
    Shutdown,
}

pub struct HotkeyManager {
    tx: Sender<HotkeyCommand>,
}

impl HotkeyManager {
    pub fn start<F>(on_trigger: F) -> Self
    where
        F: Fn(String) + Send + 'static,
    {
        let (tx, rx) = mpsc::channel::<HotkeyCommand>();

        thread::Builder::new()
            .name("sync-hotkeys".to_string())
            .spawn(move || {
                #[cfg(target_os = "windows")]
                {
                    let mut registered: HashMap<i32, String> = HashMap::new(); // id -> binding_id
                    let mut msg: MSG = unsafe { std::mem::zeroed() };

                    loop {
                        // Process pending reload/shutdown commands
                        while let Ok(cmd) = rx.try_recv() {
                            match cmd {
                                HotkeyCommand::Reload { bindings, reply } => {
                                    // Unregister all previous
                                    for id in registered.keys() {
                                        unsafe {
                                            UnregisterHotKey(std::ptr::null_mut(), *id);
                                        }
                                    }
                                    registered.clear();

                                    let mut statuses: HashMap<String, (String, Option<String>)> =
                                        HashMap::new();
                                    let mut next_id: i32 = 1;

                                    for binding in bindings {
                                        if !binding.enabled || binding.shortcut.trim().is_empty() {
                                            statuses.insert(
                                                binding.id.clone(),
                                                ("disabled".to_string(), None),
                                            );
                                            continue;
                                        }

                                        match parse_shortcut(&binding.shortcut) {
                                            Ok((mods, vk)) => {
                                                let id = next_id;
                                                next_id += 1;
                                                let ok = unsafe {
                                                    RegisterHotKey(
                                                        std::ptr::null_mut(),
                                                        id,
                                                        mods | MOD_NOREPEAT,
                                                        vk,
                                                    )
                                                };
                                                if ok != 0 {
                                                    registered.insert(id, binding.id.clone());
                                                    statuses.insert(
                                                        binding.id.clone(),
                                                        ("active".to_string(), None),
                                                    );
                                                } else {
                                                    statuses.insert(
                                                        binding.id.clone(),
                                                        (
                                                            "conflict".to_string(),
                                                            Some(format!(
                                                                "Shortcut '{}' is already in use by another app or binding",
                                                                binding.shortcut
                                                            )),
                                                        ),
                                                    );
                                                }
                                            }
                                            Err(err) => {
                                                statuses.insert(
                                                    binding.id.clone(),
                                                    ("conflict".to_string(), Some(err)),
                                                );
                                            }
                                        }
                                    }

                                    let _ = reply.send(HotkeyUpdateResult { statuses });
                                }
                                HotkeyCommand::Shutdown => {
                                    for id in registered.keys() {
                                        unsafe {
                                            UnregisterHotKey(std::ptr::null_mut(), *id);
                                        }
                                    }
                                    return;
                                }
                            }
                        }

                        // Drain Win32 hotkey messages
                        unsafe {
                            while PeekMessageW(&mut msg, std::ptr::null_mut(), 0, 0, PM_REMOVE) != 0
                            {
                                if msg.message == WM_HOTKEY {
                                    let id = msg.wParam as i32;
                                    if let Some(binding_id) = registered.get(&id) {
                                        on_trigger(binding_id.clone());
                                    }
                                }
                            }
                        }

                        thread::sleep(std::time::Duration::from_millis(25));
                    }
                }
                #[cfg(not(target_os = "windows"))]
                {
                    let _ = on_trigger;
                    while let Ok(cmd) = rx.recv() {
                        match cmd {
                            HotkeyCommand::Reload { bindings, reply } => {
                                let mut statuses = HashMap::new();
                                for b in bindings {
                                    statuses.insert(b.id, ("disabled".to_string(), None));
                                }
                                let _ = reply.send(HotkeyUpdateResult { statuses });
                            }
                            HotkeyCommand::Shutdown => break,
                        }
                    }
                }
            })
            .expect("Failed to spawn hotkey listener thread");

        Self { tx }
    }

    pub fn reload(&self, bindings: Vec<HotkeyBinding>) -> HotkeyUpdateResult {
        let (reply_tx, reply_rx) = mpsc::channel();
        if self
            .tx
            .send(HotkeyCommand::Reload {
                bindings,
                reply: reply_tx,
            })
            .is_err()
        {
            return HotkeyUpdateResult {
                statuses: HashMap::new(),
            };
        }
        reply_rx
            .recv_timeout(std::time::Duration::from_secs(2))
            .unwrap_or(HotkeyUpdateResult {
                statuses: HashMap::new(),
            })
    }

    pub fn shutdown(&self) {
        let _ = self.tx.send(HotkeyCommand::Shutdown);
    }
}

#[cfg(target_os = "windows")]
fn parse_shortcut(shortcut: &str) -> Result<(u32, u32), String> {
    let parts: Vec<&str> = shortcut
        .split('+')
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .collect();

    if parts.is_empty() {
        return Err("Empty shortcut".to_string());
    }

    let mut mods: u32 = 0;
    let mut main_key: Option<&str> = None;

    for part in parts {
        match part.to_uppercase().as_str() {
            "CTRL" | "CONTROL" => mods |= MOD_CONTROL,
            "ALT" => mods |= MOD_ALT,
            "SHIFT" => mods |= MOD_SHIFT,
            "WIN" | "META" | "SUPER" => mods |= MOD_WIN,
            _ => {
                if main_key.is_some() {
                    return Err(format!("Multiple keys specified in '{}'", shortcut));
                }
                main_key = Some(part);
            }
        }
    }

    let key = main_key.ok_or_else(|| format!("No trigger key in '{}'", shortcut))?;
    let vk = match key.to_uppercase().as_str() {
        "F1" => VK_F1 as u32,
        "F2" => VK_F2 as u32,
        "F3" => VK_F3 as u32,
        "F4" => VK_F4 as u32,
        "F5" => VK_F5 as u32,
        "F6" => VK_F6 as u32,
        "F7" => VK_F7 as u32,
        "F8" => VK_F8 as u32,
        "F9" => VK_F9 as u32,
        "F10" => VK_F10 as u32,
        "F11" => VK_F11 as u32,
        "F12" => VK_F12 as u32,
        "SPACE" => VK_SPACE as u32,
        "ENTER" | "RETURN" => VK_RETURN as u32,
        "TAB" => VK_TAB as u32,
        "ESC" | "ESCAPE" => VK_ESCAPE as u32,
        "BACKSPACE" => VK_BACK as u32,
        "DELETE" | "DEL" => VK_DELETE as u32,
        "INSERT" | "INS" => VK_INSERT as u32,
        "HOME" => VK_HOME as u32,
        "END" => VK_END as u32,
        "PAGEUP" | "PGUP" => VK_PRIOR as u32,
        "PAGEDOWN" | "PGDN" => VK_NEXT as u32,
        "UP" => VK_UP as u32,
        "DOWN" => VK_DOWN as u32,
        "LEFT" => VK_LEFT as u32,
        "RIGHT" => VK_RIGHT as u32,
        s if s.len() == 1 => {
            let ch = s.chars().next().unwrap();
            if ch.is_ascii_alphanumeric() {
                ch as u32
            } else {
                return Err(format!("Unsupported key '{}'", key));
            }
        }
        _ => return Err(format!("Unsupported key '{}'", key)),
    };

    Ok((mods, vk))
}
