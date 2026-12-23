import React from "react";
import { motion } from "framer-motion";
import { AlertTriangle } from "lucide-react";

interface ConfirmModalProps {
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  title,
  description,
  confirmLabel = "Confirm",
  danger = true,
  onConfirm,
  onCancel,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="w-full max-w-md bg-[#101010] border border-white/[0.08] rounded-2xl p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              danger
                ? "bg-red-500/15 text-red-400"
                : "bg-white/10 text-white"
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-[16px] font-bold text-white">{title}</h3>
            <p className="mt-1.5 text-[13px] text-[#929292] leading-relaxed">
              {description}
            </p>
          </div>
        </div>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button onClick={onCancel} className="sync-btn-secondary px-4 py-2 text-sm">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className={
              danger
                ? "px-4 py-2 rounded-[10px] text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors"
                : "sync-btn-primary px-4 py-2 text-sm"
            }
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
