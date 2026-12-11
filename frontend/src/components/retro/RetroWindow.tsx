"use client";

import React from "react";
import { useRouter } from "next/navigation";

interface RetroWindowProps {
  title: string;
  pink?: boolean;
  showBack?: boolean;
  backHref?: string;
  children: React.ReactNode;
  className?: string;
}

export function RetroWindow({
  title,
  pink = false,
  showBack = false,
  backHref,
  children,
  className = ""
}: RetroWindowProps) {
  const router = useRouter();

  return (
    <div className={`win9x-panel rounded-xl overflow-hidden ${className}`}>
      <div
        className={`${
          pink ? "win9x-titlebar-pink" : "win9x-titlebar"
        } px-2.5 py-1.5 flex items-center justify-between border-b-2 border-[#2D2A32]`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {showBack && (
            <button
              type="button"
              onClick={() => (backHref ? router.push(backHref) : router.back())}
              className="bg-[#ECE9D8] text-[#2D2A32] font-pixel text-lg leading-none px-1.5 py-0.5 border border-[#2D2A32] shadow-[inset_1px_1px_0_#fff] hover:bg-white"
              aria-label="Regresar"
            >
              ←
            </button>
          )}
          <span className="text-white font-pixel text-xl tracking-wide truncate drop-shadow-[1px_1px_0_#2D2A32]">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {["_", "□", "×"].map((sym) => (
            <span
              key={sym}
              className="w-5 h-5 bg-[#ECE9D8] text-[#2D2A32] border border-[#2D2A32] shadow-[inset_1px_1px_0_#fff] flex items-center justify-center font-pixel text-sm leading-none select-none"
            >
              {sym}
            </span>
          ))}
        </div>
      </div>
      <div className="p-3.5">{children}</div>
    </div>
  );
}
