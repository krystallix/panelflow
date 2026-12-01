import { getRotatedDimensions, rotateLocalPoint } from "@/lib/snap";
import { getEffectiveCadBounds } from "@/lib/collision";
import type {
  CustomCadAsset,
  DinRail,
  PlacedComponent,
  WireDuct,
} from "@/types/panel";

export interface AlignmentTargetBox {
  id: string;
  kind: "component" | "cad" | "rail" | "duct";
  left: number;
  right: number;
  top: number;
  bottom: number;
  centerX: number;
  centerY: number;
}

export interface AlignmentGuideLine {
  orientation: "vertical" | "horizontal";
  coordinate: number; // x for vertical, y for horizontal (world mm)
  start: number; // min y for vertical, min x for horizontal
  end: number; // max y for vertical, max x for horizontal
  type: "center" | "edge";
}

export interface AlignmentSnapResult {
  xMm: number;
  yMm: number;
  snappedX: boolean;
  snappedY: boolean;
  guides: AlignmentGuideLine[];
}

export interface DynamicDistanceMeasurement {
  orientation: "horizontal" | "vertical";
  side: "left" | "right" | "top" | "bottom";
  /** Start coordinate along the measurement axis (world mm: x for horizontal, y for vertical) */
  start: number;
  /** End coordinate along the measurement axis (world mm: x for horizontal, y for vertical) */
  end: number;
  /** Coordinate on the perpendicular axis where the dimension line sits (world mm: y for horizontal, x for vertical) */
  axisCoord: number;
  /** Distance in mm (always > 0) */
  distanceMm: number;
  /** Whether the measurement is to another item or to the mounting plate edge */
  targetKind: AlignmentTargetBox["kind"] | "plate";
}

export interface RectBoundsMm {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface LeftVerticalDimensions {
  /** Column 1: Gap between consecutive vertical bands + top/bottom plate margins */
  interItemGaps: Array<{
    fromY: number;
    toY: number;
    distanceMm: number;
    upperLeftX: number;
    lowerLeftX: number;
    isPlateMargin?: boolean;
  }>;
  /** Column 2: Outer-to-outer vertical span (outermost top edge to outermost bottom edge) */
  outerToOuter: {
    topY: number;
    bottomY: number;
    distanceMm: number;
    topLeftX: number;
    bottomLeftX: number;
  } | null;
  /** Column 3: Datum from top edge down to the vertical center of each component/duct row */
  topToCenters: Array<{
    fromTopY: number;
    centerY: number;
    distanceMm: number;
    targetLeftX: number;
    targetRightX: number;
  }>;
}

export interface TopHorizontalOuterDimension {
  leftX: number;
  rightX: number;
  distanceMm: number;
  leftTopY: number;
  rightTopY: number;
}

export interface PanelDynamicMeasureResult {
  horizontal: DynamicDistanceMeasurement[];
  horizontalTopOuter: TopHorizontalOuterDimension | null;
  verticalLeft: LeftVerticalDimensions;
}

export const ALIGNMENT_SNAP_THRESHOLD_MM = 3.5;

export function buildAlignmentTargetBoxes(
  components: PlacedComponent[],
  cadAssets: CustomCadAsset[],
  rails: DinRail[],
  ducts: WireDuct[],
  excludeIds: Set<string>
): AlignmentTargetBox[] {
  const boxes: AlignmentTargetBox[] = [];

  for (const c of components) {
    if (excludeIds.has(c.id)) continue;
    const dims = getRotatedDimensions(c.widthMm, c.heightMm, c.rotationDeg ?? 0);
    const halfW = dims.widthMm / 2;
    const halfH = dims.heightMm / 2;
    boxes.push({
      id: c.id,
      kind: "component",
      centerX: c.xMm,
      centerY: c.yMm,
      left: c.xMm - halfW,
      right: c.xMm + halfW,
      top: c.yMm + halfH,
      bottom: c.yMm - halfH,
    });
  }

  for (const a of cadAssets) {
    if (excludeIds.has(a.id)) continue;
    const eff = getEffectiveCadBounds(a);
    const rot = a.rotationDeg ?? 0;
    const dims = getRotatedDimensions(eff.widthMm, eff.heightMm, rot);
    const rotOffset = rotateLocalPoint(eff.offsetX, eff.offsetY, rot);
    const cx = a.xMm + rotOffset.xMm;
    const cy = a.yMm + rotOffset.yMm;
    const halfW = dims.widthMm / 2;
    const halfH = dims.heightMm / 2;
    boxes.push({
      id: a.id,
      kind: "cad",
      centerX: cx,
      centerY: cy,
      left: cx - halfW,
      right: cx + halfW,
      top: cy + halfH,
      bottom: cy - halfH,
    });
  }

  for (const r of rails) {
    if (excludeIds.has(r.id)) continue;
    const halfW = r.lengthMm / 2;
    const halfH = 35 / 2;
    boxes.push({
      id: r.id,
      kind: "rail",
      centerX: r.xMm,
      centerY: r.yMm,
      left: r.xMm - halfW,
      right: r.xMm + halfW,
      top: r.yMm + halfH,
      bottom: r.yMm - halfH,
    });
  }

  for (const d of ducts) {
    if (excludeIds.has(d.id)) continue;
    const halfW = d.widthMm / 2;
    const halfH = d.heightMm / 2;
    boxes.push({
      id: d.id,
      kind: "duct",
      centerX: d.xMm,
      centerY: d.yMm,
      left: d.xMm - halfW,
      right: d.xMm + halfW,
      top: d.yMm + halfH,
      bottom: d.yMm - halfH,
    });
  }

  return boxes;
}

export function computeAlignmentGuides(
  movingBox: {
    xMm: number;
    yMm: number;
    widthMm: number;
    heightMm: number;
  },
  targets: AlignmentTargetBox[],
  thresholdMm: number = ALIGNMENT_SNAP_THRESHOLD_MM
): AlignmentSnapResult {
  let targetX = movingBox.xMm;
  let targetY = movingBox.yMm;
  let snappedX = false;
  let snappedY = false;

  const movingHalfW = movingBox.widthMm / 2;
  const movingHalfH = movingBox.heightMm / 2;

  // Moving candidate anchors
  const mCenterX = movingBox.xMm;
  const mLeft = movingBox.xMm - movingHalfW;
  const mRight = movingBox.xMm + movingHalfW;

  const mCenterY = movingBox.yMm;
  const mTop = movingBox.yMm + movingHalfH;
  const mBottom = movingBox.yMm - movingHalfH;

  let bestDiffX = Infinity;
  let snapXCoord = targetX;
  let xGuideLine: AlignmentGuideLine | null = null;

  // Evaluate X alignments (vertical guide lines)
  for (const t of targets) {
    // 1. Center to Center
    const diffCenter = Math.abs(mCenterX - t.centerX);
    if (diffCenter <= thresholdMm && diffCenter < bestDiffX) {
      bestDiffX = diffCenter;
      snapXCoord = t.centerX;
      snappedX = true;
      const minY = Math.min(mBottom, t.bottom) - 10;
      const maxY = Math.max(mTop, t.top) + 10;
      xGuideLine = {
        orientation: "vertical",
        coordinate: t.centerX,
        start: minY,
        end: maxY,
        type: "center",
      };
    }

    // 2. Left to Left
    const diffLeft = Math.abs(mLeft - t.left);
    if (diffLeft <= thresholdMm && diffLeft < bestDiffX) {
      bestDiffX = diffLeft;
      snapXCoord = t.left + movingHalfW;
      snappedX = true;
      const minY = Math.min(mBottom, t.bottom) - 10;
      const maxY = Math.max(mTop, t.top) + 10;
      xGuideLine = {
        orientation: "vertical",
        coordinate: t.left,
        start: minY,
        end: maxY,
        type: "edge",
      };
    }

    // 3. Right to Right
    const diffRight = Math.abs(mRight - t.right);
    if (diffRight <= thresholdMm && diffRight < bestDiffX) {
      bestDiffX = diffRight;
      snapXCoord = t.right - movingHalfW;
      snappedX = true;
      const minY = Math.min(mBottom, t.bottom) - 10;
      const maxY = Math.max(mTop, t.top) + 10;
      xGuideLine = {
        orientation: "vertical",
        coordinate: t.right,
        start: minY,
        end: maxY,
        type: "edge",
      };
    }

    // 4. Left to Right
    const diffLeftRight = Math.abs(mLeft - t.right);
    if (diffLeftRight <= thresholdMm && diffLeftRight < bestDiffX) {
      bestDiffX = diffLeftRight;
      snapXCoord = t.right + movingHalfW;
      snappedX = true;
      const minY = Math.min(mBottom, t.bottom) - 10;
      const maxY = Math.max(mTop, t.top) + 10;
      xGuideLine = {
        orientation: "vertical",
        coordinate: t.right,
        start: minY,
        end: maxY,
        type: "edge",
      };
    }

    // 5. Right to Left
    const diffRightLeft = Math.abs(mRight - t.left);
    if (diffRightLeft <= thresholdMm && diffRightLeft < bestDiffX) {
      bestDiffX = diffRightLeft;
      snapXCoord = t.left - movingHalfW;
      snappedX = true;
      const minY = Math.min(mBottom, t.bottom) - 10;
      const maxY = Math.max(mTop, t.top) + 10;
      xGuideLine = {
        orientation: "vertical",
        coordinate: t.left,
        start: minY,
        end: maxY,
        type: "edge",
      };
    }
  }

  let bestDiffY = Infinity;
  let snapYCoord = targetY;
  let yGuideLine: AlignmentGuideLine | null = null;

  // Evaluate Y alignments (horizontal guide lines)
  for (const t of targets) {
    // 1. Center to Center
    const diffCenter = Math.abs(mCenterY - t.centerY);
    if (diffCenter <= thresholdMm && diffCenter < bestDiffY) {
      bestDiffY = diffCenter;
      snapYCoord = t.centerY;
      snappedY = true;
      const minX = Math.min(mLeft, t.left) - 10;
      const maxX = Math.max(mRight, t.right) + 10;
      yGuideLine = {
        orientation: "horizontal",
        coordinate: t.centerY,
        start: minX,
        end: maxX,
        type: "center",
      };
    }

    // 2. Top to Top
    const diffTop = Math.abs(mTop - t.top);
    if (diffTop <= thresholdMm && diffTop < bestDiffY) {
      bestDiffY = diffTop;
      snapYCoord = t.top - movingHalfH;
      snappedY = true;
      const minX = Math.min(mLeft, t.left) - 10;
      const maxX = Math.max(mRight, t.right) + 10;
      yGuideLine = {
        orientation: "horizontal",
        coordinate: t.top,
        start: minX,
        end: maxX,
        type: "edge",
      };
    }

    // 3. Bottom to Bottom
    const diffBottom = Math.abs(mBottom - t.bottom);
    if (diffBottom <= thresholdMm && diffBottom < bestDiffY) {
      bestDiffY = diffBottom;
      snapYCoord = t.bottom + movingHalfH;
      snappedY = true;
      const minX = Math.min(mLeft, t.left) - 10;
      const maxX = Math.max(mRight, t.right) + 10;
      yGuideLine = {
        orientation: "horizontal",
        coordinate: t.bottom,
        start: minX,
        end: maxX,
        type: "edge",
      };
    }

    // 4. Top to Bottom
    const diffTopBottom = Math.abs(mTop - t.bottom);
    if (diffTopBottom <= thresholdMm && diffTopBottom < bestDiffY) {
      bestDiffY = diffTopBottom;
      snapYCoord = t.bottom - movingHalfH;
      snappedY = true;
      const minX = Math.min(mLeft, t.left) - 10;
      const maxX = Math.max(mRight, t.right) + 10;
      yGuideLine = {
        orientation: "horizontal",
        coordinate: t.bottom,
        start: minX,
        end: maxX,
        type: "edge",
      };
    }

    // 5. Bottom to Top
    const diffBottomTop = Math.abs(mBottom - t.top);
    if (diffBottomTop <= thresholdMm && diffBottomTop < bestDiffY) {
      bestDiffY = diffBottomTop;
      snapYCoord = t.top + movingHalfH;
      snappedY = true;
      const minX = Math.min(mLeft, t.left) - 10;
      const maxX = Math.max(mRight, t.right) + 10;
      yGuideLine = {
        orientation: "horizontal",
        coordinate: t.top,
        start: minX,
        end: maxX,
        type: "edge",
      };
    }
  }

  const guides: AlignmentGuideLine[] = [];
  if (xGuideLine) guides.push(xGuideLine);
  if (yGuideLine) guides.push(yGuideLine);

  return {
    xMm: snappedX ? snapXCoord : targetX,
    yMm: snappedY ? snapYCoord : targetY,
    snappedX,
    snappedY,
    guides,
  };
}

/**
 * Computes dynamic horizontal (left/right) and vertical (top/bottom) gap measurements
 * from the active bounding box to the nearest overlapping neighboring items
 * (components, CAD assets, rails, ducts) or optionally to the mounting plate edges.
 */
export function computeDynamicDistances(
  activeBox: RectBoundsMm,
  targets: AlignmentTargetBox[],
  plateBounds?: RectBoundsMm,
  minGapMm = 0.5
): DynamicDistanceMeasurement[] {
  const results: DynamicDistanceMeasurement[] = [];
  const activeCenterX = (activeBox.left + activeBox.right) / 2;
  const activeCenterY = (activeBox.bottom + activeBox.top) / 2;

  let bestLeft: DynamicDistanceMeasurement | null = null;
  let bestRight: DynamicDistanceMeasurement | null = null;
  let bestTop: DynamicDistanceMeasurement | null = null;
  let bestBottom: DynamicDistanceMeasurement | null = null;

  for (const t of targets) {
    // Check vertical overlap for horizontal (left/right) measurements
    const ovBottom = Math.max(activeBox.bottom, t.bottom);
    const ovTop = Math.min(activeBox.top, t.top);
    if (ovTop > ovBottom) {
      const axisY = (ovBottom + ovTop) / 2;

      // Neighbor to the left
      if (t.right <= activeBox.left + 0.01) {
        const gap = activeBox.left - t.right;
        if (gap >= minGapMm && (!bestLeft || gap < bestLeft.distanceMm)) {
          bestLeft = {
            orientation: "horizontal",
            side: "left",
            start: t.right,
            end: activeBox.left,
            axisCoord: axisY,
            distanceMm: gap,
            targetKind: t.kind,
          };
        }
      }

      // Neighbor to the right
      if (t.left >= activeBox.right - 0.01) {
        const gap = t.left - activeBox.right;
        if (gap >= minGapMm && (!bestRight || gap < bestRight.distanceMm)) {
          bestRight = {
            orientation: "horizontal",
            side: "right",
            start: activeBox.right,
            end: t.left,
            axisCoord: axisY,
            distanceMm: gap,
            targetKind: t.kind,
          };
        }
      }
    }

    // Check horizontal overlap for vertical (top/bottom) measurements
    const ovLeft = Math.max(activeBox.left, t.left);
    const ovRight = Math.min(activeBox.right, t.right);
    if (ovRight > ovLeft) {
      const axisX = (ovLeft + ovRight) / 2;

      // Neighbor above (higher Y)
      if (t.bottom >= activeBox.top - 0.01) {
        const gap = t.bottom - activeBox.top;
        if (gap >= minGapMm && (!bestTop || gap < bestTop.distanceMm)) {
          bestTop = {
            orientation: "vertical",
            side: "top",
            start: activeBox.top,
            end: t.bottom,
            axisCoord: axisX,
            distanceMm: gap,
            targetKind: t.kind,
          };
        }
      }

      // Neighbor below (lower Y)
      if (t.top <= activeBox.bottom + 0.01) {
        const gap = activeBox.bottom - t.top;
        if (gap >= minGapMm && (!bestBottom || gap < bestBottom.distanceMm)) {
          bestBottom = {
            orientation: "vertical",
            side: "bottom",
            start: t.top,
            end: activeBox.bottom,
            axisCoord: axisX,
            distanceMm: gap,
            targetKind: t.kind,
          };
        }
      }
    }
  }

  // Fallback to mounting plate edges when no neighboring component exists on that side
  if (plateBounds) {
    if (!bestLeft && activeBox.left > plateBounds.left + minGapMm) {
      bestLeft = {
        orientation: "horizontal",
        side: "left",
        start: plateBounds.left,
        end: activeBox.left,
        axisCoord: activeCenterY,
        distanceMm: activeBox.left - plateBounds.left,
        targetKind: "plate",
      };
    }
    if (!bestRight && plateBounds.right > activeBox.right + minGapMm) {
      bestRight = {
        orientation: "horizontal",
        side: "right",
        start: activeBox.right,
        end: plateBounds.right,
        axisCoord: activeCenterY,
        distanceMm: plateBounds.right - activeBox.right,
        targetKind: "plate",
      };
    }
    if (!bestTop && plateBounds.top > activeBox.top + minGapMm) {
      bestTop = {
        orientation: "vertical",
        side: "top",
        start: activeBox.top,
        end: plateBounds.top,
        axisCoord: activeCenterX,
        distanceMm: plateBounds.top - activeBox.top,
        targetKind: "plate",
      };
    }
    if (!bestBottom && activeBox.bottom > plateBounds.bottom + minGapMm) {
      bestBottom = {
        orientation: "vertical",
        side: "bottom",
        start: plateBounds.bottom,
        end: activeBox.bottom,
        axisCoord: activeCenterX,
        distanceMm: activeBox.bottom - plateBounds.bottom,
        targetKind: "plate",
      };
    }
  }

  if (bestLeft) results.push(bestLeft);
  if (bestRight) results.push(bestRight);
  if (bestTop) results.push(bestTop);
  if (bestBottom) results.push(bestBottom);

  return results;
}

/**
 * Computes deduplicated horizontal and vertical gap measurements across ALL
 * items on the canvas without requiring any selection.
 * - Horizontal: nearest overlapping right neighbor for each item.
 * - Vertical: nearest overlapping top neighbor for each item, deduplicated per
 *   target & vertical band so a row of components below a shared duct renders
 *   one clean centered dimension line instead of repeated labels.
 */
export function computeAllDynamicDistances(
  targets: AlignmentTargetBox[],
  minGapMm = 1
): DynamicDistanceMeasurement[] {
  // Exclude rails that are overlapped by components/CAD so bare rails don't add noisy gaps
  const nonRailBoxes = targets.filter((t) => t.kind !== "rail");
  const visibleBoxes = targets.filter((t) => {
    if (t.kind !== "rail") return true;
    const hasMountedItem = nonRailBoxes.some(
      (b) =>
        b.right > t.left &&
        b.left < t.right &&
        b.top > t.bottom &&
        b.bottom < t.top
    );
    return !hasMountedItem;
  });

  const horizontalMeasurements: DynamicDistanceMeasurement[] = [];
  const verticalGroups = new Map<
    string,
    {
      start: number;
      end: number;
      minAxisX: number;
      maxAxisX: number;
      distanceMm: number;
      targetKind: AlignmentTargetBox["kind"];
    }
  >();

  for (const a of visibleBoxes) {
    // 1. Nearest overlapping right neighbor
    let bestRight: {
      target: AlignmentTargetBox;
      gap: number;
      axisY: number;
    } | null = null;

    // 2. Nearest overlapping top neighbor
    let bestTop: {
      target: AlignmentTargetBox;
      gap: number;
      axisX: number;
    } | null = null;

    for (const b of visibleBoxes) {
      if (b.id === a.id) continue;

      // Vertical overlap -> horizontal gap (a -> b to the right)
      const ovBottom = Math.max(a.bottom, b.bottom);
      const ovTop = Math.min(a.top, b.top);
      if (ovTop > ovBottom && b.left >= a.right - 0.01) {
        const gap = b.left - a.right;
        if (gap >= minGapMm && (!bestRight || gap < bestRight.gap)) {
          bestRight = {
            target: b,
            gap,
            axisY: (ovBottom + ovTop) / 2,
          };
        }
      }

      // Horizontal overlap -> vertical gap (a -> b above)
      const ovLeft = Math.max(a.left, b.left);
      const ovRight = Math.min(a.right, b.right);
      if (ovRight > ovLeft && b.bottom >= a.top - 0.01) {
        const gap = b.bottom - a.top;
        if (gap >= minGapMm && (!bestTop || gap < bestTop.gap)) {
          bestTop = {
            target: b,
            gap,
            axisX: (ovLeft + ovRight) / 2,
          };
        }
      }
    }

    if (bestRight) {
      const start = a.right;
      const end = bestRight.target.left;
      const isDuplicate = horizontalMeasurements.some(
        (m) =>
          Math.abs(m.start - start) < 0.5 &&
          Math.abs(m.end - end) < 0.5 &&
          Math.abs(m.axisCoord - bestRight!.axisY) < 20
      );
      if (!isDuplicate) {
        horizontalMeasurements.push({
          orientation: "horizontal",
          side: "right",
          start,
          end,
          axisCoord: bestRight.axisY,
          distanceMm: bestRight.gap,
          targetKind: bestRight.target.kind,
        });
      }
    }

    if (bestTop) {
      const start = a.top;
      const end = bestTop.target.bottom;
      const groupKey = `${bestTop.target.id}:${Math.round(start)}:${Math.round(end)}`;
      const existing = verticalGroups.get(groupKey);
      if (existing) {
        existing.minAxisX = Math.min(existing.minAxisX, bestTop.axisX);
        existing.maxAxisX = Math.max(existing.maxAxisX, bestTop.axisX);
      } else {
        verticalGroups.set(groupKey, {
          start,
          end,
          minAxisX: bestTop.axisX,
          maxAxisX: bestTop.axisX,
          distanceMm: bestTop.gap,
          targetKind: bestTop.target.kind,
        });
      }
    }
  }

  const verticalMeasurements: DynamicDistanceMeasurement[] = Array.from(
    verticalGroups.values()
  ).map((g) => ({
    orientation: "vertical",
    side: "top",
    start: g.start,
    end: g.end,
    axisCoord: (g.minAxisX + g.maxAxisX) / 2,
    distanceMm: g.distanceMm,
    targetKind: g.targetKind,
  }));

  return [...horizontalMeasurements, ...verticalMeasurements];
}

/**
 * Computes full CAD dynamic measurements for the 2D panel canvas:
 * - Horizontal: inter-item gaps (including ducts and components)
 * - Vertical (placed on the left side of the canvas in 3 columns):
 *   1) interItemGaps: gap between consecutive vertical rows (components & ducts)
 *   2) outerToOuter: outer top edge of topmost item to outer bottom edge of bottommost item
 *   3) topToCenters: from topmost plate edge down to the vertical centerline of each row
 */
export function computePanelDynamicMeasures(
  targets: AlignmentTargetBox[],
  plateBounds: RectBoundsMm,
  minGapMm = 1
): PanelDynamicMeasureResult {
  const nonRailBoxes = targets.filter((t) => t.kind !== "rail");
  const visibleBoxes = targets.filter((t) => {
    if (t.kind !== "rail") return true;
    const hasMountedItem = nonRailBoxes.some(
      (b) =>
        b.right > t.left &&
        b.left < t.right &&
        b.top > t.bottom &&
        b.bottom < t.top
    );
    return !hasMountedItem;
  });

  // 1. Horizontal gaps (including between ducts and components)
  const horizontal: DynamicDistanceMeasurement[] = [];
  for (const a of visibleBoxes) {
    let bestRight: {
      target: AlignmentTargetBox;
      gap: number;
      axisY: number;
    } | null = null;

    for (const b of visibleBoxes) {
      if (b.id === a.id) continue;
      const ovBottom = Math.max(a.bottom, b.bottom);
      const ovTop = Math.min(a.top, b.top);
      if (ovTop > ovBottom && b.left >= a.right - 0.01) {
        const gap = b.left - a.right;
        if (gap >= minGapMm && (!bestRight || gap < bestRight.gap)) {
          bestRight = {
            target: b,
            gap,
            axisY: (ovBottom + ovTop) / 2,
          };
        }
      }
    }

    if (bestRight) {
      const start = a.right;
      const end = bestRight.target.left;
      const isDuplicate = horizontal.some(
        (m) =>
          Math.abs(m.start - start) < 0.5 &&
          Math.abs(m.end - end) < 0.5 &&
          Math.abs(m.axisCoord - bestRight!.axisY) < 20
      );
      if (!isDuplicate) {
        horizontal.push({
          orientation: "horizontal",
          side: "right",
          start,
          end,
          axisCoord: bestRight.axisY,
          distanceMm: bestRight.gap,
          targetKind: bestRight.target.kind,
        });
      }
    }
  }

  // 2. Vertical left-side dimensions (cluster items into horizontal row bands)
  // Exclude tall vertical side-ducts from row-band clustering so they don't merge all rows together
  const rowCandidates = visibleBoxes.filter((b) => {
    if (b.kind !== "duct") return true;
    const w = b.right - b.left;
    const h = b.top - b.bottom;
    return h <= w * 1.8;
  });
  const bandSource = rowCandidates.length > 0 ? rowCandidates : visibleBoxes;

  // Sort from top to bottom (highest top Y first)
  const sorted = [...bandSource].sort((a, b) => b.top - a.top);
  const bands: Array<{
    top: number;
    bottom: number;
    centerY: number;
    leftmostX: number;
    rightmostX: number;
    topLeftX: number;
    bottomLeftX: number;
  }> = [];

  for (const item of sorted) {
    // Find an existing band whose vertical range overlaps with this item
    const match = bands.find(
      (band) => item.top > band.bottom + 1 && item.bottom < band.top - 1
    );
    if (match) {
      if (item.top > match.top) {
        match.top = item.top;
        match.topLeftX = item.left;
      }
      if (item.bottom < match.bottom) {
        match.bottom = item.bottom;
        match.bottomLeftX = item.left;
      }
      match.centerY = (match.top + match.bottom) / 2;
      match.leftmostX = Math.min(match.leftmostX, item.left);
      match.rightmostX = Math.max(match.rightmostX, item.right);
    } else {
      bands.push({
        top: item.top,
        bottom: item.bottom,
        centerY: (item.top + item.bottom) / 2,
        leftmostX: item.left,
        rightmostX: item.right,
        topLeftX: item.left,
        bottomLeftX: item.left,
      });
    }
  }

  // Ensure bands remain sorted top-to-bottom
  bands.sort((a, b) => b.centerY - a.centerY);

  // Add left & right plate margins for each band (so technician knows distance from plate edge to first/last part)
  for (const band of bands) {
    const leftGap = band.leftmostX - plateBounds.left;
    if (leftGap >= minGapMm) {
      const alreadyCovered = horizontal.some(
        (m) =>
          Math.abs(m.end - band.leftmostX) < 0.5 &&
          Math.abs(m.axisCoord - band.centerY) < 20
      );
      if (!alreadyCovered) {
        horizontal.push({
          orientation: "horizontal",
          side: "left",
          start: plateBounds.left,
          end: band.leftmostX,
          axisCoord: band.centerY,
          distanceMm: leftGap,
          targetKind: "plate",
        });
      }
    }
    const rightGap = plateBounds.right - band.rightmostX;
    if (rightGap >= minGapMm) {
      const alreadyCovered = horizontal.some(
        (m) =>
          Math.abs(m.start - band.rightmostX) < 0.5 &&
          Math.abs(m.axisCoord - band.centerY) < 20
      );
      if (!alreadyCovered) {
        horizontal.push({
          orientation: "horizontal",
          side: "right",
          start: band.rightmostX,
          end: plateBounds.right,
          axisCoord: band.centerY,
          distanceMm: rightGap,
          targetKind: "plate",
        });
      }
    }
  }

  // Top horizontal outer-to-outer span across all visible items
  const horizontalTopOuter: TopHorizontalOuterDimension | null =
    visibleBoxes.length > 0
      ? (() => {
          const leftmost = visibleBoxes.reduce(
            (acc, b) => (b.left < acc.left ? b : acc),
            visibleBoxes[0]
          );
          const rightmost = visibleBoxes.reduce(
            (acc, b) => (b.right > acc.right ? b : acc),
            visibleBoxes[0]
          );
          const span = rightmost.right - leftmost.left;
          if (span < minGapMm) return null;
          return {
            leftX: leftmost.left,
            rightX: rightmost.right,
            distanceMm: span,
            leftTopY: leftmost.top,
            rightTopY: rightmost.top,
          };
        })()
      : null;

  // Column 1: Top plate margin + gaps between consecutive bands + bottom plate margin
  const interItemGaps: LeftVerticalDimensions["interItemGaps"] = [];
  if (bands.length > 0) {
    const topMargin = plateBounds.top - bands[0].top;
    if (topMargin >= minGapMm) {
      interItemGaps.push({
        fromY: plateBounds.top,
        toY: bands[0].top,
        distanceMm: topMargin,
        upperLeftX: plateBounds.left,
        lowerLeftX: bands[0].leftmostX,
        isPlateMargin: true,
      });
    }
  }
  for (let i = 0; i < bands.length - 1; i++) {
    const upper = bands[i];
    const lower = bands[i + 1];
    const gap = upper.bottom - lower.top;
    if (gap >= minGapMm) {
      interItemGaps.push({
        fromY: upper.bottom,
        toY: lower.top,
        distanceMm: gap,
        upperLeftX: upper.leftmostX,
        lowerLeftX: lower.leftmostX,
      });
    }
  }
  if (bands.length > 0) {
    const last = bands[bands.length - 1];
    const bottomMargin = last.bottom - plateBounds.bottom;
    if (bottomMargin >= minGapMm) {
      interItemGaps.push({
        fromY: last.bottom,
        toY: plateBounds.bottom,
        distanceMm: bottomMargin,
        upperLeftX: last.leftmostX,
        lowerLeftX: plateBounds.left,
        isPlateMargin: true,
      });
    }
  }

  // Column 2: Outer-to-outer span (titik luar paling atas ke titik luar paling bawah)
  const outerToOuter: LeftVerticalDimensions["outerToOuter"] =
    bands.length > 0
      ? (() => {
          const topmost = bands.reduce((acc, b) => (b.top > acc.top ? b : acc), bands[0]);
          const bottommost = bands.reduce((acc, b) => (b.bottom < acc.bottom ? b : acc), bands[0]);
          const span = topmost.top - bottommost.bottom;
          if (span < minGapMm) return null;
          return {
            topY: topmost.top,
            bottomY: bottommost.bottom,
            distanceMm: span,
            topLeftX: topmost.topLeftX,
            bottomLeftX: bottommost.bottomLeftX,
          };
        })()
      : null;

  // Column 3: From top edge (plate top) down to the vertical center of each band
  const topToCenters: LeftVerticalDimensions["topToCenters"] = bands
    .map((band) => ({
      fromTopY: plateBounds.top,
      centerY: band.centerY,
      distanceMm: plateBounds.top - band.centerY,
      targetLeftX: band.leftmostX,
      targetRightX: band.rightmostX,
    }))
    .filter((entry) => entry.distanceMm >= minGapMm);

  return {
    horizontal,
    horizontalTopOuter,
    verticalLeft: {
      interItemGaps,
      outerToOuter,
      topToCenters,
    },
  };
}
