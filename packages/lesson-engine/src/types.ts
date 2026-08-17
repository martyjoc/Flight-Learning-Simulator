import type { SimSnapshot } from "@fls/sim-core";

export type LessonStatus = "running" | "passed" | "failed" | "aborted";
export type LessonKind = "ground" | "flight" | "sandbox";
export type FlightMode =
  | "hold"
  | "airspeed"
  | "climb"
  | "descent"
  | "turn"
  | "combined"
  | "axis-demo"
  | "energy"
  | "stall-recovery"
  | "circuit"
  | "course"
  | "free";

export interface CoachCue {
  id: string;
  severity: "info" | "hint" | "warn";
  message: string;
}

export interface ObjectiveProgress {
  id: string;
  label: string;
  progress: number;
  complete: boolean;
}

export interface FlightInitial {
  altMslFt: number;
  iasKts: number;
  headingTrueDeg: number;
  throttle: number;
  stabilityAssist: number;
  onGround?: boolean;
  windFromDegTrue?: number;
  windSpeedKts?: number;
  windGustKts?: number;
  bankDeg?: number;
  pitchDeg?: number;
  xM?: number;
  zM?: number;
}

/** Shared catalog metadata for hub / gates. */
export interface LessonMeta {
  id: string;
  moduleId: string;
  title: string;
  kind: LessonKind;
  summary: string;
  estMinutes: number;
  /** Prior lesson id, or null if first in path. PROF can also unlock module. */
  requires: string | null;
  /** Alternative unlock: any of these passed. */
  requiresAny?: string[];
}

export interface FlightLessonDef extends LessonMeta {
  kind: "flight" | "sandbox";
  mode: FlightMode;
  briefing: string[];
  initial: FlightInitial;
  /** Soft fail band from active altitude target. */
  hardFailAltFt: number;
  params: FlightParams;
}

export interface FlightParams {
  /** Hold / capture altitude target. */
  targetAltMslFt?: number;
  altToleranceFt?: number;
  holdSeconds?: number;
  bankToleranceDeg?: number;
  headingToleranceDeg?: number;
  iasMinKts?: number;
  iasMaxKts?: number;
  /** Climb/descent target altitude. */
  captureAltMslFt?: number;
  climbIasMinKts?: number;
  climbIasMaxKts?: number;
  minClimbFpm?: number;
  minDescentFpm?: number;
  levelOffVsFpm?: number;
  levelOffWindowS?: number;
  /** Turns */
  targetBankMinDeg?: number;
  targetBankMaxDeg?: number;
  turnHeadingDeltaDeg?: number;
  rolloutToleranceDeg?: number;
  /** Axis demo: required axes with hold time */
  axisHoldSeconds?: number;
  /** If true, leaving the hold band resets accumulated good time. */
  holdContinuous?: boolean;
  /** Energy-trade lesson: required IAS drop from start (pitch up). */
  energyDropKts?: number;
  /** Energy-trade lesson: required IAS rise from the low point (pitch down). */
  energyRiseKts?: number;
  /** Stall recovery: max altitude lost from the stall break. */
  maxAltLossFt?: number;
  /** Stall warning must be held this long before recovery counts. 0 = first indication. */
  stallHoldSeconds?: number;
  /** Allow runway contact (takeoff / landing / circuit). */
  allowGround?: boolean;
  /** Circuit lesson: where the player is spawned in the pattern. */
  circuitStart?: "ground" | "upwind" | "downwind" | "final";
  /** Circuit lesson: when the lesson is complete. */
  circuitEnd?: "climbout" | "downwind" | "final" | "landing" | "goaround" | "goaround-then-land";
  patternAltMslFt?: number;
  rotateMinKts?: number;
  maxTouchdownFpm?: number;
  runwayHeadingDeg?: number;
  /** Seconds to stay on the runway after first contact before the landing counts (bounce check). */
  settleSeconds?: number;
  /** Scored hoop-course id (`courseForLesson` / `SB-hoops-*`). */
  courseId?: string;
}

export interface GroundLessonDef extends LessonMeta {
  kind: "ground";
  briefing: string[];
  /** Ground page component key */
  groundType: "welcome" | "axes-quiz" | "instruments-quiz" | "checklist" | "proficiency" | "crosswind-quiz";
}

export type AnyLessonDef = FlightLessonDef | GroundLessonDef;

export interface LessonRuntime {
  def: FlightLessonDef;
  status: LessonStatus;
  elapsedS: number;
  /** Generic accumulator (hold time, good bank time, etc.) */
  holdAccumS: number;
  bestHoldS: number;
  phase: number;
  phaseData: Record<string, number>;
  cues: CoachCue[];
  objectives: ObjectiveProgress[];
  score: number;
  samples: { t: number; altFt: number; iasKts: number; bankDeg: number; hdg: number }[];
}

export type FlightUpdate = (runtime: LessonRuntime, snap: SimSnapshot, dt: number) => LessonRuntime;
