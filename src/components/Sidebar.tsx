import React from "react";
import {
  Home,
  Users,
  Layers,
  FolderKanban,
  Activity,
  Gamepad2,
  History,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { SyncLogo } from "./SyncLogo";
import { api } from "../api";
import kofiIcon from "../assets/kofi.png";
import type { PageId } from "../types";

interface SidebarProps {
  activePage: PageId;
  onSelectPage: (page: PageId) => void;
  accountCount: number;
  runningCount: number;
  windowsUsername: string;
  avatarUrl?: string | null;
}

const NAV_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: LucideIcon;
}> = [
  { id: "overview", label: "Home", icon: Home },
  { id: "accounts", label: "Accounts", icon: Users },
  { id: "multi-instance", label: "Instances", icon: Layers },
  { id: "groups", label: "Groups", icon: FolderKanban },
  { id: "process-monitor", label: "Monitor", icon: Activity },
  { id: "input-control", label: "Input Control", icon: Gamepad2 },
  { id: "activity", label: "Activity", icon: History },
  { id: "settings", label: "Settings", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onSelectPage,
  accountCount,
  runningCount,
  windowsUsername,
  avatarUrl,
}) => {
  const initial = (windowsUsername || "U").trim().charAt(0).toUpperCase();
  return (
    <aside className="relative z-10 w-[216px] shrink-0 bg-[#0A0A0A]/92 border-r border-[#1A1A1A] flex flex-col justify-between py-4 px-2.5 select-none">
      <div>
        <div className="flex items-center gap-2.5 px-2 mb-6">
          <SyncLogo size={30} />
          <span className="font-display text-[16px] font-bold tracking-[0.06em] text-white">
            $ync
          </span>
        </div>

        <nav className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectPage(item.id)}
                className={`group w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors relative ${
                  active
                    ? "bg-[#161616] text-white"
                    : "text-[#929292] hover:text-white hover:bg-[#121212]"
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-white" />
                )}
                <span className="flex items-center gap-2.5">
                  <Icon
                    strokeWidth={1.75}
                    className={`w-[15px] h-[15px] transition-colors ${
                      active
                        ? "text-white"
                        : "text-[#6E6E6E] group-hover:text-white"
                    }`}
                  />
                  <span>{item.label}</span>
                </span>

                {item.id === "accounts" && accountCount > 0 && (
                  <span className="text-[11px] font-mono text-[#6E6E6E]">
                    {accountCount}
                  </span>
                )}
                {item.id === "multi-instance" && runningCount > 0 && (
                  <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-white text-[#050505]">
                    {runningCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2.5">
        <button
          onClick={() => api.openExternalUrl("https://ko-fi.com/webzxz").catch(() => {})}
          className="group w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-[#101010] border border-[#202020] hover:bg-[#181818] hover:border-[#323232] text-[#929292] hover:text-white transition-all text-[12.5px] font-medium"
        >
          <img
            src={kofiIcon}
            alt="Ko-fi"
            className="w-4 h-4 object-contain grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100 transition-all shrink-0"
          />
          <span>Support $ync</span>
        </button>

        <div className="px-2 pt-3 border-t border-[#1A1A1A] flex items-center gap-2.5 min-w-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={windowsUsername}
              className="w-7 h-7 rounded-full object-cover bg-[#181818] border border-[#2A2A2A] shrink-0"
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-[#181818] border border-[#2A2A2A] flex items-center justify-center text-[11px] font-semibold text-white shrink-0">
              {initial}
            </div>
          )}
          <span className="text-[12.5px] font-medium text-white truncate">
            {windowsUsername}
          </span>
        </div>
      </div>
    </aside>
  );
};
