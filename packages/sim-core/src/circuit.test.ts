import { describe, expect, it } from "vitest";
import {
  CIRCUIT,
  circuitGhostWaypoints,
  describeLateral,
  describeTo06,
  enoughFinal,
  farEnoughForBase,
  lateralBand,
  onPaintedRunway,
  positionOnCircuit,
} from "./circuit.js";
import { enuAlongRight, enuFromAlongRight } from "./math.js";

describe("YPJT circuit geometry", () => {
  it("enuFromAlongRight inverts enuAlongRight", () => {
    const { x, z } = enuFromAlongRight(-2000, -1100, 60);
    const back = enuAlongRight(x, z, 60);
    expect(back.alongM).toBeCloseTo(-2000, 6);
    expect(back.rightM).toBeCloseTo(-1100, 6);
  });

  it("classifies LAT (abeam offset) separately from TO 06 (along-track)", () => {
    expect(lateralBand(-20)).toBe("centreline");
    expect(lateralBand(-200)).toBe("too-close");
    expect(lateralBand(-1100)).toBe("good-left");
    expect(lateralBand(-2200)).toBe("too-wide");
    expect(lateralBand(180)).toBe("right");

    expect(farEnoughForBase(-400)).toBe(false);
    expect(farEnoughForBase(-2100)).toBe(true);
    expect(enoughFinal(-800)).toBe(false);
    expect(enoughFinal(CIRCUIT.finalGateAlongM - 1)).toBe(true);
  });

  it("coach phrases never mix LAT with along-track distance", () => {
    expect(describeLateral(-1100)).toMatch(/LAT 1100L/);
    expect(describeLateral(-1100)).not.toMatch(/TO 06/);
    expect(describeTo06(-2000)).toMatch(/TO 06 2000/);
    expect(describeTo06(-2000)).not.toMatch(/LAT/);
  });

  it("painted runway matches the grey strip, not the grass", () => {
    expect(onPaintedRunway(0, 0)).toBe(true);
    expect(onPaintedRunway(0, 18)).toBe(true);
    expect(onPaintedRunway(0, 30)).toBe(false);
    expect(onPaintedRunway(800, 0)).toBe(false);
  });

  it("ghost path stays left of 06 and extends ~2 km before inbound", () => {
    const pts = circuitGhostWaypoints();
    expect(pts.length).toBeGreaterThan(5);
    const abeam = pts.find((p) => p.name === "abeam")!;
    const end = pts.find((p) => p.name === "downwind-end")!;
    const join = pts.find((p) => p.name === "final-join")!;
    const abeamR = enuAlongRight(abeam.x, abeam.z, 60);
    const endR = enuAlongRight(end.x, end.z, 60);
    const joinR = enuAlongRight(join.x, join.z, 60);
    expect(abeamR.rightM).toBeCloseTo(CIRCUIT.downwindIdealRightM, 4);
    expect(endR.alongM).toBeCloseTo(CIRCUIT.baseGateAlongM, 4);
    expect(joinR.alongM).toBeCloseTo(CIRCUIT.finalGateAlongM, 4);
    expect(Math.abs(joinR.rightM)).toBeLessThan(5);
  });

  it("positionOnCircuit places the M3-L03-style downwind abeam spawn", () => {
    const p = positionOnCircuit(0, -1200);
    const r = enuAlongRight(p.x, p.z, 60);
    expect(r.alongM).toBeCloseTo(0, 5);
    expect(r.rightM).toBeCloseTo(-1200, 5);
  });
});
