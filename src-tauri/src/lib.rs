pub mod commands;
pub mod diagnostics;
pub mod hotkeys;
pub mod input_ctrl;
pub mod models;
pub mod multi_instance;
pub mod process_mgr;
pub mod roblox;
pub mod startup;
pub mod storage;

use commands::{launch_account_internal, push_activity, AppState};
use diagnostics::DiagnosticLogger;
use hotkeys::HotkeyManager;
use input_ctrl::InputController;
use multi_instance::MultiInstanceGuard;
use process_mgr::{close_instance_gracefully, focus_window_by_pid, ProcessMonitor};
use std::sync::{Arc, Mutex};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_data = storage::load_data();
    let data = Arc::new(Mutex::new(initial_data));
    let monitor = Arc::new(ProcessMonitor::new());
    let input_ctrl = InputController::new();
    let diagnostics = Arc::new(DiagnosticLogger::new());
    let multi_instance = Arc::new(MultiInstanceGuard::new());

    // Claim ROBLOX_singletonMutex & ROBLOX_singletonEvent on startup inside SYNC's own process
    let mi_status = multi_instance.enable();
    diagnostics.log(
        if mi_status.status == "active" { "success" } else { "warning" },
        "STARTUP_SINGLETON",
        None,
        &mi_status.message,
    );

    let hotkey_data = data.clone();
    let hotkey_monitor = monitor.clone();
    let hotkey_mi = multi_instance.clone();
    let hotkey_diag = diagnostics.clone();
    let app_handle_holder: Arc<Mutex<Option<tauri::AppHandle>>> = Arc::new(Mutex::new(None));
    let app_handle_for_hk = app_handle_holder.clone();

    let hotkeys = Arc::new(HotkeyManager::start(move |binding_id| {
        let (action, target_account_id, launch_if_not, selected_id) = {
            let Ok(guard) = hotkey_data.lock() else {
                return;
            };
            let Some(binding) = guard.hotkeys.iter().find(|h| h.id == binding_id) else {
                return;
            };
            (
                binding.action.clone(),
                binding.target_account_id.clone(),
                binding.launch_if_not_running,
                guard.settings.selected_account_id.clone(),
            )
        };

        let app_opt = app_handle_for_hk.lock().ok().and_then(|g| g.clone());

        match action.as_str() {
            "show_sync" => {
                if let Some(app) = app_opt {
                    if let Some(win) = app.get_webview_window("main") {
                        let _ = win.unminimize();
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                }
            }
            "focus_main" | "focus_account" => {
                let target_acc_id = {
                    let Ok(guard) = hotkey_data.lock() else {
                        return;
                    };
                    if action == "focus_main" {
                        guard
                            .accounts
                            .iter()
                            .find(|a| a.is_main)
                            .or_else(|| guard.accounts.first())
                            .map(|a| a.id.clone())
                    } else {
                        target_account_id
                    }
                };

                let Some(aid) = target_acc_id else {
                    if let Some(app) = app_opt {
                        let _ = app.emit(
                            "sync-toast",
                            serde_json::json!({
                                "type": "warning",
                                "message": "No account assigned to this hotkey yet."
                            }),
                        );
                    }
                    return;
                };

                let running_pid = {
                    let Ok(guard) = hotkey_data.lock() else {
                        return;
                    };
                    let instances = hotkey_monitor.snapshot_roblox_instances(&guard);
                    instances
                        .into_iter()
                        .find(|i| i.account_id.as_deref() == Some(aid.as_str()))
                        .map(|i| i.pid)
                };

                if let Some(pid) = running_pid {
                    let _ = focus_window_by_pid(pid);
                    if let Ok(mut guard) = hotkey_data.lock() {
                        push_activity(
                            &mut guard,
                            "hotkey",
                            "Hotkey Triggered",
                            format!("Focused Roblox instance PID {}.", pid),
                            "info",
                        );
                        let _ = storage::save_data(&guard);
                    }
                } else if launch_if_not {
                    let d = hotkey_data.clone();
                    let m = hotkey_monitor.clone();
                    let mi = hotkey_mi.clone();
                    let dg = hotkey_diag.clone();
                    let aid_c = aid.clone();
                    std::thread::spawn(move || {
                        let _ = launch_account_internal(&aid_c, &d, &m, Some(&mi), Some(&dg));
                    });
                    if let Some(app) = app_opt {
                        let _ = app.emit(
                            "sync-toast",
                            serde_json::json!({
                                "type": "info",
                                "message": "Account not running — launching Roblox..."
                            }),
                        );
                    }
                } else if let Some(app) = app_opt {
                    let _ = app.emit(
                        "sync-toast",
                        serde_json::json!({
                            "type": "info",
                            "message": "Target account is currently offline."
                        }),
                    );
                }
            }
            "launch_selected" => {
                if let Some(aid) = selected_id {
                    let d = hotkey_data.clone();
                    let m = hotkey_monitor.clone();
                    let mi = hotkey_mi.clone();
                    let dg = hotkey_diag.clone();
                    std::thread::spawn(move || {
                        let _ = launch_account_internal(&aid, &d, &m, Some(&mi), Some(&dg));
                    });
                }
            }
            "close_selected" => {
                if let Some(aid) = selected_id {
                    let pid = hotkey_data.lock().ok().and_then(|g| {
                        g.pid_account_map
                            .iter()
                            .find(|(_, v)| *v == &aid)
                            .map(|(k, _)| *k)
                    });
                    if let Some(p) = pid {
                        let _ = close_instance_gracefully(p);
                    }
                }
            }
            _ => {}
        }
    }));

    // Register initial hotkeys
    {
        if let Ok(mut guard) = data.lock() {
            let res = hotkeys.reload(guard.hotkeys.clone());
            for hk in &mut guard.hotkeys {
                if let Some((status, err)) = res.statuses.get(&hk.id) {
                    hk.status = status.clone();
                    hk.error_message = err.clone();
                }
            }
            let _ = storage::save_data(&guard);
        }
    }

    let app_state = AppState {
        data: data.clone(),
        monitor,
        hotkeys: hotkeys.clone(),
        input_ctrl,
        multi_instance,
        diagnostics,
    };

    tauri::Builder::default()
        .manage(app_state)
        .setup(move |app| {
            if let Ok(mut holder) = app_handle_holder.lock() {
                *holder = Some(app.handle().clone());
            }

            // Build system tray
            let show_item = MenuItem::with_id(app, "show", "Open SYNC", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit SYNC", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            if let Some(icon) = app.default_window_icon().cloned() {
                let _ = TrayIconBuilder::new()
                    .icon(icon)
                    .menu(&menu)
                    .tooltip("SYNC — Roblox Account Manager")
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "show" => {
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "quit" => {
                            if let Some(st) = app.try_state::<AppState>() {
                                st.hotkeys.shutdown();
                                st.input_ctrl.stop();
                            }
                            app.exit(0);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            if let Some(win) = tray.app_handle().get_webview_window("main") {
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                    })
                    .build(app);
            }

            Ok(())
        })
        .on_window_event(move |window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let minimize = data
                    .lock()
                    .map(|d| d.settings.minimize_to_tray)
                    .unwrap_or(true);
                if minimize {
                    api.prevent_close();
                    let _ = window.hide();
                } else {
                    hotkeys.shutdown();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_state,
            commands::get_dashboard_stats,
            commands::check_for_updates,
            commands::lookup_roblox_profile,
            commands::validate_roblox_cookie,
            commands::add_account,
            commands::update_account,
            commands::delete_account,
            commands::refresh_account,
            commands::toggle_favorite,
            commands::reorder_favorites,
            commands::set_main_account,
            commands::reveal_secure_note,
            commands::open_roblox_login_page,
            commands::create_tag,
            commands::update_tag,
            commands::delete_tag,
            commands::create_group,
            commands::update_group,
            commands::delete_group,
            commands::get_running_instances,
            commands::launch_account,
            commands::launch_multiple_accounts,
            commands::focus_instance,
            commands::close_instance,
            commands::force_close_instance_cmd,
            commands::close_all_instances,
            commands::close_group,
            commands::assign_pid_to_account,
            commands::set_instance_priority,
            commands::get_multi_instance_status,
            commands::set_multi_instance_enabled,
            commands::reclaim_multi_instance_lock,
            commands::get_diagnostic_logs,
            commands::clear_diagnostic_logs,
            commands::save_hotkey,
            commands::delete_hotkey,
            commands::reload_hotkeys,
            commands::execute_input_sequence,
            commands::stop_input_sequence,
            commands::get_input_status,
            commands::save_input_preset,
            commands::delete_input_preset,
            commands::clear_activity,
            commands::update_settings,
            commands::export_metadata_json,
            commands::import_metadata_json,
            commands::reset_all_settings,
            commands::get_storage_info,
            commands::show_main_window,
            commands::get_windows_username,
            commands::open_external_url,
        ])
        .run(tauri::generate_context!())
        .expect("error while running SYNC application");
}
