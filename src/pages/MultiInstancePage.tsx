import React, { useEffect, useState } from "react";
import {
  Play,
  Square,
  ExternalLink,
  RefreshCw,
  Layers,
  AlertTriangle,
  Power,
  CheckSquare,
  ShieldCheck,
  Terminal,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import type {
  Account,
  AccountGroup,
  DiagnosticLogResponse,
  MultiInstanceStatus,
  RobloxInstanceInfo,
} from "../types";

interface MultiInstancePageProps {
  accounts: Account[];
  groups: AccountGroup[];
  instances: RobloxInstanceInfo[];
  onRefresh: () => void;
  onLaunchMultiple: (accountIds: string[]) => void;
  onFocusInstance: (pid: number) => void;
  onCloseInstance: (pid: number) => void;
  onForceCloseInstance: (pid: number) => void;
  onCloseAll: () => void;
  onAssignPid: (pid: number, accountId: string | null) => void;
}

function formatUptime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export const MultiInstancePage: React.FC<MultiInstancePageProps> = ({
  accounts,
  groups,
  instances,
  onRefresh,
  onLaunchMultiple,
  onFocusInstance,
  onCloseInstance,
  onForceCloseInstance,
  onCloseAll,
  onAssignPid,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [miStatus, setMiStatus] = useState<MultiInstanceStatus | null>(null);
  const [diag, setDiag] = useState<DiagnosticLogResponse | null>(null);
  const [showDiag, setShowDiag] = useState(false);

  const loadDiagnostics = () => {
    api.getMultiInstanceStatus().then(setMiStatus).catch(() => {});
    api.getDiagnosticLogs().then(setDiag).catch(() => {});
  };

  useEffect(() => {
    loadDiagnostics();
    const timer = window.setInterval(loadDiagnostics, 3000);
    return () => window.clearInterval(timer);
  }, []);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleToggleMulti = async () => {
    if (!miStatus) return;
    const updated = await api.setMultiInstanceEnabled(!miStatus.enabled);
    setMiStatus(updated);
    loadDiagnostics();
  };

  const handleReclaim = async () => {
    const updated = await api.reclaimMultiInstanceLock();
    setMiStatus(updated);
    loadDiagnostics();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-extrabold text-white tracking-tight">
            Multi-Instance Manager
          </h1>
          <p className="text-[13.5px] text-[#929292] mt-0.5">
            Track active Roblox clients, identify accounts, switch windows, and launch batches.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onRefresh}
            className="sync-btn-secondary px-3.5 py-2.5 text-[13px] flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <button
            onClick={onCloseAll}
            disabled={instances.length === 0}
            className="px-4 py-2.5 rounded-[10px] text-[13px] font-semibold bg-red-600/20 border border-red-500/35 text-red-300 hover:bg-red-600/35 disabled:opacity-40 flex items-center gap-2 transition-colors"
          >
            <Power className="w-4 h-4" />
            Close All ({instances.length})
          </button>
        </div>
      </div>

      {/* Multi-Instance Singleton Lock Status */}
      {miStatus && (
        <div
          className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4 ${
            miStatus.status === "active"
              ? "bg-emerald-500/[0.06] border-emerald-500/25"
              : miStatus.status === "blocked"
              ? "bg-amber-500/[0.08] border-amber-500/35"
              : "bg-[#101010] border-white/[0.06]"
          }`}
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <ShieldCheck
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                miStatus.status === "active"
                  ? "text-emerald-400"
                  : miStatus.status === "blocked"
                  ? "text-amber-400"
                  : "text-[#707070]"
              }`}
            />
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-white">
                Multi-Instance Lock:{" "}
                <span
                  className={
                    miStatus.status === "active"
                      ? "text-emerald-400"
                      : miStatus.status === "blocked"
                      ? "text-amber-300"
                      : "text-[#929292]"
                  }
                >
                  {miStatus.status === "active"
                    ? "Active"
                    : miStatus.status === "blocked"
                    ? "Blocked"
                    : "Disabled"}
                </span>
              </div>
              <p className="text-[12px] text-[#929292] mt-0.5">
                {miStatus.message}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {miStatus.status === "blocked" && (
              <button
                onClick={handleReclaim}
                className="sync-btn-primary px-3 py-1.5 text-[12px]"
              >
                Reclaim Lock
              </button>
            )}
            <button
              onClick={handleToggleMulti}
              className="sync-btn-secondary px-3 py-1.5 text-[12px]"
            >
              {miStatus.enabled ? "Disable" : "Enable"}
            </button>
            <button
              onClick={() => setShowDiag((v) => !v)}
              className="sync-btn-secondary px-3 py-1.5 text-[12px] flex items-center gap-1.5"
            >
              <Terminal className="w-3.5 h-3.5" />
              Diagnostics
            </button>
          </div>
        </div>
      )}

      {/* Diagnostic Log Viewer */}
      {showDiag && diag && (
        <div className="sync-card overflow-hidden">
          <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-white">
                Launch & Multi-Instance Diagnostics
              </div>
              <div className="text-[11px] font-mono text-[#707070] truncate">
                {diag.logFile}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={loadDiagnostics}
                className="sync-btn-secondary px-2.5 py-1 text-[11.5px]"
              >
                Refresh
              </button>
              <button
                onClick={async () => {
                  await api.clearDiagnosticLogs();
                  loadDiagnostics();
                }}
                className="sync-btn-secondary px-2.5 py-1 text-[11.5px] flex items-center gap-1 text-red-300"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            </div>
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-white/[0.04] font-mono text-[11.5px] bg-[#0A0A0A]">
            {diag.entries.length === 0 ? (
              <div className="p-4 text-[#707070]">No diagnostic events yet.</div>
            ) : (
              diag.entries.map((entry, idx) => (
                <div key={idx} className="px-4 py-2 flex items-start gap-2.5">
                  <span
                    className={`uppercase text-[10px] font-bold shrink-0 mt-0.5 ${
                      entry.level === "error"
                        ? "text-red-400"
                        : entry.level === "warning"
                        ? "text-amber-400"
                        : entry.level === "success"
                        ? "text-emerald-400"
                        : "text-white"
                    }`}
                  >
                    {entry.event}
                  </span>
                  <span className="text-[#D4D4DC] flex-1 break-words">
                    {entry.account ? `[@${entry.account}] ` : ""}
                    {entry.detail}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Active Roblox Instances */}
      <div className="sync-card overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-white" />
            Active Roblox Processes ({instances.length})
          </h2>
          <span className="text-[12px] text-[#929292]">
            Managed & externally launched processes detected live
          </span>
        </div>

        {instances.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-[14px] font-semibold text-white">
              No Roblox instances running
            </p>
            <p className="text-[12.5px] text-[#929292] mt-1">
              Launch an account below or start Roblox normally ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â $ync will detect it automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {instances.map((inst) => (
              <div
                key={inst.pid}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-[220px]">
                  {inst.avatarUrl ? (
                    <img
                      src={inst.avatarUrl}
                      alt={inst.accountUsername ?? "Roblox"}
                      className="w-11 h-11 rounded-xl object-cover border border-white/[0.08]"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-[#0D0D0D] border border-white/[0.08] flex items-center justify-center text-xs font-bold text-[#929292]">
                      RBX
                    </div>
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-bold text-white">
                        {inst.accountDisplayName ?? inst.accountUsername ?? "External Instance"}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          inst.isManaged
                            ? "bg-white/[0.12] text-white"
                            : "bg-white/[0.08] text-[#929292]"
                        }`}
                      >
                        {inst.isManaged ? "Managed" : "External"}
                      </span>
                    </div>
                    <div className="text-[11.5px] text-[#929292] font-mono mt-0.5">
                      PID {inst.pid}
                      {inst.accountUserId ? ` Ãƒâ€šÃ‚Â· ID ${inst.accountUserId}` : ""}
                      {inst.hwnd ? ` Ãƒâ€šÃ‚Â· HWND ${inst.hwnd}` : ""}
                      {` Ãƒâ€šÃ‚Â· ${inst.windowStatus} Ãƒâ€šÃ‚Â· ${formatUptime(inst.uptimeSeconds)}`}
                    </div>
                  </div>
                </div>

                {/* Assign account dropdown */}
                <div className="flex items-center gap-2">
                  <span className="text-[11.5px] text-[#929292]">Link Account:</span>
                  <select
                    value={inst.accountId ?? ""}
                    onChange={(e) => onAssignPid(inst.pid, e.target.value || null)}
                    className="sync-input px-2.5 py-1.5 text-[12px]"
                  >
                    <option value="">Unassigned</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        @{a.username}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Quick metrics */}
                <div className="flex items-center gap-4 text-[12.5px] font-mono">
                  <span className="text-[#C4C4D0]">CPU {inst.cpuPercent.toFixed(1)}%</span>
                  <span className="text-[#C4C4D0]">{Math.round(inst.memoryMb)} MB</span>
                </div>

                {/* Controls */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onFocusInstance(inst.pid)}
                    disabled={!inst.hasWindow}
                    className="sync-btn-primary px-3 py-1.5 text-[12px] flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Switch
                  </button>
                  <button
                    onClick={() => onCloseInstance(inst.pid)}
                    className="sync-btn-secondary px-3 py-1.5 text-[12px] flex items-center gap-1.5"
                  >
                    <Square className="w-3 h-3" />
                    Close
                  </button>
                  <button
                    onClick={() => onForceCloseInstance(inst.pid)}
                    title="Force close process"
                    className="p-1.5 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 border border-red-500/30 transition-colors"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Batch Launcher */}
      <div className="sync-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15.5px] font-bold text-white flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-white" />
              Batch Launch Accounts
            </h2>
            <p className="text-[12px] text-[#929292] mt-0.5">
              Select multiple accounts or launch an entire group sequentially.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {groups.map((grp) => (
              <button
                key={grp.id}
                onClick={() => onLaunchMultiple(grp.accountIds)}
                disabled={grp.accountIds.length === 0}
                className="sync-btn-secondary px-3 py-1.5 text-[12px]"
              >
                Launch {grp.name} ({grp.accountIds.length})
              </button>
            ))}
            <button
              onClick={() => onLaunchMultiple(selectedIds)}
              disabled={selectedIds.length === 0}
              className="sync-btn-primary px-4 py-2 text-[12.5px] flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Launch Selected ({selectedIds.length})
            </button>
          </div>
        </div>

        {accounts.length === 0 ? (
          <p className="text-[13px] text-[#929292]">Add accounts first to use batch launching.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {accounts.map((acc) => {
              const checked = selectedIds.includes(acc.id);
              return (
                <button
                  key={acc.id}
                  onClick={() => toggleSelect(acc.id)}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                    checked
                      ? "bg-white/10 border-white/40 text-white"
                      : "bg-[#0D0D0D] border-white/[0.06] text-[#C4C4D0] hover:border-white/20"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    readOnly
                    className="accent-white pointer-events-none"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-white truncate">
                      {acc.displayName}
                    </div>
                    <div className="text-[11px] text-[#929292] truncate">
                      @{acc.username}
                    </div>
                  </div>
                  {acc.isRunning && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
