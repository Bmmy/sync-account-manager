import React, { useMemo, useState } from "react";
import {
  Plus,
  Search,
  Play,
  ExternalLink,
  Star,
  Clock,
  Layers,
  X,
} from "lucide-react";
import type { Account, DashboardStats, PageId, RobloxInstanceInfo } from "../types";

interface OverviewPageProps {
  windowsUsername: string;
  stats: DashboardStats | null;
  accounts: Account[];
  instances: RobloxInstanceInfo[];
  onNavigate: (page: PageId) => void;
  onAddAccount: () => void;
  onLaunchAccount: (acc: Account) => void;
  onLaunchFavorites: () => void;
  onFocusInstance: (pid: number) => void;
}

function formatTimeAgo(iso: string | null): string {
  if (!iso) return "Never";
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  windowsUsername,
  stats,
  accounts,
  instances,
  onNavigate,
  onAddAccount,
  onLaunchAccount,
  onLaunchFavorites,
  onFocusInstance,
}) => {
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.username.toLowerCase().includes(q) ||
        a.displayName.toLowerCase().includes(q) ||
        String(a.userId ?? "").includes(q)
    );
  }, [accounts, q]);

  const favorites = useMemo(
    () =>
      matches
        .filter((a) => a.isFavorite)
        .sort((a, b) => a.favoriteOrder - b.favoriteOrder),
    [matches]
  );

  const recent = useMemo(
    () =>
      [...matches]
        .filter((a) => a.lastLaunchedAt || q)
        .sort((a, b) => {
          if (!a.lastLaunchedAt && !b.lastLaunchedAt) return 0;
          if (!a.lastLaunchedAt) return 1;
          if (!b.lastLaunchedAt) return -1;
          return (
            new Date(b.lastLaunchedAt).getTime() -
            new Date(a.lastLaunchedAt).getTime()
          );
        })
        .slice(0, 6),
    [matches, q]
  );

  return (
    <div className="space-y-8 max-w-5xl">
      {/* Top Bar: Welcome + Status + Search */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-display text-[28px] font-bold text-white tracking-tight leading-tight">
                Welcome back
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#121212] border border-[#242424] text-[#BDBDBD]">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    instances.length > 0 ? "bg-white" : "bg-[#707070]"
                  }`}
                />
                {instances.length > 0
                  ? `${instances.length} running`
                  : "Ready"}
              </span>
            </div>
            <p className="text-[14px] text-[#929292] mt-0.5 font-medium">
              {windowsUsername}
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1">
            {favorites.length > 0 && (
              <button
                onClick={onLaunchFavorites}
                className="sync-btn-secondary px-3 py-1.5 text-[12.5px] flex items-center gap-1.5"
              >
                <Star className="w-3.5 h-3.5 text-white" strokeWidth={1.75} />
                Launch Favourites
              </button>
            )}
            <button
              onClick={onAddAccount}
              className="sync-btn-primary px-3.5 py-1.5 text-[12.5px] flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              Add Account
            </button>
          </div>
        </div>

        {/* Clean inline search + minimal 3-metric bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-3.5 h-3.5 text-[#707070] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search accounts..."
              className="sync-input w-full pl-9 pr-8 py-2 text-[13px]"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#707070] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center divide-x divide-white/[0.08] text-[12.5px]">
            <div className="pr-5">
              <span className="text-[#707070] mr-2">Accounts</span>
              <span className="font-semibold text-white tabular-nums">
                {stats?.totalAccounts ?? accounts.length}
              </span>
            </div>
            <div className="px-5">
              <span className="text-[#707070] mr-2">Running</span>
              <span className="font-semibold text-white tabular-nums">
                {stats?.runningAccounts ?? 0}
              </span>
            </div>
            <div className="pl-5">
              <span className="text-[#707070] mr-2">RAM</span>
              <span className="font-semibold text-white tabular-nums">
                {Math.round(stats?.combinedRamMb ?? 0)} MB
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle hairline divider */}
      <div className="border-t border-white/[0.06]" />

      {/* Empty state if no accounts */}
      {accounts.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-[15px] font-semibold text-white">No accounts added yet</p>
          <p className="text-[13px] text-[#737373] mt-1">
            Sign in or import a Roblox account to get started.
          </p>
          <button
            onClick={onAddAccount}
            className="sync-btn-primary mt-5 px-4 py-2 text-[13px] inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Account
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Favourite Accounts */}
          {favorites.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#929292] flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-400" fill="currentColor" />
                  Favourites
                </h2>
                <button
                  onClick={() => onNavigate("accounts")}
                  className="text-[12px] text-[#929292] hover:text-white transition-colors"
                >
                  All accounts
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {favorites.slice(0, 6).map((acc) => (
                  <MiniAccountRow
                    key={acc.id}
                    account={acc}
                    onLaunch={onLaunchAccount}
                    onFocus={onFocusInstance}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Running Roblox Instances */}
          {instances.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#929292] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-white" />
                  Running Instances ({instances.length})
                </h2>
                <button
                  onClick={() => onNavigate("multi-instance")}
                  className="text-[12px] text-[#929292] hover:text-white transition-colors"
                >
                  Manage
                </button>
              </div>
              <div className="divide-y divide-white/[0.05] rounded-xl bg-[#101010] border border-white/[0.06] overflow-hidden">
                {instances.map((inst) => (
                  <div
                    key={inst.pid}
                    className="px-4 py-2.5 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {inst.avatarUrl ? (
                        <img
                          src={inst.avatarUrl}
                          alt=""
                          className="w-8 h-8 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-white/[0.05] flex items-center justify-center text-[10px] font-semibold text-[#929292]">
                          RBX
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-white truncate">
                          {inst.accountDisplayName ?? inst.accountUsername ?? "External Roblox"}
                        </div>
                        <div className="text-[11px] font-mono text-[#707070]">
                          PID {inst.pid} Â· {inst.cpuPercent.toFixed(1)}% Â· {Math.round(inst.memoryMb)} MB
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => onFocusInstance(inst.pid)}
                      disabled={!inst.hasWindow}
                      className="sync-btn-secondary px-3 py-1 text-[12px] flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Focus
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recently Used */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#929292] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#929292]" />
                {q ? "Search Results" : "Recently Used"}
              </h2>
            </div>
            {recent.length === 0 ? (
              <p className="text-[13px] text-[#707070] py-4">
                No recently launched accounts yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {recent.map((acc) => (
                  <MiniAccountRow
                    key={acc.id}
                    account={acc}
                    subtitle={formatTimeAgo(acc.lastLaunchedAt)}
                    onLaunch={onLaunchAccount}
                    onFocus={onFocusInstance}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

const MiniAccountRow: React.FC<{
  account: Account;
  subtitle?: string;
  onLaunch: (acc: Account) => void;
  onFocus: (pid: number) => void;
}> = ({ account, subtitle, onLaunch, onFocus }) => {
  return (
    <div className="sync-card-interactive p-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="relative shrink-0">
          {account.avatarUrl ? (
            <img
              src={account.avatarUrl}
              alt={account.username}
              className="w-9 h-9 rounded-lg object-cover bg-[#0A0A0A]"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-white/[0.05] flex items-center justify-center text-[11px] font-semibold text-white">
              {account.username.slice(0, 2).toUpperCase()}
            </div>
          )}
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#101010] ${
              account.isRunning ? "bg-emerald-400" : "bg-[#4A4A57]"
            }`}
          />
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-white truncate">
            {account.displayName}
          </div>
          <div className="text-[11px] text-[#707070] truncate">
            {subtitle ?? `@${account.username}`}
          </div>
        </div>
      </div>

      {account.isRunning && account.activePid ? (
        <button
          onClick={() => onFocus(account.activePid!)}
          className="sync-btn-primary px-2.5 py-1.5 text-[11.5px] shrink-0"
        >
          Focus
        </button>
      ) : (
        <button
          onClick={() => onLaunch(account)}
          title={`Launch @${account.username}`}
          className="sync-btn-secondary p-2 shrink-0 hover:!bg-white hover:!border-white hover:!text-white"
        >
          <Play className="w-3 h-3 fill-current" />
        </button>
      )}
    </div>
  );
};
