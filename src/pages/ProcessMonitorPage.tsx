import React from "react";
import {
  Activity,
  Cpu,
  HardDrive,
  RefreshCw,
  AlertTriangle,
  Info,
  ExternalLink,
} from "lucide-react";
import type { DashboardStats, RobloxInstanceInfo } from "../types";

interface ProcessMonitorPageProps {
  instances: RobloxInstanceInfo[];
  stats: DashboardStats | null;
  refreshMs: number;
  onRefresh: () => void;
  onFocusInstance: (pid: number) => void;
  onSetPriority: (pid: number, priority: string) => void;
}

function formatUptime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const ProcessMonitorPage: React.FC<ProcessMonitorPageProps> = ({
  instances,
  stats,
  refreshMs,
  onRefresh,
  onFocusInstance,
  onSetPriority,
}) => {
  const warnings = instances.filter((i) => i.warningMessage);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-extrabold text-white tracking-tight">
            Live Process Monitor
          </h1>
          <p className="text-[13.5px] text-[#929292] mt-0.5">
            Real-time Windows telemetry updating every {(refreshMs / 1000).toFixed(1)}s.
          </p>
        </div>
        <button
          onClick={onRefresh}
          className="sync-btn-secondary px-4 py-2.5 text-[13px] flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          Poll Now
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="sync-card p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11.5px] uppercase font-semibold tracking-wider text-[#929292]">
              Active Processes
            </div>
            <div className="text-[22px] font-extrabold text-white tabular-nums">
              {instances.length}
            </div>
          </div>
        </div>

        <div className="sync-card p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11.5px] uppercase font-semibold tracking-wider text-[#929292]">
              Combined CPU
            </div>
            <div className="text-[22px] font-extrabold text-white tabular-nums">
              {(stats?.combinedCpuPercent ?? 0).toFixed(1)}%
            </div>
          </div>
        </div>

        <div className="sync-card p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11.5px] uppercase font-semibold tracking-wider text-[#929292]">
              Combined RAM
            </div>
            <div className="text-[22px] font-extrabold text-white tabular-nums">
              {Math.round(stats?.combinedRamMb ?? 0)} MB
            </div>
          </div>
        </div>
      </div>

      {/* Warnings Banner */}
      {warnings.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="text-[13.5px] font-bold text-amber-300">
              Resource Alert ({warnings.length})
            </div>
            {warnings.map((w) => (
              <div key={w.pid} className="text-[12.5px] text-amber-200/90">
                PID {w.pid} ({w.accountUsername ?? "External"}): {w.warningMessage}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="sync-card overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[780px]">
          <thead>
            <tr className="border-b border-white/[0.06] text-[11px] font-bold uppercase tracking-wider text-[#929292]">
              <th className="py-3.5 px-5">Account / Process</th>
              <th className="py-3.5 px-3">PID</th>
              <th className="py-3.5 px-3">CPU</th>
              <th className="py-3.5 px-3">RAM</th>
              <th className="py-3.5 px-3">Uptime</th>
              <th className="py-3.5 px-3">Window</th>
              <th className="py-3.5 px-3">Priority</th>
              <th className="py-3.5 px-5 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05] text-[13px]">
            {instances.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#929292]">
                  No active Roblox processes detected. Launch an account to begin live monitoring.
                </td>
              </tr>
            ) : (
              instances.map((inst) => (
                <tr key={inst.pid} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3.5 px-5">
                    <div className="flex items-center gap-3">
                      {inst.avatarUrl ? (
                        <img
                          src={inst.avatarUrl}
                          alt=""
                          className="w-8 h-8 rounded-lg object-cover border border-white/[0.08]"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-[#0D0D0D] border border-white/[0.08] flex items-center justify-center text-[10px] font-bold text-[#929292]">
                          RBX
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-white">
                          {inst.accountUsername ? `@${inst.accountUsername}` : inst.name}
                        </div>
                        <div className="text-[11px] text-[#737373] truncate max-w-[180px]">
                          {inst.windowTitle}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 font-mono text-[#C4C4D0]">{inst.pid}</td>
                  <td className="py-3.5 px-3 font-mono text-white">
                    {inst.cpuPercent.toFixed(1)}%
                  </td>
                  <td className="py-3.5 px-3 font-mono text-white">
                    {inst.memoryMb.toFixed(0)} MB
                  </td>
                  <td className="py-3.5 px-3 font-mono text-[#929292]">
                    {formatUptime(inst.uptimeSeconds)}
                  </td>
                  <td className="py-3.5 px-3">
                    <button
                      onClick={() => onFocusInstance(inst.pid)}
                      disabled={!inst.hasWindow}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-white hover:text-white disabled:text-[#737373]"
                    >
                      {inst.windowStatus}
                      {inst.hasWindow && <ExternalLink className="w-3 h-3" />}
                    </button>
                  </td>
                  <td className="py-3.5 px-3">
                    <select
                      value={inst.priority}
                      onChange={(e) => onSetPriority(inst.pid, e.target.value)}
                      className="sync-input px-2 py-1 text-[11.5px]"
                    >
                      <option value="below_normal">Below Normal</option>
                      <option value="normal">Normal</option>
                      <option value="above_normal">Above Normal</option>
                      <option value="high">High</option>
                    </select>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <span
                      title={inst.warningMessage ?? undefined}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                        inst.status === "Warning"
                          ? "bg-amber-500/15 text-amber-300"
                          : inst.status === "Starting"
                          ? "bg-white/10 text-white"
                          : "bg-emerald-500/15 text-emerald-300"
                      }`}
                    >
                      {inst.status === "Warning" && <AlertTriangle className="w-3 h-3" />}
                      {inst.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Transparent Windows limitation note */}
      <div className="p-4 rounded-xl bg-[#0D0D0D] border border-white/[0.06] flex items-start gap-3 text-[12px] text-[#929292] leading-relaxed">
        <Info className="w-4 h-4 text-white shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-white">Windows Monitoring Transparency:</span>{" "}
          CPU usage, RAM usage, uptime, and window state are read directly from Windows via
          process inspection. Priority changes apply Windows <code className="text-white">SetPriorityClass</code>.
          CPU% targets and memory budgets generate warnings only Ã¢â‚¬â€ $ync never forcibly throttles,
          suspends, or terminates a Roblox process without your explicit action.
        </div>
      </div>
    </div>
  );
};
