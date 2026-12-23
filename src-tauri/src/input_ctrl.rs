use crate::models::{InputExecutionStatus, InputStep};
use crate::process_mgr::focus_window_by_pid;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

#[cfg(target_os = "windows")]
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP,
    KEYEVENTF_SCANCODE, MAPVK_VK_TO_VSC, VK_CONTROL, VK_DOWN, VK_LEFT, VK_MENU, VK_RETURN,
    VK_RIGHT, VK_SHIFT, VK_SPACE, VK_TAB, VK_UP,
};

#[derive(Clone)]
pub struct InputController {
    stop_flag: Arc<AtomicBool>,
    status: Arc<Mutex<InputExecutionStatus>>,
}

impl InputController {
    pub fn new() -> Self {
        Self {
            stop_flag: Arc::new(AtomicBool::new(false)),
            status: Arc::new(Mutex::new(InputExecutionStatus {
                is_running: false,
                current_account: None,
                current_pid: None,
                current_step: 0,
                total_steps: 0,
                current_rep: 0,
                total_reps: 0,
                message: "Ready".to_string(),
                target_count: 0,
            })),
        }
    }

    pub fn get_status(&self) -> InputExecutionStatus {
        self.status
            .lock()
            .map(|s| s.clone())
            .unwrap_or(InputExecutionStatus {
                is_running: false,
                current_account: None,
                current_pid: None,
                current_step: 0,
                total_steps: 0,
                current_rep: 0,
                total_reps: 0,
                message: "Unavailable".to_string(),
                target_count: 0,
            })
    }

    pub fn stop(&self) {
        self.stop_flag.store(true, Ordering::SeqCst);
        if let Ok(mut st) = self.status.lock() {
            if st.is_running {
                st.message = "Stopping immediately...".to_string();
            }
        }
    }

    pub fn execute(
        &self,
        targets: Vec<(u32, String)>, // (pid, display label)
        steps: Vec<InputStep>,
        repetitions: usize,
    ) -> Result<(), String> {
        if targets.is_empty() {
            return Err("Select at least one running Roblox instance".to_string());
        }
        if steps.is_empty() {
            return Err("Configure at least one input step".to_string());
        }
        let reps = repetitions.clamp(1, 50);

        {
            let mut st = self.status.lock().map_err(|_| "State lock failed")?;
            if st.is_running {
                return Err("An input sequence is already running. Stop it first.".to_string());
            }
            st.is_running = true;
            st.current_account = None;
            st.current_pid = None;
            st.current_step = 0;
            st.total_steps = steps.len();
            st.current_rep = 0;
            st.total_reps = reps;
            st.target_count = targets.len();
            st.message = "Starting user-initiated input sequence...".to_string();
        }

        self.stop_flag.store(false, Ordering::SeqCst);

        let stop_flag = self.stop_flag.clone();
        let status = self.status.clone();

        thread::spawn(move || {
            let mut stopped_early = false;

            'outer: for (pid, label) in &targets {
                if stop_flag.load(Ordering::SeqCst) {
                    stopped_early = true;
                    break;
                }

                if let Ok(mut st) = status.lock() {
                    st.current_pid = Some(*pid);
                    st.current_account = Some(label.clone());
                    st.message = format!("Focusing {} (PID {})...", label, pid);
                }

                if let Err(err) = focus_window_by_pid(*pid) {
                    if let Ok(mut st) = status.lock() {
                        st.message = format!("Skipped {} — {}", label, err);
                    }
                    thread::sleep(Duration::from_millis(200));
                    continue;
                }

                // Short settle delay after bringing the window to foreground
                if sleep_interruptible(260, &stop_flag) {
                    stopped_early = true;
                    break;
                }

                for rep in 1..=reps {
                    for (idx, step) in steps.iter().enumerate() {
                        if stop_flag.load(Ordering::SeqCst) {
                            stopped_early = true;
                            break 'outer;
                        }

                        if let Ok(mut st) = status.lock() {
                            st.current_rep = rep;
                            st.current_step = idx + 1;
                            st.message = format!(
                                "Sending '{}' ({}ms) to {} — rep {}/{}",
                                step.key, step.duration_ms, label, rep, reps
                            );
                        }

                        let hold = step.duration_ms.clamp(40, 10_000);
                        let delay = step.delay_after_ms.clamp(0, 5_000);

                        if let Some(vk) = map_key_name(&step.key) {
                            send_key_scancode(vk, false);
                            let aborted = sleep_interruptible(hold, &stop_flag);
                            send_key_scancode(vk, true);
                            if aborted {
                                stopped_early = true;
                                break 'outer;
                            }
                        }

                        if delay > 0 && sleep_interruptible(delay, &stop_flag) {
                            stopped_early = true;
                            break 'outer;
                        }
                    }
                }
            }

            if let Ok(mut st) = status.lock() {
                st.is_running = false;
                st.current_account = None;
                st.current_pid = None;
                st.message = if stopped_early {
                    "Execution stopped by user.".to_string()
                } else {
                    format!("Completed across {} instance(s).", targets.len())
                };
            }
        });

        Ok(())
    }
}

fn sleep_interruptible(ms: u64, stop_flag: &AtomicBool) -> bool {
    let mut elapsed = 0u64;
    let slice = 25u64;
    while elapsed < ms {
        if stop_flag.load(Ordering::SeqCst) {
            return true;
        }
        let step = (ms - elapsed).min(slice);
        thread::sleep(Duration::from_millis(step));
        elapsed += step;
    }
    stop_flag.load(Ordering::SeqCst)
}

#[cfg(target_os = "windows")]
fn map_key_name(key: &str) -> Option<u16> {
    match key.trim().to_uppercase().as_str() {
        "SPACE" => Some(VK_SPACE),
        "SHIFT" => Some(VK_SHIFT),
        "CTRL" | "CONTROL" => Some(VK_CONTROL),
        "ALT" => Some(VK_MENU),
        "ENTER" | "RETURN" => Some(VK_RETURN),
        "TAB" => Some(VK_TAB),
        "UP" => Some(VK_UP),
        "DOWN" => Some(VK_DOWN),
        "LEFT" => Some(VK_LEFT),
        "RIGHT" => Some(VK_RIGHT),
        s if s.len() == 1 => {
            let c = s.chars().next()?;
            if c.is_ascii_alphanumeric() {
                Some(c as u16)
            } else {
                None
            }
        }
        _ => None,
    }
}

#[cfg(not(target_os = "windows"))]
fn map_key_name(_key: &str) -> Option<u16> {
    None
}

#[cfg(target_os = "windows")]
fn send_key_scancode(vk: u16, key_up: bool) {
    unsafe {
        let scan = MapVirtualKeyW(vk as u32, MAPVK_VK_TO_VSC) as u16;
        let flags = KEYEVENTF_SCANCODE | if key_up { KEYEVENTF_KEYUP } else { 0 };
        let input = INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: scan,
                    dwFlags: flags,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        SendInput(1, &input, std::mem::size_of::<INPUT>() as i32);
    }
}

#[cfg(not(target_os = "windows"))]
fn send_key_scancode(_vk: u16, _key_up: bool) {}
