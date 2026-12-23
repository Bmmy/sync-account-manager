import React, { useState, useRef, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Play,
  Star,
  MoreHorizontal,
  Crown,
  Edit3,
  RefreshCw,
  Trash2,
  ExternalLink,
  Square,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
} from "lucide-react";
import type { Account, AccountTag } from "../types";

interface AccountCardProps {
  account: Account;
  tags: AccountTag[];
  compact?: boolean;
  isSelected?: boolean;
  showReorder?: boolean;
  onSelect?: () => void;
  onLaunch: (acc: Account) => void;
  onFocus: (pid: number) => void;
  onClose: (pid: number) => void;
  onToggleFavorite: (acc: Account) => void;
  onSetMain: (acc: Account) => void;
  onEdit: (acc: Account) => void;
  onRefresh: (acc: Account) => void;
  onDelete: (acc: Account) => void;
  onMoveFavorite?: (acc: Account, dir: "up" | "down") => void;
}

export const AccountCard: React.FC<AccountCardProps> = ({
  account,
  tags,
  compact = false,
  isSelected = false,
  showReorder = false,
  onSelect,
  onLaunch,
  onFocus,
  onClose,
  onToggleFavorite,
  onSetMain,
  onEdit,
  onRefresh,
  onDelete,
  onMoveFavorite,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  const accountTags = tags.filter((t) => account.tags.includes(t.id));
  const initials = (account.displayName || account.username).slice(0, 2).toUpperCase();

  return (
    <div
      onClick={onSelect}
      className={`sync-card-interactive relative flex flex-col justify-between ${
        compact ? "p-3" : "p-3.5"
      } ${isSelected ? "!border-white/40" : ""}`}
    >
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          {account.avatarUrl ? (
            <img
              src={account.avatarUrl}
              alt={account.username}
              className={`${
                compact ? "w-9 h-9" : "w-10 h-10"
              } rounded-lg object-cover bg-[#0A0A0A]`}
            />
          ) : (
            <div
              className={`${
                compact ? "w-9 h-9 text-xs" : "w-10 h-10 text-xs"
              } rounded-lg bg-[#1A1A1A] flex items-center justify-center font-semibold text-white`}
            >
              {initials}
            </div>
          )}
          <span
            title={account.isRunning ? `Running (PID ${account.activePid})` : "Offline"}
            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#101010] ${
              account.isRunning ? "bg-white" : "bg-[#4A4A4A]"
            }`}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-[13.5px] font-semibold text-white truncate">
              {account.displayName}
            </h3>
            {account.hasAuthCookie && (
              <span title="Authenticated session stored in DPAPI" className="text-[#CCCCCC] shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
              </span>
            )}
            {account.isMain && (
              <span title="Main Account" className="text-white shrink-0">
                <Crown className="w-3 h-3" strokeWidth={1.75} />
              </span>
            )}
          </div>
          <p className="text-[11.5px] text-[#929292] truncate">
            @{account.username}
            {account.isRunning && account.activePid ? (
              <span className="text-white/80 ml-1.5 font-mono">
                · {account.activePid}
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          {showReorder && onMoveFavorite && (
            <>
              <button
                onClick={() => onMoveFavorite(account, "up")}
                title="Move up"
                className="p-1 rounded-md text-[#707070] hover:text-white hover:bg-[#202020]"
              >
                <ArrowUp className="w-3 h-3" strokeWidth={1.75} />
              </button>
              <button
                onClick={() => onMoveFavorite(account, "down")}
                title="Move down"
                className="p-1 rounded-md text-[#707070] hover:text-white hover:bg-[#202020]"
              >
                <ArrowDown className="w-3 h-3" strokeWidth={1.75} />
              </button>
            </>
          )}
          <button
            onClick={() => onToggleFavorite(account)}
            title={account.isFavorite ? "Unfavourite" : "Favourite"}
            className={`p-1.5 rounded-md transition-colors ${
              account.isFavorite
                ? "text-white"
                : "text-[#666666] hover:text-white hover:bg-[#202020]"
            }`}
          >
            <Star
              className="w-3.5 h-3.5"
              strokeWidth={1.75}
              fill={account.isFavorite ? "currentColor" : "none"}
            />
          </button>

          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="p-1.5 rounded-md text-[#666666] hover:text-white hover:bg-[#202020] transition-colors"
              title="More options"
            >
              <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.97 }}
                  transition={{ duration: 0.12 }}
                  className="absolute right-0 top-7 w-40 rounded-lg bg-[#141414] border border-[#262626] shadow-2xl py-1 z-30"
                >
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit(account);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] font-medium text-[#E4E4E4] hover:bg-[#202020] flex items-center gap-2"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#929292]" strokeWidth={1.75} />
                    Edit
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      onRefresh(account);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] font-medium text-[#E4E4E4] hover:bg-[#202020] flex items-center gap-2"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#929292]" strokeWidth={1.75} />
                    Refresh
                  </button>
                  {!account.isMain && (
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        onSetMain(account);
                      }}
                      className="w-full px-3 py-1.5 text-left text-[12px] font-medium text-[#E4E4E4] hover:bg-[#202020] flex items-center gap-2"
                    >
                      <Crown className="w-3.5 h-3.5 text-[#929292]" strokeWidth={1.75} />
                      Set as Main
                    </button>
                  )}
                  <div className="my-1 border-t border-[#222222]" />
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete(account);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] font-medium text-red-400 hover:bg-red-500/10 flex items-center gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    Remove
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {accountTags.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {accountTags.slice(0, 4).map((tag) => (
            <span
              key={tag.id}
              className="px-1.5 py-0.5 rounded text-[10px] font-medium text-[#BDBDBD] bg-[#181818] border border-[#242424]"
            >
              {tag.name}
            </span>
          ))}
        </div>
      )}

      <div
        className="mt-3 flex items-center gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        {account.isRunning && account.activePid ? (
          <>
            <button
              onClick={() => onFocus(account.activePid!)}
              className="sync-btn-primary flex-1 py-1.5 px-3 text-[12px] flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
              Focus
            </button>
            <button
              onClick={() => onClose(account.activePid!)}
              title="Close instance"
              className="sync-btn-secondary py-1.5 px-2.5 text-[#C8C8C8] hover:text-red-300"
            >
              <Square className="w-3 h-3 fill-current" strokeWidth={1.75} />
            </button>
          </>
        ) : (
          <button
            onClick={() => onLaunch(account)}
            className="sync-btn-secondary w-full py-1.5 px-3 text-[12px] flex items-center justify-center gap-1.5 hover:!bg-white hover:!border-white hover:!text-[#050505]"
          >
            <Play className="w-3 h-3 fill-current" strokeWidth={1.75} />
            Launch
          </button>
        )}
      </div>
    </div>
  );
};
