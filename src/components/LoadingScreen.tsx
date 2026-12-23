import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { SyncLogo } from "./SyncLogo";

interface LoadingScreenProps {
  ready: boolean;
  onComplete: () => void;
}

const BRAND_LETTERS = ["$", "y", "n", "c"];
const MESSAGES = [
  "Initializing environment...",
  "Loading accounts...",
  "Preparing instances...",
  "Checking system status...",
  "Ready",
];

const TARGET_DURATION_MS = 5200;
const HARD_MAX_MS = 7000; // Strictly under 8 seconds MAX

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  ready,
  onComplete,
}) => {
  const [progress, setProgress] = useState(0);
  const [msgIndex, setMsgIndex] = useState(0);
  const [exiting, setExiting] = useState(false);

  const startRef = useRef<number>(Date.now());
  const readyRef = useRef<boolean>(ready);
  const onCompleteRef = useRef(onComplete);
  const completedRef = useRef<boolean>(false);

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      setProgress(100);
      setMsgIndex(MESSAGES.length - 1);
      setExiting(true);
      window.setTimeout(() => {
        onCompleteRef.current();
      }, 340);
    };

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - startRef.current;
      const ratio = Math.min(elapsed / TARGET_DURATION_MS, 1);
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      const rawPct = readyRef.current ? eased * 100 : Math.min(eased * 95, 95);

      setProgress(rawPct);

      const nextIdx = Math.min(
        MESSAGES.length - 1,
        Math.floor((rawPct / 100) * MESSAGES.length)
      );
      setMsgIndex((prev) => (prev === nextIdx ? prev : nextIdx));

      if (elapsed >= TARGET_DURATION_MS && (readyRef.current || elapsed >= HARD_MAX_MS)) {
        window.clearInterval(timer);
        finish();
      }
    }, 35);

    const hardCap = window.setTimeout(() => {
      window.clearInterval(timer);
      finish();
    }, HARD_MAX_MS);

    return () => {
      window.clearInterval(timer);
      window.clearTimeout(hardCap);
    };
  }, []);

  const pct = Math.round(progress);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 bg-[#050505] flex flex-col items-center justify-center select-none overflow-hidden"
    >
      <div className="relative z-10 flex flex-col items-center">
        {/* Clean flat $ mark */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
          <SyncLogo size={68} />
        </motion.div>

        {/* Crisp sliding-out letters: $ y n c (no boxes, no blur, no 3D artifacts) */}
        <div className="mt-6 flex items-center justify-center">
          <div className="flex items-center">
            {BRAND_LETTERS.map((letter, idx) => (
              <motion.span
                key={letter}
                initial={{
                  x: -22,
                  opacity: 0,
                }}
                animate={{
                  x: 0,
                  opacity: 1,
                }}
                transition={{
                  duration: 0.52,
                  delay: 0.22 + idx * 0.11,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="inline-block font-display text-[44px] font-extrabold tracking-[0.04em] leading-none text-white"
              >
                {letter}
              </motion.span>
            ))}
          </div>
        </div>

        {/* Hairline subtle divider sweep */}
        <motion.div
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.65, delay: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="mt-4 h-px w-[120px] origin-center bg-white/25"
        />

        {/* Status text */}
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.55 }}
          className="mt-5 h-5 flex items-center justify-center"
        >
          <span className="text-[12px] font-medium text-[#929292] tracking-wide">
            {MESSAGES[msgIndex]}
          </span>
        </motion.div>

        {/* Minimal crisp progress bar */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35, delay: 0.6 }}
          className="mt-4 w-[240px]"
        >
          <div className="h-[2px] w-full bg-[#1C1C1C] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-white transition-all duration-75"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-2.5 flex justify-between text-[11px] font-mono text-[#6E6E6E]">
            <span>v1.0.0</span>
            <span className="tabular-nums text-[#D4D4D4]">{pct}%</span>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
};
