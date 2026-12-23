import React, { useEffect, useState } from "react";
import {
  Keyboard,
  Plus,
  Trash2,
  Download,
  Upload,
  RotateCcw,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { api } from "../api";
import kofiIcon from "../assets/kofi.png";
import type {
  Account,
  AppSettings,
  HotkeyBinding,
  StorageInfo,
} from "../types";

interface SettingsPageProps {
  settings: AppSettings;
  hotkeys: HotkeyBinding[];
  accounts: Account[];
  onUpdateSettings: (s: AppSettings) => Promise<void>;
  onSaveHotkey: (hk: HotkeyBinding) => Promise<void>;
  onDeleteHotkey: (id: string) => Promise<void>;
  onReloadHotkeys: () => Promise<void>;
  onResetSettings: () => Promise<void>;
  onImportedData: () => Promise<void>;
  notify: (type: "info" | "success" | "warning" | "error", msg: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  hotkeys,
  accounts,
  onUpdateSettings,
  onSaveHotkey,
  onDeleteHotkey,
  onReloadHotkeys,
  onResetSettings,
  onImportedData,
  notify,
}) => {
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [newHkLabel, setNewHkLabel] = useState("");
  const [newHkShortcut, setNewHkShortcut] = useState("F2");
  const [newHkAction, setNewHkAction] = useState("focus_account");
  const [newHkAccount, setNewHkAccount] = useState("");

  useEffect(() => {
    api.getStorageInfo().then(setStorageInfo).catch(() => {});
  }, []);

  const patch = (partial: Partial<AppSettings>) => {
    onUpdateSettings({ ...settings, ...partial });
  };

  const handleExport = async () => {
    try {
      const json = await api.exportMetadataJson();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sync-metadata-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify("success", "Exported account metadata JSON (DPAPI secrets excluded).");
    } catch (err) {
      notify("error", String(err));
    }
  };

  const handleImport = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        await api.importMetadataJson(text);
        await onImportedData();
        notify("success", "Imported account metadata successfully.");
      } catch (err) {
        notify("error", String(err));
      }
    };
    input.click();
  };

  const handleCheckUpdate = async () => {
    const res = await api.checkForUpdates();
    setUpdateMsg(`${res.message} (v${res.currentVersion})`);
    notify("info", res.message);
  };

  const handleAddHotkey = async () => {
    if (!newHkLabel.trim() || !newHkShortcut.trim()) return;
    await onSaveHotkey({
      id: "",
      label: newHkLabel.trim(),
      shortcut: newHkShortcut.trim(),
      action: newHkAction,
      targetAccountId: newHkAccount || null,
      launchIfNotRunning: false,
      enabled: true,
      status: "disabled",
      errorMessage: null,
    });
    setNewHkLabel("");
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-[26px] font-extrabold text-white tracking-tight">
          Settings
        </h1>
        <p className="text-[13.5px] text-[#929292] mt-0.5">
          Configure global hotkeys, monitoring thresholds, startup behavior, and local storage.
        </p>
      </div>

      {/* General */}
      <section className="sync-card p-5 space-y-4">
        <h2 className="text-[16px] font-bold text-white">General</h2>
        <div className="divide-y divide-white/[0.05]">
          <ToggleRow
            label="Start with Windows"
            description="Automatically launch $ync when you sign in to Windows"
            checked={settings.startWithWindows}
            onChange={(v) => patch({ startWithWindows: v })}
          />
          <ToggleRow
            label="Minimize to System Tray"
            description="Keep $ync running in the tray when you close the window so hotkeys stay active"
            checked={settings.minimizeToTray}
            onChange={(v) => patch({ minimizeToTray: v })}
          />
          <ToggleRow
            label="Show Custom Startup Screen"
            description="Display the animated SYNC typewriter loading screen on startup"
            checked={settings.showLoadingScreen}
            onChange={(v) => patch({ showLoadingScreen: v })}
          />
          <ToggleRow
            label="Check for Updates on Startup"
            description="Verify version status during startup initialization"
            checked={settings.checkUpdatesOnStart}
            onChange={(v) => patch({ checkUpdatesOnStart: v })}
          />
          <div className="py-3 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[13.5px] font-semibold text-white">Default Launch Place ID</div>
              <div className="text-[12px] text-[#929292]">
                Used for isolated multi-account launches (launchmode:play) when an account has no Place ID
              </div>
            </div>
            <input
              value={settings.defaultLaunchPlaceId ?? ""}
              onChange={(e) =>
                patch({ defaultLaunchPlaceId: e.target.value.replace(/\D/g, "") || null })
              }
              placeholder="e.g. 2753915549"
              className="sync-input w-44 px-3 py-1.5 text-[12.5px] font-mono"
            />
          </div>
        </div>
      </section>

      {/* Appearance */}
      <section className="sync-card p-5 space-y-4">
        <h2 className="text-[16px] font-bold text-white">Appearance</h2>
        <div className="divide-y divide-white/[0.05]">
          <ToggleRow
            label="Smooth Animations"
            description="Enable subtle page transitions and interactive hover effects"
            checked={settings.animationsEnabled}
            onChange={(v) => patch({ animationsEnabled: v })}
          />
          <ToggleRow
            label="Winter Snowfall"
            description="Show subtle monochrome snowfall particles in the background"
            checked={settings.snowfallEnabled}
            onChange={(v) => patch({ snowfallEnabled: v })}
          />
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="text-[13.5px] font-semibold text-white">Account Card Density</div>
              <div className="text-[12px] text-[#929292]">Choose comfortable or compact layout</div>
            </div>
            <div className="flex bg-[#0D0D0D] p-1 rounded-xl border border-white/[0.06]">
              {(["comfortable", "compact"] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => patch({ cardDensity: d })}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold capitalize ${
                    settings.cardDensity === d
                      ? "bg-white/15 text-white"
                      : "text-[#929292]"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Global Hotkeys */}
      <section className="sync-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-bold text-white flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-white" />
              Global Hotkeys
            </h2>
            <p className="text-[12px] text-[#929292] mt-0.5">
              Registered system-wide via Windows RegisterHotKey Ã¢â‚¬â€ works even while Roblox is focused.
            </p>
          </div>
          <button
            onClick={onReloadHotkeys}
            className="sync-btn-secondary px-3 py-1.5 text-[12px] flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reload
          </button>
        </div>

        <div className="space-y-2.5">
          {hotkeys.map((hk) => (
            <div
              key={hk.id}
              className="p-3.5 rounded-xl bg-[#0D0D0D] border border-white/[0.06] space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="checkbox"
                  checked={hk.enabled}
                  onChange={(e) => onSaveHotkey({ ...hk, enabled: e.target.checked })}
                  className="accent-white"
                />
                <span className="text-[13.5px] font-semibold text-white min-w-[160px]">
                  {hk.label}
                </span>
                <input
                  value={hk.shortcut}
                  onChange={(e) => onSaveHotkey({ ...hk, shortcut: e.target.value })}
                  className="sync-input w-28 px-2.5 py-1.5 text-[12.5px] font-mono text-center"
                  placeholder="F1 / Ctrl+1"
                />
                {hk.action === "focus_account" && (
                  <select
                    value={hk.targetAccountId ?? ""}
                    onChange={(e) =>
                      onSaveHotkey({ ...hk, targetAccountId: e.target.value || null })
                    }
                    className="sync-input px-2.5 py-1.5 text-[12px]"
                  >
                    <option value="">Select Account...</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        @{a.username}
                      </option>
                    ))}
                  </select>
                )}

                <span
                  className={`ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    hk.status === "active"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : hk.status === "conflict"
                      ? "bg-red-500/15 text-red-300"
                      : "bg-white/[0.06] text-[#929292]"
                  }`}
                >
                  {hk.status === "active" && <CheckCircle2 className="w-3 h-3" />}
                  {hk.status === "conflict" && <AlertTriangle className="w-3 h-3" />}
                  {hk.status}
                </span>

                {!["hk-main", "hk-show"].includes(hk.id) && (
                  <button
                    onClick={() => onDeleteHotkey(hk.id)}
                    className="p-1.5 text-[#929292] hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {(hk.action === "focus_main" || hk.action === "focus_account") && (
                <label className="flex items-center gap-2 text-[12px] text-[#929292] pl-6 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hk.launchIfNotRunning}
                    onChange={(e) =>
                      onSaveHotkey({ ...hk, launchIfNotRunning: e.target.checked })
                    }
                    className="accent-white"
                  />
                  Automatically launch account if not currently running
                </label>
              )}

              {hk.errorMessage && (
                <p className="text-[11.5px] text-red-400 pl-6">{hk.errorMessage}</p>
              )}
            </div>
          ))}
        </div>

        {/* Add Custom Hotkey */}
        <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-2.5">
          <input
            value={newHkLabel}
            onChange={(e) => setNewHkLabel(e.target.value)}
            placeholder="Label (e.g. Focus Alt 1)"
            className="sync-input px-3 py-2 text-[12.5px] flex-1 min-w-[160px]"
          />
          <input
            value={newHkShortcut}
            onChange={(e) => setNewHkShortcut(e.target.value)}
            placeholder="F2"
            className="sync-input px-3 py-2 text-[12.5px] font-mono w-24 text-center"
          />
          <select
            value={newHkAction}
            onChange={(e) => setNewHkAction(e.target.value)}
            className="sync-input px-2.5 py-2 text-[12.5px]"
          >
            <option value="focus_account">Focus Account</option>
            <option value="focus_main">Focus Main</option>
            <option value="show_sync">Show $ync</option>
          </select>
          {newHkAction === "focus_account" && (
            <select
              value={newHkAccount}
              onChange={(e) => setNewHkAccount(e.target.value)}
              className="sync-input px-2.5 py-2 text-[12.5px]"
            >
              <option value="">Account...</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  @{a.username}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={handleAddHotkey}
            disabled={!newHkLabel.trim() || !newHkShortcut.trim()}
            className="sync-btn-primary px-4 py-2 text-[12.5px] flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Hotkey
          </button>
        </div>
      </section>

      {/* Performance */}
      <section className="sync-card p-5 space-y-4">
        <h2 className="text-[16px] font-bold text-white">Performance & Alerts</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-[12px] text-[#929292] mb-1.5">
              Monitor Refresh Rate
            </label>
            <select
              value={settings.monitorRefreshMs}
              onChange={(e) => patch({ monitorRefreshMs: Number(e.target.value) })}
              className="sync-input w-full px-3 py-2 text-[13px]"
            >
              <option value={1000}>1.0s (Fast)</option>
              <option value={1500}>1.5s (Balanced)</option>
              <option value={2500}>2.5s (Low Overhead)</option>
              <option value={5000}>5.0s (Minimal)</option>
            </select>
          </div>
          <div>
            <label className="block text-[12px] text-[#929292] mb-1.5">
              Global CPU Alert (%)
            </label>
            <input
              type="number"
              min={10}
              max={100}
              value={settings.cpuAlertThreshold}
              onChange={(e) => patch({ cpuAlertThreshold: Number(e.target.value) || 85 })}
              className="sync-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] text-[#929292] mb-1.5">
              Global RAM Alert (MB)
            </label>
            <input
              type="number"
              min={256}
              value={settings.ramAlertThresholdMb}
              onChange={(e) => patch({ ramAlertThresholdMb: Number(e.target.value) || 3072 })}
              className="sync-input w-full px-3 py-2 text-[13px]"
            />
          </div>
        </div>
        <ToggleRow
          label="Enable Resource Warnings"
          description="Show live warnings when an instance exceeds configured CPU or RAM alert thresholds"
          checked={settings.alertsEnabled}
          onChange={(v) => patch({ alertsEnabled: v })}
        />
      </section>

      {/* Storage & Backup */}
      <section className="sync-card p-5 space-y-4">
        <h2 className="text-[16px] font-bold text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-white" />
          Local Storage & Backup
        </h2>
        {storageInfo && (
          <div className="p-3.5 rounded-xl bg-[#0D0D0D] border border-white/[0.06] text-[12px] space-y-1 font-mono text-[#929292]">
            <div className="truncate">Data Dir: {storageInfo.dataDir}</div>
            <div>
              DPAPI Vault: {storageInfo.dpapiEnabled ? "Enabled" : "Unavailable"} ({storageInfo.vaultEntries} encrypted entries)
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2.5">
          <button onClick={handleExport} className="sync-btn-secondary px-4 py-2 text-[13px] flex items-center gap-2">
            <Download className="w-4 h-4" />
            Export Metadata JSON
          </button>
          <button onClick={handleImport} className="sync-btn-secondary px-4 py-2 text-[13px] flex items-center gap-2">
            <Upload className="w-4 h-4" />
            Import Metadata JSON
          </button>
        </div>
      </section>

      {/* Application */}
      <section className="sync-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-bold text-white">Application</h2>
            <p className="text-[12px] text-[#929292] mt-0.5">
              $ync v1.0.0 &middot; Native Windows Desktop Build
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => api.openExternalUrl("https://ko-fi.com/webzxz").catch(() => {})}
              className="group sync-btn-secondary px-4 py-2 text-[13px] flex items-center gap-2"
            >
              <img
                src={kofiIcon}
                alt="Ko-fi"
                className="w-4 h-4 object-contain grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100 transition-all"
              />
              Support $ync
            </button>
            <button onClick={handleCheckUpdate} className="sync-btn-secondary px-4 py-2 text-[13px]">
              Check for Updates
            </button>
            <button
              onClick={onResetSettings}
              className="px-4 py-2 rounded-[10px] text-[13px] font-semibold bg-red-600/15 border border-red-500/35 text-red-300 hover:bg-red-600/30 flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Settings
            </button>
          </div>
        </div>
        {updateMsg && (
          <p className="text-[12.5px] text-white">{updateMsg}</p>
        )}
      </section>
    </div>
  );
};

const ToggleRow: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <div className="py-3 flex items-center justify-between gap-4">
    <div>
      <div className="text-[13.5px] font-semibold text-white">{label}</div>
      <div className="text-[12px] text-[#929292]">{description}</div>
    </div>
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
        checked ? "bg-white" : "bg-[#222222]"
      }`}
    >
      <div
        className={`w-5 h-5 rounded-full shadow transition-transform ${
          checked ? "translate-x-5 bg-[#050505]" : "translate-x-0 bg-[#888888]"
        }`}
      />
    </button>
  </div>
);
