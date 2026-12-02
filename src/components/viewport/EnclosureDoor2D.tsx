import React, { useEffect, useRef, useState } from "react";
import type {
  DoorExclusionZoneConfig,
  EnclosureConfig,
  GridSnapMm,
  PlacedComponent,
  ThemeMode,
} from "@/types/panel";
import { computeDoorCutouts } from "@/lib/door-cutout";
import { snapToGrid } from "@/lib/snap";

type ZoneResizeHandle = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";
type DoorResizeHandle = "e" | "s" | "se";

type DoorDragState =
  | {
      kind: "zone-move";
      zoneId: string;
      startWorld: { xMm: number; yMm: number };
      initialZone: DoorExclusionZoneConfig;
      allZones: DoorExclusionZoneConfig[];
    }
  | {
      kind: "zone-resize";
      zoneId: string;
      handle: ZoneResizeHandle;
      startWorld: { xMm: number; yMm: number };
      initialZone: DoorExclusionZoneConfig;
      allZones: DoorExclusionZoneConfig[];
    }
  | {
      kind: "door-resize";
      handle: DoorResizeHandle;
      startWorld: { xMm: number; yMm: number };
      initialWidthMm: number;
      initialHeightMm: number;
      allZones: DoorExclusionZoneConfig[];
    };

interface EnclosureDoor2DProps {
  enclosure: EnclosureConfig;
  components: PlacedComponent[];
  theme: ThemeMode;
  showDimensions?: boolean;
  zoom?: number;
  gridSnapMm?: GridSnapMm;
  screenToWorld?: (clientX: number, clientY: number) => { xMm: number; yMm: number };
  onUpdateEnclosure?: (
    partial: Partial<EnclosureConfig>,
    options?: { skipHistory?: boolean }
  ) => void;
  onPushUndoSnapshot?: () => void;
}

export function EnclosureDoor2D({
  enclosure,
  components,
  theme,
  showDimensions = true,
  zoom = 1,
  gridSnapMm = 5,
  screenToWorld,
  onUpdateEnclosure,
  onPushUndoSnapshot,
}: EnclosureDoor2DProps) {
  const spec = computeDoorCutouts(enclosure, components);
  const { doorWidthMm, doorHeightMm, cutouts, exclusionZones, hingeSide, violations } = spec;

  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);
  const dragRef = useRef<DoorDragState | null>(null);
  const [, forceDragRender] = useState(0);

  const isDark = theme === "dark";
  const doorLocked = Boolean(enclosure.doorLocked);
  const interactive = Boolean(screenToWorld && onUpdateEnclosure);

  // Coordinates: (0,0) is center of door face.
  // Door bounds: x from -W/2 to +W/2, y from -H/2 to +H/2 (in SVG y is flipped: top is -H/2, bottom is +H/2)
  const halfW = doorWidthMm / 2;
  const halfH = doorHeightMm / 2;

  const toggleZoneLock = (zoneId: string) => {
    if (!onUpdateEnclosure) return;
    const updated: DoorExclusionZoneConfig[] = exclusionZones.map((z) =>
      z.id === zoneId ? { ...z, locked: !z.locked } : { ...z }
    );
    onUpdateEnclosure({ doorExclusionZones: updated });
  };

  const toggleDoorLock = () => {
    if (!onUpdateEnclosure) return;
    onUpdateEnclosure({ doorLocked: !doorLocked });
  };

  useEffect(() => {
    if (!interactive) return;

    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || !screenToWorld || !onUpdateEnclosure) return;

      const cur = screenToWorld(e.clientX, e.clientY);
      const dx = cur.xMm - drag.startWorld.xMm;
      const dy = cur.yMm - drag.startWorld.yMm;
      const MIN_ZONE = 15;
      const MIN_DOOR = 150;

      if (drag.kind === "zone-move") {
        const init = drag.initialZone;
        const maxX = Math.max(0, doorWidthMm - init.widthMm);
        const maxY = Math.max(0, doorHeightMm - init.heightMm);
        const nextX = Math.min(maxX, Math.max(0, snapToGrid(init.xMm + dx, gridSnapMm)));
        const nextY = Math.min(maxY, Math.max(0, snapToGrid(init.yMm + dy, gridSnapMm)));

        const updated = drag.allZones.map((z) =>
          z.id === drag.zoneId ? { ...z, xMm: nextX, yMm: nextY } : z
        );
        onUpdateEnclosure({ doorExclusionZones: updated }, { skipHistory: true });
      } else if (drag.kind === "zone-resize") {
        const init = drag.initialZone;
        let left = init.xMm;
        let right = init.xMm + init.widthMm;
        let bottom = init.yMm;
        let top = init.yMm + init.heightMm;

        if (drag.handle.includes("w")) {
          left = Math.min(right - MIN_ZONE, Math.max(0, snapToGrid(init.xMm + dx, gridSnapMm)));
        }
        if (drag.handle.includes("e")) {
          right = Math.max(
            left + MIN_ZONE,
            Math.min(doorWidthMm, snapToGrid(init.xMm + init.widthMm + dx, gridSnapMm))
          );
        }
        if (drag.handle.includes("s")) {
          bottom = Math.min(top - MIN_ZONE, Math.max(0, snapToGrid(init.yMm + dy, gridSnapMm)));
        }
        if (drag.handle.includes("n")) {
          top = Math.max(
            bottom + MIN_ZONE,
            Math.min(doorHeightMm, snapToGrid(init.yMm + init.heightMm + dy, gridSnapMm))
          );
        }

        const updated = drag.allZones.map((z) =>
          z.id === drag.zoneId
            ? {
                ...z,
                xMm: left,
                yMm: bottom,
                widthMm: Math.max(MIN_ZONE, right - left),
                heightMm: Math.max(MIN_ZONE, top - bottom),
              }
            : z
        );
        onUpdateEnclosure({ doorExclusionZones: updated }, { skipHistory: true });
      } else if (drag.kind === "door-resize") {
        // Since door is centered at (0,0), dragging the right edge by dx expands width by 2*dx
        // (or dragging bottom edge by dy expands height by -2*dy in world Y)
        let nextW = drag.initialWidthMm;
        let nextH = drag.initialHeightMm;

        if (drag.handle === "e" || drag.handle === "se") {
          nextW = Math.max(MIN_DOOR, snapToGrid(drag.initialWidthMm + dx * 2, gridSnapMm));
        }
        if (drag.handle === "s" || drag.handle === "se") {
          nextH = Math.max(MIN_DOOR, snapToGrid(drag.initialHeightMm - dy * 2, gridSnapMm));
        }

        // Keep any custom zones clamped inside the new door bounds
        const clampedZones =
          enclosure.doorExclusionZones && enclosure.doorExclusionZones.length > 0
            ? drag.allZones.map((z) => {
                const w = Math.min(z.widthMm, nextW);
                const h = Math.min(z.heightMm, nextH);
                return {
                  ...z,
                  widthMm: w,
                  heightMm: h,
                  xMm: Math.min(Math.max(0, z.xMm), Math.max(0, nextW - w)),
                  yMm: Math.min(Math.max(0, z.yMm), Math.max(0, nextH - h)),
                };
              })
            : undefined;

        onUpdateEnclosure(
          {
            widthMm: nextW,
            heightMm: nextH,
            ...(clampedZones ? { doorExclusionZones: clampedZones } : {}),
          },
          { skipHistory: true }
        );
      }
    };

    const handlePointerUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        forceDragRender((n) => n + 1);
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [
    interactive,
    screenToWorld,
    onUpdateEnclosure,
    doorWidthMm,
    doorHeightMm,
    gridSnapMm,
    enclosure.doorExclusionZones,
  ]);

  // Colors
  const sheetFill = isDark ? "#0f0f0f" : "#f8fafc";
  const sheetStroke = isDark ? "#334155" : "#0f172a";
  const bevelStroke = isDark ? "#1e293b" : "#cbd5e1";
  const centerlineColor = isDark ? "#ef4444" : "#dc2626";
  const dimColor = isDark ? "#38bdf8" : "#0284c7";
  const dimLineColor = isDark ? "#0284c7" : "#38bdf8";
  const textColor = isDark ? "#f1f5f9" : "#0f172a";
  const selectColor = isDark ? "#ffffff" : "#0f0f0f";
  const handleSize = Math.max(4.5, 6.5 / Math.max(zoom, 0.5));

  return (
    <g className="enclosure-door-2d select-none">
      {/* 1. Outer Door Sheet Face with Bevel Edge */}
      <rect
        x={-halfW}
        y={-halfH}
        width={doorWidthMm}
        height={doorHeightMm}
        fill={sheetFill}
        stroke={sheetStroke}
        strokeWidth={1.8}
        rx={3}
        onPointerDown={() => setSelectedZoneId(null)}
      />
      {/* Sheet metal inner bevel border (3mm bend relief) */}
      <rect
        x={-halfW + 4}
        y={-halfH + 4}
        width={doorWidthMm - 8}
        height={doorHeightMm - 8}
        fill="none"
        stroke={bevelStroke}
        strokeWidth={0.8}
        strokeDasharray="4,3"
        className="pointer-events-none"
      />

      {/* Door Face Lock Toggle Pill (Top-Right corner of door) */}
      {interactive && (
        <g
          transform={`translate(${halfW - 44}, ${-halfH - 13})`}
          className="cursor-pointer"
          onPointerDown={(e) => {
            e.stopPropagation();
            toggleDoorLock();
          }}
        >
          <rect
            x={0}
            y={0}
            width={44}
            height={10.5}
            rx={2.5}
            fill={doorLocked ? "#f59e0b" : isDark ? "#141414" : "#ffffff"}
            stroke={doorLocked ? "#d97706" : isDark ? "#404040" : "#cbd5e1"}
            strokeWidth={0.7}
          />
          <text
            x={22}
            y={5.6}
            fontSize={4.4}
            fontFamily="JetBrains Mono, ui-monospace, monospace"
            fontWeight={700}
            fill={doorLocked ? "#0a0a0a" : isDark ? "#e5e5e5" : "#0f0f0f"}
            textAnchor="middle"
            dominantBaseline="middle"
          >
            {doorLocked ? "LOCKED" : "UNLOCKED"}
          </text>
        </g>
      )}

      {/* Door Face Direct Resize Handles (Right, Bottom, Bottom-Right) when unlocked */}
      {interactive && !doorLocked && (
        <g>
          {/* Right edge handle */}
          <rect
            x={halfW - handleSize / 2}
            y={-handleSize * 1.4}
            width={handleSize}
            height={handleSize * 2.8}
            rx={1.5}
            fill={selectColor}
            stroke={isDark ? "#0a0a0a" : "#ffffff"}
            strokeWidth={0.8}
            className="cursor-ew-resize"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (!screenToWorld) return;
              onPushUndoSnapshot?.();
              dragRef.current = {
                kind: "door-resize",
                handle: "e",
                startWorld: screenToWorld(e.clientX, e.clientY),
                initialWidthMm: doorWidthMm,
                initialHeightMm: doorHeightMm,
                allZones: exclusionZones.map((z) => ({ ...z })),
              };
              forceDragRender((n) => n + 1);
            }}
          />
          {/* Bottom edge handle */}
          <rect
            x={-handleSize * 1.4}
            y={halfH - handleSize / 2}
            width={handleSize * 2.8}
            height={handleSize}
            rx={1.5}
            fill={selectColor}
            stroke={isDark ? "#0a0a0a" : "#ffffff"}
            strokeWidth={0.8}
            className="cursor-ns-resize"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (!screenToWorld) return;
              onPushUndoSnapshot?.();
              dragRef.current = {
                kind: "door-resize",
                handle: "s",
                startWorld: screenToWorld(e.clientX, e.clientY),
                initialWidthMm: doorWidthMm,
                initialHeightMm: doorHeightMm,
                allZones: exclusionZones.map((z) => ({ ...z })),
              };
              forceDragRender((n) => n + 1);
            }}
          />
          {/* Bottom-Right corner handle */}
          <rect
            x={halfW - handleSize / 2}
            y={halfH - handleSize / 2}
            width={handleSize}
            height={handleSize}
            rx={1.5}
            fill={selectColor}
            stroke={isDark ? "#0a0a0a" : "#ffffff"}
            strokeWidth={0.8}
            className="cursor-nwse-resize"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (!screenToWorld) return;
              onPushUndoSnapshot?.();
              dragRef.current = {
                kind: "door-resize",
                handle: "se",
                startWorld: screenToWorld(e.clientX, e.clientY),
                initialWidthMm: doorWidthMm,
                initialHeightMm: doorHeightMm,
                allZones: exclusionZones.map((z) => ({ ...z })),
              };
              forceDragRender((n) => n + 1);
            }}
          />
        </g>
      )}

      {/* 2. Symmetry Centerlines (X & Y) */}
      <g
        stroke={centerlineColor}
        strokeWidth={0.6}
        strokeDasharray="8,3,1.5,3"
        opacity={0.65}
        className="pointer-events-none"
      >
        <line x1={0} y1={-halfH - 12} x2={0} y2={halfH + 12} />
        <line x1={-halfW - 12} y1={0} x2={halfW + 12} y2={0} />
      </g>
      <text
        x={0}
        y={-halfH - 16}
        fontSize={6.5}
        fontFamily="monospace"
        fill={centerlineColor}
        textAnchor="middle"
        opacity={0.8}
        className="pointer-events-none"
      >
        CL-Y (SYMMETRY)
      </text>

      {/* 3. Interactive Exclusion Zones (Hinges & Handle Latch) — Move, Resize & Lock */}
      {exclusionZones.map((zone) => {
        // zone coordinates in door-cutout are (0,0) at bottom-left of door plate.
        // Convert to center-origin: svgX = zone.xMm - halfW, svgY = -(zone.yMm + zone.heightMm - halfH)
        const zx = zone.xMm - halfW;
        const zy = -(zone.yMm + zone.heightMm - halfH);

        const hasViolation = violations.some((v) => v.zoneName === zone.name);
        const isZoneSelected = selectedZoneId === zone.id;
        const isZoneHovered = hoveredZoneId === zone.id;
        const isLocked = Boolean(zone.locked);

        const zoneHandles: Array<{
          key: ZoneResizeHandle;
          x: number;
          y: number;
          cursor: string;
        }> = [
          { key: "nw", x: zx, y: zy, cursor: "cursor-nwse-resize" },
          { key: "ne", x: zx + zone.widthMm, y: zy, cursor: "cursor-nesw-resize" },
          { key: "sw", x: zx, y: zy + zone.heightMm, cursor: "cursor-nesw-resize" },
          { key: "se", x: zx + zone.widthMm, y: zy + zone.heightMm, cursor: "cursor-nwse-resize" },
          { key: "n", x: zx + zone.widthMm / 2, y: zy, cursor: "cursor-ns-resize" },
          { key: "s", x: zx + zone.widthMm / 2, y: zy + zone.heightMm, cursor: "cursor-ns-resize" },
          { key: "w", x: zx, y: zy + zone.heightMm / 2, cursor: "cursor-ew-resize" },
          { key: "e", x: zx + zone.widthMm, y: zy + zone.heightMm / 2, cursor: "cursor-ew-resize" },
        ];

        return (
          <g
            key={zone.id}
            onPointerEnter={() => setHoveredZoneId(zone.id)}
            onPointerLeave={() =>
              setHoveredZoneId((prev) => (prev === zone.id ? null : prev))
            }
          >
            <rect
              x={zx}
              y={zy}
              width={zone.widthMm}
              height={zone.heightMm}
              fill={
                hasViolation
                  ? "rgba(239, 68, 68, 0.28)"
                  : isZoneSelected
                  ? isDark
                    ? "rgba(255, 255, 255, 0.08)"
                    : "rgba(15, 15, 15, 0.06)"
                  : "rgba(245, 158, 11, 0.12)"
              }
              stroke={
                hasViolation
                  ? "#ef4444"
                  : isZoneSelected
                  ? selectColor
                  : "#f59e0b"
              }
              strokeWidth={hasViolation ? 1.4 : isZoneSelected ? 1.3 : 0.9}
              strokeDasharray={hasViolation || isZoneSelected ? "none" : "3,2"}
              rx={2}
              className={
                interactive
                  ? isLocked
                    ? "cursor-not-allowed"
                    : "cursor-move"
                  : "pointer-events-none"
              }
              onPointerDown={(e) => {
                if (!interactive || !screenToWorld) return;
                e.stopPropagation();
                setSelectedZoneId(zone.id);
                if (isLocked) return;
                onPushUndoSnapshot?.();
                dragRef.current = {
                  kind: "zone-move",
                  zoneId: zone.id,
                  startWorld: screenToWorld(e.clientX, e.clientY),
                  initialZone: { ...zone },
                  allZones: exclusionZones.map((z) => ({ ...z })),
                };
                forceDragRender((n) => n + 1);
              }}
            />
            {/* Diagonal hazard stripes */}
            <line
              x1={zx}
              y1={zy}
              x2={zx + zone.widthMm}
              y2={zy + zone.heightMm}
              stroke={hasViolation ? "#ef4444" : "#f59e0b"}
              strokeWidth={0.5}
              opacity={0.45}
              className="pointer-events-none"
            />
            <line
              x1={zx + zone.widthMm}
              y1={zy}
              x2={zx}
              y2={zy + zone.heightMm}
              stroke={hasViolation ? "#ef4444" : "#f59e0b"}
              strokeWidth={0.5}
              opacity={0.45}
              className="pointer-events-none"
            />
            <text
              x={zx + zone.widthMm / 2}
              y={zy + zone.heightMm / 2 - (isZoneSelected ? 3 : 0)}
              fontSize={4.8}
              fontFamily="monospace"
              fontWeight="bold"
              fill={hasViolation ? "#ef4444" : "#d97706"}
              textAnchor="middle"
              dominantBaseline="middle"
              className="pointer-events-none"
            >
              {zone.type === "hinge" ? "HINGE ZONE" : "HANDLE ZONE"}
            </text>
            {isZoneSelected && (
              <text
                x={zx + zone.widthMm / 2}
                y={zy + zone.heightMm / 2 + 5}
                fontSize={3.8}
                fontFamily="monospace"
                fill={textColor}
                textAnchor="middle"
                dominantBaseline="middle"
                className="pointer-events-none"
              >
                {Math.round(zone.widthMm)}×{Math.round(zone.heightMm)}mm
              </text>
            )}

            {/* Lock / Unlock Badge Button on Zone Top-Right */}
            {interactive && (isLocked || isZoneSelected || isZoneHovered) && (
              <g
                transform={`translate(${zx + zone.widthMm - 10}, ${zy + 1.5})`}
                className="cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  toggleZoneLock(zone.id);
                }}
              >
                <rect
                  x={0}
                  y={0}
                  width={8.5}
                  height={8.5}
                  rx={1.8}
                  fill={isLocked ? "#f59e0b" : isDark ? "#141414" : "#ffffff"}
                  stroke={isLocked ? "#b45309" : isDark ? "#52525b" : "#94a3b8"}
                  strokeWidth={0.6}
                />
                {/* Shackle */}
                <path
                  d={
                    isLocked
                      ? "M 2.6 4 V 2.8 A 1.65 1.65 0 0 1 5.9 2.8 V 4"
                      : "M 2.6 4 V 2.8 A 1.65 1.65 0 0 1 5.9 2.2"
                  }
                  fill="none"
                  stroke={isLocked ? "#0a0a0a" : isDark ? "#e5e5e5" : "#0f0f0f"}
                  strokeWidth={0.75}
                  strokeLinecap="round"
                />
                {/* Lock body */}
                <rect
                  x={2}
                  y={4}
                  width={4.5}
                  height={3.2}
                  rx={0.6}
                  fill={isLocked ? "#0a0a0a" : isDark ? "#e5e5e5" : "#0f0f0f"}
                />
              </g>
            )}

            {/* Direct Resize Handles when Selected & Unlocked */}
            {interactive && isZoneSelected && !isLocked && (
              <g>
                {zoneHandles.map((h) => (
                  <rect
                    key={h.key}
                    x={h.x - handleSize / 2}
                    y={h.y - handleSize / 2}
                    width={handleSize}
                    height={handleSize}
                    rx={1}
                    fill={isDark ? "#0a0a0a" : "#ffffff"}
                    stroke={selectColor}
                    strokeWidth={0.9}
                    className={h.cursor}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (!screenToWorld) return;
                      onPushUndoSnapshot?.();
                      dragRef.current = {
                        kind: "zone-resize",
                        zoneId: zone.id,
                        handle: h.key,
                        startWorld: screenToWorld(e.clientX, e.clientY),
                        initialZone: { ...zone },
                        allZones: exclusionZones.map((z) => ({ ...z })),
                      };
                      forceDragRender((n) => n + 1);
                    }}
                  />
                ))}
              </g>
            )}
          </g>
        );
      })}

      {/* 4. Non-Overlapping Exterior Ordinate Dimension Lines (Top = X from Left, Left = T from Top) */}
      {showDimensions && cutouts.length > 0 && (() => {
        const inv = 1 / Math.max(zoom, 0.4);
        const fontSize = 8.5 * inv;
        const badgeH = 13.5 * inv;
        const padX = 4 * inv;
        const sw = 0.85 * inv;
        const formatVal = (v: number) =>
          Math.abs(v - Math.round(v)) < 0.05 ? `${Math.round(v)}mm` : `${v.toFixed(1)}mm`;

        // Deduplicate X positions (same vertical column shares 1 projection line)
        const xGroups: Array<{
          distLeft: number;
          svgX: number;
          maxSvgY: number;
          label: string;
          badgeW: number;
          track: number;
        }> = [];
        for (const item of cutouts) {
          const svgX = item.centerXMm - halfW;
          const svgY = -(item.centerYMm - halfH);
          const existing = xGroups.find((g) => Math.abs(g.distLeft - item.centerXMm) < 0.6);
          if (existing) {
            existing.maxSvgY = Math.max(existing.maxSvgY, svgY);
          } else {
            const label = formatVal(item.centerXMm);
            xGroups.push({
              distLeft: item.centerXMm,
              svgX,
              maxSvgY: svgY,
              label,
              badgeW: label.length * (5.2 * inv) + padX * 2,
              track: 0,
            });
          }
        }
        xGroups.sort((a, b) => a.svgX - b.svgX);
        const xTrackRightEdge: number[] = [];
        for (const g of xGroups) {
          const leftBound = g.svgX - g.badgeW / 2;
          let assigned = 0;
          while (
            assigned < xTrackRightEdge.length &&
            leftBound < xTrackRightEdge[assigned] + 4 * inv
          ) {
            assigned += 1;
          }
          g.track = assigned;
          xTrackRightEdge[assigned] = g.svgX + g.badgeW / 2;
        }

        // Deduplicate Y positions (same horizontal row shares 1 projection line)
        const yGroups: Array<{
          distTop: number;
          svgY: number;
          maxSvgX: number;
          label: string;
          badgeW: number;
          track: number;
        }> = [];
        for (const item of cutouts) {
          const distTop = doorHeightMm - item.centerYMm;
          const svgX = item.centerXMm - halfW;
          const svgY = -(item.centerYMm - halfH);
          const existing = yGroups.find((g) => Math.abs(g.distTop - distTop) < 0.6);
          if (existing) {
            existing.maxSvgX = Math.max(existing.maxSvgX, svgX);
          } else {
            const label = `T=${formatVal(distTop)}`;
            yGroups.push({
              distTop,
              svgY,
              maxSvgX: svgX,
              label,
              badgeW: label.length * (5.2 * inv) + padX * 2,
              track: 0,
            });
          }
        }
        yGroups.sort((a, b) => a.svgY - b.svgY);
        const yTrackBottomEdge: number[] = [];
        for (const g of yGroups) {
          const topBound = g.svgY - badgeH / 2;
          let assigned = 0;
          while (
            assigned < yTrackBottomEdge.length &&
            topBound < yTrackBottomEdge[assigned] + 3 * inv
          ) {
            assigned += 1;
          }
          g.track = assigned;
          yTrackBottomEdge[assigned] = g.svgY + badgeH / 2;
        }

        const topBaseY = -halfH - (xGroups.length >= 2 ? 28 : 18) * inv;
        const leftBaseX = -halfW - (yGroups.length >= 2 ? 52 : 14) * inv;
        const pitchTopY = -halfH - 10 * inv;
        const pitchLeftX = -halfW - 5 * inv;

        return (
          <g className="pointer-events-none">
            {/* Horizontal Center-to-Center Pitch (As-ke-As) between consecutive X columns along top edge */}
            {xGroups.length >= 2 &&
              xGroups.slice(0, -1).map((g, idx) => {
                const next = xGroups[idx + 1];
                const pitchMm = next.distLeft - g.distLeft;
                if (pitchMm < 1) return null;
                const midX = (g.svgX + next.svgX) / 2;
                const label = `↔ ${formatVal(pitchMm)}`;
                const bw = label.length * (4.6 * inv) + 6 * inv;
                const bh = 11 * inv;
                return (
                  <g key={`door-pitch-x-${idx}`}>
                    <line
                      x1={g.svgX}
                      y1={pitchTopY}
                      x2={next.svgX}
                      y2={pitchTopY}
                      stroke="#10b981"
                      strokeWidth={sw}
                    />
                    <circle cx={g.svgX} cy={pitchTopY} r={1.8 * inv} fill="#10b981" />
                    <circle cx={next.svgX} cy={pitchTopY} r={1.8 * inv} fill="#10b981" />
                    <rect
                      x={midX - bw / 2}
                      y={pitchTopY - bh / 2}
                      width={bw}
                      height={bh}
                      rx={2 * inv}
                      fill={isDark ? "#0a0a0a" : "#ffffff"}
                      stroke="#10b981"
                      strokeWidth={0.65 * inv}
                    />
                    <text
                      x={midX}
                      y={pitchTopY + fontSize * 0.28}
                      fontSize={7.5 * inv}
                      fontFamily="JetBrains Mono, ui-monospace, monospace"
                      fill="#10b981"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

            {/* Vertical Center-to-Center Pitch (As-ke-As) between consecutive Y rows along left edge */}
            {yGroups.length >= 2 &&
              yGroups.slice(0, -1).map((g, idx) => {
                const next = yGroups[idx + 1];
                const pitchMm = next.distTop - g.distTop;
                if (pitchMm < 1) return null;
                const midY = (g.svgY + next.svgY) / 2;
                const label = `↕ ${formatVal(pitchMm)}`;
                const bw = label.length * (4.6 * inv) + 6 * inv;
                const bh = 11 * inv;
                return (
                  <g key={`door-pitch-y-${idx}`}>
                    <line
                      x1={pitchLeftX}
                      y1={g.svgY}
                      x2={pitchLeftX}
                      y2={next.svgY}
                      stroke="#10b981"
                      strokeWidth={sw}
                    />
                    <circle cx={pitchLeftX} cy={g.svgY} r={1.8 * inv} fill="#10b981" />
                    <circle cx={pitchLeftX} cy={next.svgY} r={1.8 * inv} fill="#10b981" />
                    <rect
                      x={pitchLeftX - bw - 3 * inv}
                      y={midY - bh / 2}
                      width={bw}
                      height={bh}
                      rx={2 * inv}
                      fill={isDark ? "#0a0a0a" : "#ffffff"}
                      stroke="#10b981"
                      strokeWidth={0.65 * inv}
                    />
                    <text
                      x={pitchLeftX - bw / 2 - 3 * inv}
                      y={midY + fontSize * 0.28}
                      fontSize={7.5 * inv}
                      fontFamily="JetBrains Mono, ui-monospace, monospace"
                      fill="#10b981"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

            {/* Top Ordinate Dimensions (X from Left Edge) */}
            {xGroups.map((g, idx) => {
              const badgeCenterY = topBaseY - g.track * (badgeH + 4 * inv);
              return (
                <g key={`door-dim-x-${idx}`}>
                  <line
                    x1={g.svgX}
                    y1={badgeCenterY + badgeH / 2}
                    x2={g.svgX}
                    y2={g.maxSvgY}
                    stroke={dimLineColor}
                    strokeWidth={sw}
                    strokeDasharray={`${3 * inv},${2.5 * inv}`}
                    opacity={0.55}
                  />
                  <line
                    x1={g.svgX - 2.5 * inv}
                    y1={-halfH}
                    x2={g.svgX + 2.5 * inv}
                    y2={-halfH}
                    stroke={dimColor}
                    strokeWidth={sw}
                  />
                  <rect
                    x={g.svgX - g.badgeW / 2}
                    y={badgeCenterY - badgeH / 2}
                    width={g.badgeW}
                    height={badgeH}
                    rx={2.5 * inv}
                    fill={isDark ? "#0a0a0a" : "#ffffff"}
                    stroke={dimColor}
                    strokeWidth={0.7 * inv}
                  />
                  <text
                    x={g.svgX}
                    y={badgeCenterY + fontSize * 0.34}
                    fontSize={fontSize}
                    fontFamily="JetBrains Mono, ui-monospace, monospace"
                    fill={dimColor}
                    fontWeight="bold"
                    textAnchor="middle"
                  >
                    {g.label}
                  </text>
                </g>
              );
            })}

            {/* Left Ordinate Dimensions (T from Top Edge) */}
            {yGroups.map((g, idx) => {
              const badgeRightX = leftBaseX - g.track * (g.badgeW + 5 * inv);
              const badgeCenterX = badgeRightX - g.badgeW / 2;
              return (
                <g key={`door-dim-y-${idx}`}>
                  <line
                    x1={badgeRightX}
                    y1={g.svgY}
                    x2={g.maxSvgX}
                    y2={g.svgY}
                    stroke={dimLineColor}
                    strokeWidth={sw}
                    strokeDasharray={`${3 * inv},${2.5 * inv}`}
                    opacity={0.55}
                  />
                  <line
                    x1={-halfW}
                    y1={g.svgY - 2.5 * inv}
                    x2={-halfW}
                    y2={g.svgY + 2.5 * inv}
                    stroke={dimColor}
                    strokeWidth={sw}
                  />
                  <rect
                    x={badgeCenterX - g.badgeW / 2}
                    y={g.svgY - badgeH / 2}
                    width={g.badgeW}
                    height={badgeH}
                    rx={2.5 * inv}
                    fill={isDark ? "#0a0a0a" : "#ffffff"}
                    stroke={dimColor}
                    strokeWidth={0.7 * inv}
                  />
                  <text
                    x={badgeCenterX}
                    y={g.svgY + fontSize * 0.34}
                    fontSize={fontSize}
                    fontFamily="JetBrains Mono, ui-monospace, monospace"
                    fill={dimColor}
                    fontWeight="bold"
                    textAnchor="middle"
                  >
                    {g.label}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })()}

      {/* 5. Cutouts & Precise Crosshairs */}
      {cutouts.map((item) => {
        // center in SVG coordinates (0,0 is center of door):
        const cx = item.centerXMm - halfW;
        const cy = -(item.centerYMm - halfH);

        return (
          <g key={item.componentId} className="door-cutout-item pointer-events-none">

            {/* Shape Crosshair & Cutout Outline */}
            {item.kind === "circle" && (
              <g>
                <circle
                  cx={cx}
                  cy={cy}
                  r={(item.mainDiameterMm || 22) / 2}
                  fill={isDark ? "#141414" : "#ffffff"}
                  stroke="#ef4444"
                  strokeWidth={1.2}
                />
                {/* Precision Crosshair */}
                <line
                  x1={cx - 16}
                  y1={cy}
                  x2={cx + 16}
                  y2={cy}
                  stroke="#ef4444"
                  strokeWidth={0.7}
                />
                <line
                  x1={cx}
                  y1={cy - 16}
                  x2={cx}
                  y2={cy + 16}
                  stroke="#ef4444"
                  strokeWidth={0.7}
                />
                <circle cx={cx} cy={cy} r={1.2} fill="#ef4444" />
                <text
                  x={cx}
                  y={cy + 17}
                  fontSize={4.2}
                  fontFamily="monospace"
                  fontWeight="bold"
                  fill={textColor}
                  textAnchor="middle"
                >
                  {item.label}
                </text>
              </g>
            )}

            {item.kind === "rect" && (
              <g>
                <rect
                  x={cx - (item.rectWidthMm || 92) / 2}
                  y={cy - (item.rectHeightMm || 92) / 2}
                  width={item.rectWidthMm || 92}
                  height={item.rectHeightMm || 92}
                  fill={isDark ? "#0b0f19" : "#e2e8f0"}
                  stroke="#0284c7"
                  strokeWidth={1.4}
                  strokeDasharray="4,2"
                />
                {/* Center Crosshairs */}
                <line
                  x1={cx - 12}
                  y1={cy}
                  x2={cx + 12}
                  y2={cy}
                  stroke="#0284c7"
                  strokeWidth={0.7}
                />
                <line
                  x1={cx}
                  y1={cy - 12}
                  x2={cx}
                  y2={cy + 12}
                  stroke="#0284c7"
                  strokeWidth={0.7}
                />
                <circle cx={cx} cy={cy} r={1.5} fill="#0284c7" />
                <text
                  x={cx}
                  y={cy + (item.rectHeightMm || 92) / 2 + 7}
                  fontSize={5}
                  fontFamily="monospace"
                  fontWeight="bold"
                  fill={textColor}
                  textAnchor="middle"
                >
                  {item.label}
                </text>
              </g>
            )}

            {item.kind === "fan-filter" && (
              <g>
                <circle
                  cx={cx}
                  cy={cy}
                  r={(item.mainDiameterMm || 116) / 2}
                  fill={isDark ? "#141414" : "#e2e8f0"}
                  stroke="#10b981"
                  strokeWidth={1.4}
                  strokeDasharray="4,2"
                />
                {/* Center Crosshair */}
                <line
                  x1={cx - 65}
                  y1={cy}
                  x2={cx + 65}
                  y2={cy}
                  stroke="#10b981"
                  strokeWidth={0.7}
                />
                <line
                  x1={cx}
                  y1={cy - 65}
                  x2={cx}
                  y2={cy + 65}
                  stroke="#10b981"
                  strokeWidth={0.7}
                />
                {/* 4 Corner Screw Holes */}
                {item.holes.map((h, i) => {
                  const hx = h.xMm - halfW;
                  const hy = -(h.yMm - halfH);
                  return (
                    <g key={i}>
                      <circle
                        cx={hx}
                        cy={hy}
                        r={h.diameterMm / 2}
                        fill="#ffffff"
                        stroke="#10b981"
                        strokeWidth={1}
                      />
                      <line
                        x1={hx - 4}
                        y1={hy}
                        x2={hx + 4}
                        y2={hy}
                        stroke="#10b981"
                        strokeWidth={0.5}
                      />
                      <line
                        x1={hx}
                        y1={hy - 4}
                        x2={hx}
                        y2={hy + 4}
                        stroke="#10b981"
                        strokeWidth={0.5}
                      />
                    </g>
                  );
                })}
                <text
                  x={cx}
                  y={cy + 68}
                  fontSize={4.8}
                  fontFamily="monospace"
                  fontWeight="bold"
                  fill={textColor}
                  textAnchor="middle"
                >
                  {item.label}
                </text>
              </g>
            )}

            {item.kind === "double-d" && (
              <g>
                <circle
                  cx={cx}
                  cy={cy}
                  r={(item.mainDiameterMm || 22) / 2}
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth={0.6}
                  strokeDasharray="2,2"
                />
                {/* Double-D flats */}
                {(() => {
                  const r = (item.mainDiameterMm || 22.5) / 2;
                  const flatHalf = (item.flatToFlatMm || 20.1) / 2;
                  return (
                    <>
                      <line
                        x1={cx - flatHalf}
                        y1={cy - r}
                        x2={cx - flatHalf}
                        y2={cy + r}
                        stroke="#f59e0b"
                        strokeWidth={1.3}
                      />
                      <line
                        x1={cx + flatHalf}
                        y1={cy - r}
                        x2={cx + flatHalf}
                        y2={cy + r}
                        stroke="#f59e0b"
                        strokeWidth={1.3}
                      />
                    </>
                  );
                })()}
                <line
                  x1={cx - 15}
                  y1={cy}
                  x2={cx + 15}
                  y2={cy}
                  stroke="#f59e0b"
                  strokeWidth={0.7}
                />
                <line
                  x1={cx}
                  y1={cy - 15}
                  x2={cx}
                  y2={cy + 15}
                  stroke="#f59e0b"
                  strokeWidth={0.7}
                />
                <text
                  x={cx}
                  y={cy + 16}
                  fontSize={4}
                  fontFamily="monospace"
                  fontWeight="bold"
                  fill={textColor}
                  textAnchor="middle"
                >
                  {item.label}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* 5. Door Title / Mode Indicator Banner */}
      <text
        x={0}
        y={halfH + 18}
        fontSize={8}
        fontFamily="monospace"
        fontWeight="bold"
        fill={textColor}
        textAnchor="middle"
      >
        ENCLOSURE DOOR FACE ({doorWidthMm} x {doorHeightMm} mm) · HINGE:{" "}
        {hingeSide.toUpperCase()} · T={enclosure.doorThicknessMm ?? 2.0}mm
      </text>
    </g>
  );
}
