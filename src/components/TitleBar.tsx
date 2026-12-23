import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, Copy, X } from "lucide-react";

interface TitleBarProps {
  runningCount: number;
}

export const TitleBar: React.FC<TitleBarProps> = ({ runningCount }) => {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const win = getCurrentWindow();
    win.isMaximized().then(setMaximized).catch(() => {});
    const unlisten = win
      .onResized(() => {
        win.isMaximized().then(setMaximized).catch(() => {});
      })
      .catch(() => () => {});
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  const handleMinimize = () => {
    getCurrentWindow().minimize().catch(() => {});
  };

  const handleMaximize = async () => {
    const win = getCurrentWindow();
    await win.toggleMaximize().catch(() => {});
    setMaximized(await win.isMaximized().catch(() => false));
  };

  const handleClose = () => {
    getCurrentWindow().close().catch(() => {});
  };

  return (
    <header
      data-tauri-drag-region
      className="h-9 bg-[#050505]/95 border-b border-[#1A1A1A] flex items-center justify-between pl-4 pr-0 select-none shrink-0 sync-drag-region z-40"
    >
      <div className="flex items-center gap-2 pointer-events-none">
        <span className="w-4 h-4 rounded-[4px] bg-[#101010] border border-[#2C2C2C] flex items-center justify-center font-display text-[10px] font-extrabold text-white leading-none">
          $
        </span>
        <span className="text-[11px] font-semibold tracking-[0.14em] text-white/90">
          $ync
        </span>
        {runningCount > 0 && (
          <span className="ml-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/[0.06] text-[#DCDCDC]">
            <span className="w-1.5 h-1.5 rounded-full bg-white" />
            {runningCount} active
          </span>
        )}
      </div>

      <div className="flex items-center h-full sync-no-drag">
        <button
          onClick={handleMinimize}
          aria-label="Minimize"
          className="h-full w-11 flex items-center justify-center text-[#808080] hover:text-white hover:bg-[#161616] transition-colors"
        >
          <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
        <button
          onClick={handleMaximize}
          aria-label={maximized ? "Restore" : "Maximize"}
          className="h-full w-11 flex items-center justify-center text-[#808080] hover:text-white hover:bg-[#161616] transition-colors"
        >
          {maximized ? (
            <Copy className="w-3 h-3" strokeWidth={1.75} />
          ) : (
            <Square className="w-3 h-3" strokeWidth={1.75} />
          )}
        </button>
        <button
          onClick={handleClose}
          aria-label="Close"
          className="h-full w-11 flex items-center justify-center text-[#808080] hover:text-white hover:bg-red-600/85 transition-colors"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </header>
  );
};
