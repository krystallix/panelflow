import { describe, expect, it } from "vitest";
import {
  buildAlignmentTargetBoxes,
  computeAlignmentGuides,
  computeAllDynamicDistances,
  computeDynamicDistances,
  computePanelDynamicMeasures,
  type AlignmentTargetBox,
} from "@/lib/alignment-guides";
import type { CustomCadAsset, DinRail, PlacedComponent, WireDuct } from "@/types/panel";

describe("alignment-guides", () => {
  it("computes horizontal and vertical alignment guides with snap", () => {
    const targets: AlignmentTargetBox[] = [
      {
        id: "comp-1",
        kind: "component",
        left: 20,
        right: 80,
        centerX: 50,
        top: 100,
        bottom: 20,
        centerY: 60,
      },
    ];

    // Near center X (centerX: 52, target: 50) -> should snap to 50
    const resX = computeAlignmentGuides(
      {
        xMm: 52,
        yMm: 200,
        widthMm: 40,
        heightMm: 60,
      },
      targets,
      3.5
    );

    expect(resX.snappedX).toBe(true);
    expect(resX.xMm).toBe(50);
    expect(resX.guides.some((g) => g.orientation === "vertical" && g.coordinate === 50)).toBe(true);

    // Near left edge (left: 21 -> xMm = 21 + 20 = 41, target left: 20 -> snapped xMm = 40)
    const resLeft = computeAlignmentGuides(
      {
        xMm: 41,
        yMm: 200,
        widthMm: 40,
        heightMm: 60,
      },
      targets,
      3.5
    );

    expect(resLeft.snappedX).toBe(true);
    expect(resLeft.xMm).toBe(40);
    expect(resLeft.guides.some((g) => g.orientation === "vertical" && g.coordinate === 20)).toBe(true);

    // Near center Y (centerY: 62, target: 60) -> should snap to 60
    const resY = computeAlignmentGuides(
      {
        xMm: 300,
        yMm: 62,
        widthMm: 40,
        heightMm: 60,
      },
      targets,
      3.5
    );

    expect(resY.snappedY).toBe(true);
    expect(resY.yMm).toBe(60);
    expect(resY.guides.some((g) => g.orientation === "horizontal" && g.coordinate === 60)).toBe(true);
  });

  it("builds target boxes from components, cadAssets, rails, ducts excluding specified ids", () => {
    const components: PlacedComponent[] = [
      {
        id: "c1",
        templateId: "contactor",
        name: "KM1",
        xMm: 0,
        yMm: 50,
        zMm: 0,
        widthMm: 45,
        heightMm: 85,
        depthMm: 75,
        color: "#fff",
        accentColor: "#000",
        railId: null,
        pins: [],
      },
    ];

    const cadAssets: CustomCadAsset[] = [
      {
        id: "cad1",
        name: "VFD",
        fileName: "vfd.step",
        format: "obj",
        sourceUnit: "mm",
        xMm: 100,
        yMm: 50,
        zMm: 0,
        boundingBoxMm: { w: 60, h: 120, d: 80 },
        pins: [],
      },
    ];

    const rails: DinRail[] = [
      {
        id: "r1",
        name: "Rail 1",
        xMm: 0,
        yMm: 0,
        lengthMm: 400,
      },
    ];

    const ducts: WireDuct[] = [
      {
        id: "d1",
        name: "Duct 1",
        xMm: 0,
        yMm: -100,
        widthMm: 400,
        heightMm: 40,
        depthMm: 60,
        orientation: "horizontal",
      },
    ];

    const boxes = buildAlignmentTargetBoxes(
      components,
      cadAssets,
      rails,
      ducts,
      new Set(["c1"])
    );

    expect(boxes.some((b) => b.id === "c1")).toBe(false);
    expect(boxes.some((b) => b.id === "cad1")).toBe(true);
    expect(boxes.some((b) => b.id === "r1")).toBe(true);
    expect(boxes.some((b) => b.id === "d1")).toBe(true);
    expect(boxes.length).toBe(3);
  });

  it("computes dynamic horizontal and vertical distances to nearest neighbors and plate edges", () => {
    const active = { left: 0, right: 40, bottom: 0, top: 60 };
    const targets: AlignmentTargetBox[] = [
      // Left neighbor at distance 25mm
      { id: "left-1", kind: "component", left: -65, right: -25, bottom: 10, top: 50, centerX: -45, centerY: 30 },
      // Farther left neighbor at distance 80mm (should be ignored)
      { id: "left-2", kind: "component", left: -120, right: -80, bottom: 10, top: 50, centerX: -100, centerY: 30 },
      // Right neighbor at distance 30mm
      { id: "right-1", kind: "component", left: 70, right: 110, bottom: 0, top: 60, centerX: 90, centerY: 30 },
      // Top neighbor at distance 45mm
      { id: "top-1", kind: "duct", left: -20, right: 80, bottom: 105, top: 145, centerX: 30, centerY: 125 },
    ];
    const plateBounds = { left: -200, right: 200, bottom: -100, top: 200 };

    const measurements = computeDynamicDistances(active, targets, plateBounds);
    const bySide = Object.fromEntries(measurements.map((m) => [m.side, m]));

    expect(bySide.left?.distanceMm).toBe(25);
    expect(bySide.left?.orientation).toBe("horizontal");
    expect(bySide.left?.targetKind).toBe("component");

    expect(bySide.right?.distanceMm).toBe(30);
    expect(bySide.right?.orientation).toBe("horizontal");

    expect(bySide.top?.distanceMm).toBe(45);
    expect(bySide.top?.orientation).toBe("vertical");
    expect(bySide.top?.targetKind).toBe("duct");

    // Bottom has no neighbor -> falls back to plate bottom (-100), gap = 100mm
    expect(bySide.bottom?.distanceMm).toBe(100);
    expect(bySide.bottom?.orientation).toBe("vertical");
    expect(bySide.bottom?.targetKind).toBe("plate");
  });

  it("computes all inter-component dynamic distances without selection and deduplicates shared vertical bands", () => {
    const targets: AlignmentTargetBox[] = [
      { id: "c1", kind: "component", left: 0, right: 36, bottom: 0, top: 80, centerX: 18, centerY: 40 },
      { id: "c2", kind: "component", left: 56, right: 92, bottom: 0, top: 80, centerX: 74, centerY: 40 },
      // Shared horizontal duct 40mm above both c1 and c2
      { id: "d1", kind: "duct", left: -10, right: 120, bottom: 120, top: 160, centerX: 55, centerY: 140 },
    ];

    const all = computeAllDynamicDistances(targets);
    const horizontal = all.filter((m) => m.orientation === "horizontal");
    const vertical = all.filter((m) => m.orientation === "vertical");

    // Only one horizontal gap between c1 and c2 (20mm)
    expect(horizontal).toHaveLength(1);
    expect(horizontal[0].distanceMm).toBe(20);

    // Deduplicated to one centered vertical gap (40mm) to the shared duct
    expect(vertical).toHaveLength(1);
    expect(vertical[0].distanceMm).toBe(40);
  });

  it("computes horizontal duct-to-component gaps and 3-column left vertical dimensions", () => {
    const targets: AlignmentTargetBox[] = [
      // Top horizontal duct (Y: 200..240, center 220)
      { id: "d-top", kind: "duct", left: -180, right: 180, bottom: 200, top: 240, centerX: 0, centerY: 220 },
      // Vertical side duct to the left of c1 (gap = 20mm)
      { id: "d-left", kind: "duct", left: -220, right: -180, bottom: -100, top: 240, centerX: -200, centerY: 70 },
      // Row of 2 components (Y: 80..160, center 120) -> 40mm below d-top
      { id: "c1", kind: "component", left: -160, right: -100, bottom: 80, top: 160, centerX: -130, centerY: 120 },
      { id: "c2", kind: "component", left: -80, right: -20, bottom: 80, top: 160, centerX: -50, centerY: 120 },
      // Bottom horizontal duct (Y: 0..40, center 20) -> 40mm below c1/c2
      { id: "d-bot", kind: "duct", left: -180, right: 180, bottom: 0, top: 40, centerX: 0, centerY: 20 },
    ];
    const plateBounds = { left: -250, right: 250, bottom: -250, top: 300 };

    const res = computePanelDynamicMeasures(targets, plateBounds);

    // Horizontal includes duct-to-component (d-left -> c1 = 20mm) AND component-to-component (c1 -> c2 = 20mm)
    expect(res.horizontal.length).toBeGreaterThanOrEqual(2);
    expect(res.horizontal.some((m) => m.start === -180 && m.end === -160 && m.distanceMm === 20)).toBe(true);
    expect(res.horizontal.some((m) => m.start === -100 && m.end === -80 && m.distanceMm === 20)).toBe(true);

    // Column 1: inter-item vertical gaps (excluding plate margins: d-top -> row1 = 40mm, row1 -> d-bot = 40mm) + top/bottom margins
    const componentGaps = res.verticalLeft.interItemGaps.filter((g) => !g.isPlateMargin);
    expect(componentGaps).toHaveLength(2);
    expect(componentGaps[0].distanceMm).toBe(40);
    expect(componentGaps[1].distanceMm).toBe(40);
    expect(res.verticalLeft.interItemGaps.some((g) => g.isPlateMargin && g.distanceMm === 60)).toBe(true);

    // Horizontal top outer-to-outer span (d-left.left=-220 to d-top.right=180 => 400mm)
    expect(res.horizontalTopOuter?.distanceMm).toBe(400);

    // Column 2: outer-to-outer (d-top.top=240 to d-bot.bottom=0 => 240mm)
    expect(res.verticalLeft.outerToOuter?.distanceMm).toBe(240);

    // Column 3: from plate top (300) to center of each band (220 -> 80, 120 -> 180, 20 -> 280)
    expect(res.verticalLeft.topToCenters.map((c) => c.distanceMm)).toEqual([80, 180, 280]);
  });
});
