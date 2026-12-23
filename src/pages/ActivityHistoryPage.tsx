import React, { useState } from "react";
import { History, Trash2, CheckCircle2, Info, AlertTriangle, XCircle } from "lucide-react";
import type { ActivityEntry } from "../types";

interface ActivityHistoryPageProps {
  activity: ActivityEntry[];
  onClear: () => void;
}

export const ActivityHistoryPage: React.FC<ActivityHistoryPageProps> = ({
  activity,
  onClear,
}) => {
  const [category, setCategory] = useState("all");

  const filtered =
    category === "all"
      ? activity
      : activity.filter((a) => a.category === category);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-extrabold text-white tracking-tight">
            Activity History
          </h1>
          <p className="text-[13.5px] text-[#929292] mt-0.5">
            Local event log for launches, account changes, hotkeys, and input actions.
          </p>
        </div>
        <button
          onClick={onClear}
          disabled={activity.length === 0}
          className="sync-btn-secondary px-4 py-2.5 text-[13px] flex items-center gap-2"
        >
          <Trash2 className="w-4 h-4" />
          Clear History
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {["all", "account", "instance", "group", "hotkey", "input", "system"].map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`px-3.5 py-1.5 rounded-lg text-[12px] font-semibold capitalize border transition-colors ${
              category === c
                ? "bg-white/[0.12] border-white/30 text-white"
                : "bg-[#0D0D0D] border-white/[0.06] text-[#929292] hover:text-white"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="sync-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <History className="w-8 h-8 mx-auto text-[#737373] mb-3" />
            <p className="text-[14px] text-[#929292]">No activity entries found.</p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {filtered.map((item) => {
              const Icon =
                item.level === "success"
                  ? CheckCircle2
                  : item.level === "warning"
                  ? AlertTriangle
                  : item.level === "error"
                  ? XCircle
                  : Info;
              const iconColor =
                item.level === "success"
                  ? "text-emerald-400"
                  : item.level === "warning"
                  ? "text-amber-400"
                  : item.level === "error"
                  ? "text-red-400"
                  : "text-white";

              return (
                <div
                  key={item.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.02]"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[13.5px] font-semibold text-white">
                          {item.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white/[0.05] text-[10px] font-semibold uppercase tracking-wider text-[#929292]">
                          {item.category}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[#929292] mt-0.5 break-words">
                        {item.details}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11.5px] font-mono text-[#737373] shrink-0">
                    {new Date(item.timestamp).toLocaleString()}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
