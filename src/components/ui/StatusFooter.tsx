"use client";

import React from "react";
import { usePanelStore } from "@/store/usePanelStore";
import { useAuthStore } from "@/store/useAuthStore";
import { formatDim } from "@/lib/units";

export const StatusFooter: React.FC = () => {
  const enclosure = usePanelStore((s) => s.enclosure);
  const displayUnit = usePanelStore((s) => s.displayUnit);
  const gridSnapMm = usePanelStore((s) => s.gridSnapMm);
  const components = usePanelStore((s) => s.components);
  const wires = usePanelStore((s) => s.wires);

  const user = useAuthStore((s) => s.user);
  const syncStatus = useAuthStore((s) => s.syncStatus);

  const saveLabel = user
    ? syncStatus === "saving"
      ? "SAVING..."
      : syncStatus === "error"
      ? "SYNC ERROR"
      : "CLOUD SYNCED"
    : "AUTO-SAVED";

  return (
    <footer className="hidden md:flex h-9 shrink-0 border-t px-4 items-center justify-between gap-3 select-none z-40 transition-colors duration-150 bg-white border-zinc-200/90 text-zinc-500 dark:bg-[#0a0a0a] dark:border-white/[0.08] dark:text-zinc-400">
      {/* Left: Enclosure Dims | Grid & Unit */}
      <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.06em] uppercase tabular-nums min-w-0">
        <span className="truncate text-zinc-500 dark:text-zinc-400">
          {formatDim(enclosure.widthMm, displayUnit)} × {formatDim(enclosure.heightMm, displayUnit)} × {formatDim(enclosure.depthMm, displayUnit)}
        </span>
        <span className="h-3.5 w-px shrink-0 bg-zinc-200 dark:bg-white/12" />
        <span className="truncate">GRID {gridSnapMm}MM</span>
        <span className="truncate">UNIT {displayUnit.toUpperCase()}</span>
      </div>

      {/* Right: Counts & Save Status */}
      <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.06em] uppercase tabular-nums min-w-0">
        <span className="truncate">
          {components.length} PARTS · {wires.length} WIRES
        </span>
        <span className="h-3.5 w-px shrink-0 bg-zinc-200 dark:bg-white/12" />
        <span className="flex items-center gap-1.5 shrink-0">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              syncStatus === "error"
                ? "bg-red-500"
                : syncStatus === "saving"
                ? "bg-amber-400 animate-pulse"
                : "bg-emerald-500"
            }`}
          />
          <span>{saveLabel}</span>
        </span>
      </div>
    </footer>
  );
};
