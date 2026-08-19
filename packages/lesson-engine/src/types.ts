import type { SimSnapshot } from "@fls/sim-core";

export type LessonStatus = "running" | "passed" | "failed" | "aborted";
export type LessonKind = "ground" | "flight" | "sandbox";

/** Shown after pass/fail so the next attempt has a specific correction. */
export interface CorrectionCard {
  outcome: "passed" | "failed";
  failedObjectiveId?: string;
  whatHappened: string;
  whatToChange: string;
  controls?: string;
  /** Power/pitch pictures that were off for more than a couple of seconds. */
  tips?: string[];
}

export interface QuizQuestion {
  q: string;
  options: string[];
  answer: number;
}

export interface PreflightQuiz {
  title: string;
  passFraction: number;
  questions: QuizQuestion[];
}

/** One scored point inside a compound round. */
export interface LessonStage {
  id: string;
  label: string;
  mode: FlightMode;
  briefing?: string[];
  initial?: FlightInitial;
  /** If true, the aircraft is reset to `initial` when this stage begins. */
  respawn?: boolean;
  hardFailAltFt?: number;
  params: FlightParams;
}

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
  /** Optional challenge — never gates the next required round. */
  challenge?: boolean;
}

export interface FlightLessonDef extends LessonMeta {
  kind: "flight" | "sandbox";
  mode: FlightMode;
  briefing: string[];
  initial: FlightInitial;
  /** Soft fail band from active altitude target. */
  hardFailAltFt: number;
  params: FlightParams;
  /** 2–3 scored points in one round. Omitted on single-idea / test building-block lessons. */
  stages?: LessonStage[];
  /** First fail on this attempt offers retry-from-stage instead of only full reset. */
  allowStageRetry?: boolean;
  /** Short quiz before the aircraft is live (e.g. crosswind ideas). */
  preflightQuiz?: PreflightQuiz;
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
  /** Minimum flap lever 0–1 (two notches ≈ 0.66). */
  flapsMin?: number;
  /** If true, landing without flaps still passes but is called out. If omitted and flapsMin is set, landing fails. */
  flapsTeach?: boolean;
}

export interface GroundLessonDef extends LessonMeta {
  kind: "ground";
  briefing: string[];
  /** Ground page component key */
  groundType:
    | "welcome"
    | "axes-quiz"
    | "instruments-quiz"
    | "checklist"
    | "proficiency"
    | "crosswind-quiz"
    | "ground-school";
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
  correction?: CorrectionCard;
  /** Index into `def.stages` (0 when the lesson has no stages). */
  stageIndex: number;
  /** Incremented when the aircraft should snap to the current stage spawn. */
  stageSpawnSeq: number;
  /** True after a fail when the player may retry only this stage. */
  stageRetryAvailable: boolean;
  /** Set when the next stage respawns — UI pauses for a “Part N complete” card. */
  stageIntro?: StageIntro;
  /** Seconds spent off each power-picture target (see powerPicture.ts). */
  powerMissSec?: Record<string, number>;
  practiceLevel?: "easy" | "medium" | "advanced";
}

export interface StageIntro {
  completedPart: number;
  completedLabel: string;
  nextPart: number;
  nextLabel: string;
  briefing: string[];
}

export type FlightUpdate = (runtime: LessonRuntime, snap: SimSnapshot, dt: number) => LessonRuntime;
