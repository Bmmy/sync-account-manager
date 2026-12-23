# $ync — Roblox Account Manager

A sleek, monochrome Windows desktop application for managing Roblox accounts, multi-instance sessions, live resource monitoring, global hotkeys, and user-initiated input actions.

Built with **Tauri v2 (Rust + Win32 APIs)** and **React / TypeScript / Tailwind CSS**.

## Features

- **Minimal Monochrome UI** — Dark `#050505` / `#0A0A0A` / `#101010` aesthetic with bundled offline fonts (`Inter`, `Plus Jakarta Sans`, `JetBrains Mono`), consistent Lucide icons, custom frameless window controls, and subtle optional winter snowfall.
- **Account Management** — Add accounts via `.ROBLOSECURITY` session cookie validation, official Roblox browser login, or public username/User ID lookup. Automatically retrieves display names, User IDs, and avatar headshots.
- **Windows DPAPI Credential Vault** — Sensitive credentials and private notes are encrypted locally using Windows `CryptProtectData` / `CryptUnprotectData` in `%APPDATA%\SYNC\vault.dat`. Plaintext secrets are never written to disk or logs.
- **Multi-Instance Launcher** — Holds `ROBLOX_singletonMutex` and `ROBLOX_singletonEvent` within `$ync`'s own process (never modifies Roblox binaries, memory, or external process handles). Verifies session identity before launch and spawns `RobloxPlayerBeta.exe` directly for exact PID tracking.
- **Live Process Monitor** — Real-time CPU%, RAM (MB), uptime, window status, HWND, configurable alerts, and Windows process priority (`SetPriorityClass`).
- **Global Hotkeys** — System-wide shortcuts via Win32 `RegisterHotKey` (`F1` focus main account, `F4` show `$ync`, plus custom bindings and conflict detection).
- **Groups & Tags** — Custom color tags, pinned/reordered favourites, and account groups for batch launching and closing.
- **Input Control** — Explicit, user-initiated keyboard sequences sent sequentially to selected Roblox windows via `SendInput` with presets, repetition limits, and immediate Stop.
- **Diagnostics** — Redacted local launch diagnostics (`%APPDATA%\SYNC\diagnostics.log`) with an in-app viewer.

## Download

Grab the latest **`SYNC.exe`** (portable) or **`SYNC_1.0.0_x64-setup.exe`** (installer) from the **Releases** tab.

> Requires Windows 10/11 with Microsoft Edge WebView2 (pre-installed on modern Windows).

## Building From Source

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+)
- [Rust](https://www.rust-lang.org/tools/install) (stable MSVC toolchain)
- Visual Studio 2022 Build Tools (Desktop development with C++)

### Steps

```bash
npm install
npm run tauri build
```

Compiled outputs appear in:
- Portable executable: `src-tauri/target/release/sync-app.exe`
- Windows installer: `src-tauri/target/release/bundle/nsis/`

## Project Structure

```text
├── src/                    # React + TypeScript + Tailwind frontend
│   ├── components/         # TitleBar, Sidebar, LoadingScreen, Snowfall, Modals
│   └── pages/              # Home, Accounts, Instances, Groups, Monitor, Input Control, Activity, Settings
└── src-tauri/              # Rust + Win32 native backend
    ├── capabilities/       # Tauri v2 window permissions
    ├── icons/              # Monochrome $ application icons
    └── src/
        ├── commands.rs     # IPC command handlers
        ├── diagnostics.rs  # Redacted local diagnostic logger
        ├── hotkeys.rs      # Win32 RegisterHotKey listener thread
        ├── input_ctrl.rs   # User-initiated SendInput controller
        ├── models.rs       # Shared data models
        ├── multi_instance.rs # In-process singleton mutex/event guard
        ├── process_mgr.rs  # Live sysinfo + Win32 window management
        ├── roblox.rs       # Roblox API lookup, auth & ticket launcher
        ├── startup.rs      # Start with Windows (HKCU Run)
        └── storage.rs      # Local JSON store + Windows DPAPI vault
```

## Security & Notes

- **Never commit** `.env`, `vault.dat`, `data.json`, or `diagnostics.log`.
- **Session Isolation:** Launching with a **Place ID** uses `launchmode:play` with a single-use authentication ticket per account. Launching without a Place ID uses `launchmode:app`, which reads Roblox's shared `RobloxCookies.dat`.
- **Credentials:** `$ync` verifies a stored cookie's authenticated User ID against the selected account before launching and aborts on mismatch.
- **No Telemetry:** All account metadata and DPAPI secrets stay strictly local on your PC.

## Support

If you find **$ync** useful, consider supporting development:

[![Support $ync on Ko-fi](https://img.shields.io/badge/Support_%24ync-Ko--fi-101010?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/webzxz)

## License

MIT License — see [LICENSE](LICENSE) for details.
