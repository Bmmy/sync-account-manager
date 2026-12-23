import React from "react";

interface SyncLogoProps {
  size?: number;
  glow?: boolean;
  className?: string;
}

export const SyncLogo: React.FC<SyncLogoProps> = ({
  size = 34,
  className = "",
}) => {
  const radius = Math.round(size * 0.24);
  const fontSize = Math.round(size * 0.56);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <div
        className="w-full h-full flex items-center justify-center bg-[#0C0C0C] border border-[#2A2A2A]"
        style={{
          borderRadius: radius,
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08)",
        }}
      >
        <span
          className="font-display font-extrabold text-white leading-none"
          style={{
            fontSize,
            transform: "translateY(-0.5px)",
          }}
        >
          $
        </span>
      </div>
    </div>
  );
};
