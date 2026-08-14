/**
 * Shared YPJT 06 left-hand circuit geometry.
 *
 * alongM: + toward the 06 departure / upwind; 0 at the ARP; − on the 06 approach.
 *   HUD "TO 06" is |alongM| when inbound (alongM < 0), or +alongM past the numbers.
 * rightM: + right of the 06 centreline; − left. HUD "LAT" is this value (L/R).
 *
 * Teaching-wide downwind is ~0.6 NM abeam (not the design's 1.0–1.2 NM).
 * Playtests treated 1 NM + sloppy "too close" copy as "I am 6 km out."
 */
import { YPJT_ARP, YPJT_PRIMARY_RUNWAY } from "@fls/config";
import { enuFromAlongRight } from "./math.js";

export const CIRCUIT = {
  runwayHeadingDeg: YPJT_PRIMARY_RUNWAY.headingsTrueDeg[0],
  fieldElevFt: YPJT_ARP.elevFt,
  patternAltMslFt: 1100,
  /** Schematic painted strip — scene and landing score share these. */
  runwayLengthM: 1400,
  runwayWidthM: 40,
  /** On the grey: half width + 2 m. Grass beyond this does not count. */
  stripHalfWidthM: 22,
  stripHalfLengthM: 720,
  /** Left-hand downwind band (rightM is negative). */
  downwindRightMaxM: -700,
  downwindRightMinM: -1700,
  downwindIdealRightM: -1100,
  /** Crosswind is "wide enough" once left of this. */
  crosswindReadyRightM: -550,
  lineupAbsRightM: 80,
  centerlineAbsM: 25,
  /** Must be more negative than this before base / inbound final. */
  baseGateAlongM: -2000,
  finalGateAlongM: -2000,
  finalStableAlongMinM: -4500,
  finalStableAlongMaxM: -200,
} as const;

export type LateralBand = "centreline" | "too-close" | "good-left" | "too-wide" | "right";

export function lateralBand(rightM: number): LateralBand {
  if (rightM > CIRCUIT.centerlineAbsM) return "right";
  if (rightM >= -CIRCUIT.centerlineAbsM) return "centreline";
  if (rightM > CIRCUIT.downwindRightMaxM) return "too-close";
  if (rightM < CIRCUIT.downwindRightMinM) return "too-wide";
  return "good-left";
}

export function farEnoughForBase(alongM: number): boolean {
  return alongM < CIRCUIT.baseGateAlongM;
}

export function enoughFinal(alongM: number): boolean {
  return alongM < CIRCUIT.finalGateAlongM;
}

export function onFinalApproach(alongM: number): boolean {
  return alongM < CIRCUIT.finalStableAlongMaxM && alongM > CIRCUIT.finalStableAlongMinM;
}

export function onPaintedRunway(alongM: number, rightM: number): boolean {
  return Math.abs(rightM) <= CIRCUIT.stripHalfWidthM && Math.abs(alongM) <= CIRCUIT.stripHalfLengthM;
}

/** LAT = left/right of the strip. Never use this string for along-track distance. */
export function describeLateral(rightM: number): string {
  if (Math.abs(rightM) < CIRCUIT.centerlineAbsM) return "LAT CL (on the centreline)";
  const side = rightM > 0 ? "right" : "left";
  const abbr = rightM > 0 ? "R" : "L";
  return `LAT ${Math.round(Math.abs(rightM))}${abbr} (${Math.round(Math.abs(rightM))} m ${side} of the strip)`;
}

/** TO 06 = distance along the runway axis to the 06 numbers. */
export function describeTo06(alongM: number): string {
  if (alongM < 0) return `TO 06 ${Math.round(-alongM)} m (to the 06 numbers)`;
  return `TO 06 +${Math.round(alongM)} m (past the numbers, departure end)`;
}

export function positionOnCircuit(
  alongM: number,
  rightM: number,
  headingTrueDeg = CIRCUIT.runwayHeadingDeg,
): { x: number; z: number } {
  return enuFromAlongRight(alongM, rightM, headingTrueDeg);
}

export interface CircuitGhostPoint {
  x: number;
  y: number;
  z: number;
  name: string;
}

/** Faint pattern ribbon for early circuit lessons (M3-L02–L04). */
export function circuitGhostWaypoints(): CircuitGhostPoint[] {
  const ft = 0.3048;
  const yPat = CIRCUIT.patternAltMslFt * ft;
  const yGnd = CIRCUIT.fieldElevFt * ft;
  const left = CIRCUIT.downwindIdealRightM;
  const ext = CIRCUIT.baseGateAlongM;
  const up = 800;
  const hdg = CIRCUIT.runwayHeadingDeg;
  const raw: { along: number; right: number; y: number; name: string }[] = [
    { along: -CIRCUIT.stripHalfLengthM, right: 0, y: yGnd + 2, name: "threshold" },
    { along: up, right: 0, y: yPat, name: "upwind" },
    { along: up, right: left, y: yPat, name: "xwind" },
    { along: 0, right: left, y: yPat, name: "abeam" },
    { along: ext, right: left, y: yPat, name: "downwind-end" },
    { along: ext, right: left * 0.4, y: yPat * 0.78, name: "base" },
    { along: ext, right: 0, y: yPat * 0.55, name: "final-join" },
    { along: -400, right: 0, y: yGnd + 45, name: "short-final" },
    { along: -CIRCUIT.stripHalfLengthM, right: 0, y: yGnd + 2, name: "aim" },
  ];
  return raw.map((p) => {
    const { x, z } = enuFromAlongRight(p.along, p.right, hdg);
    return { x, y: p.y, z, name: p.name };
  });
}
