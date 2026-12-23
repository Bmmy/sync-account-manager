import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from "lucide-react";
import type { ToastItem } from "../types";

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({
  toasts,
  onDismiss,
}) => {
  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2.5 max-w-sm pointer-events-none">
      <AnimatePresence>
        {toasts.map((toast) => {
          const style =
            toast.type === "success"
              ? {
                  border: "border-emerald-500/35",
                  icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
                }
              : toast.type === "warning"
              ? {
                  border: "border-amber-500/35",
                  icon: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />,
                }
              : toast.type === "error"
              ? {
                  border: "border-red-500/35",
                  icon: <XCircle className="w-4 h-4 text-red-400 shrink-0" />,
                }
              : {
                  border: "border-white/25",
                  icon: <Info className="w-4 h-4 text-white shrink-0" />,
                };

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl bg-[#101010]/95 backdrop-blur-md border ${style.border} shadow-2xl`}
            >
              {style.icon}
              <span className="text-[13px] font-medium text-white flex-1 leading-snug">
                {toast.message}
              </span>
              <button
                onClick={() => onDismiss(toast.id)}
                className="text-[#929292] hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
