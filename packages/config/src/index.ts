/** Shared constants for Flight Learning Simulator. Units documented per field. */

/** Local ENU origin: Jandakot Airport ARP (approx). Lat/lon WGS84. */
export const YPJT_ARP = {
  icao: "YPJT",
  name: "Jandakot",
  latDeg: -32.0975,
  lonDeg: 115.8811,
  elevFt: 99,
} as const;

/** Nautical mile in meters. */
export const METERS_PER_NM = 1852;

/** Feet to meters. */
export const METERS_PER_FT = 0.3048;

/** Perth region magnetic variation (approx east). Display only; sim uses true. */
export const PERTH_MAG_VAR_DEG_E = 1.5;

/** v1 primary training runway — left circuits. */
export const YPJT_PRIMARY_RUNWAY = {
  id: "06/24",
  headingsTrueDeg: [60, 240] as const,
  circuitDirection: "left" as const,
  patternAltitudeAglFt: 1000,
  lengthM: 1390,
  widthM: 30,
};

/** Aircraft identity (trademark-safe display name). */
export const AIRCRAFT = {
  id: "c172-trainer",
  displayName: "FLS Skytrainer 172",
  classLabel: "Cessna 172-class high-wing trainer",
  emptyMassKg: 767,
  maxTakeoffMassKg: 1111,
  wingAreaM2: 16.2,
  /** Approximate performance targets for flight-model acceptance. */
  vs1Kias: 48,
  vs0Kias: 40,
  vyKias: 74,
  cruiseKias: 100,
  maxRpm: 2700,
} as const;

/** Fixed simulation rate (Hz). */
export const SIM_HZ = 50;
export const SIM_DT = 1 / SIM_HZ;

/** App / content versioning for debug banner. */
export const APP_VERSION = "0.7.0-compound";

/** Short content stamp (lessons + YPJT geometry), not a git hash. */
export const CONTENT_HASH = "m0-m4-12rounds";

/** Disclaimer copy version — bump when legal text changes. */
export const DISCLAIMER_VERSION = "2026-08-12";

export const DISCLAIMER_TEXT = `This is a flight training game for entertainment and skills practice.

It is NOT dual instruction with a qualified instructor.
It is NOT a substitute for real flight training.
It does NOT count toward any pilot licence or rating.
It is NOT CASA- or RA-Aus-approved training.

Flying a real aircraft requires qualified instruction, medical fitness, and current regulations. Always fly with a certified instructor when learning for real.`;
