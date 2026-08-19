import {
  CIRCUIT,
  circuitHoopPhase,
  courseForLesson,
  coursePassed,
  courseScore,
  createCourseTracker,
  describeLateral,
  enuAlongRight,
  enoughFinal,
  farEnoughForBase,
  hoopNavHint,
  lateralBand,
  onFinalApproach,
  onPaintedRunway,
  stepCourseTracker,
  type CourseTracker,
  type SimSnapshot,
} from "@fls/sim-core";
import { baseCue, crosswindCue, downwindCue, finalCue, landingCue } from "./circuitCoach.js";
import { applyPowerDebrief, holdRegime, tickPowerPicture, type PowerRegime } from "./powerPicture.js";
import type {
  CoachCue,
  CorrectionCard,
  FlightInitial,
  FlightLessonDef,
  FlightMode,
  FlightParams,
  LessonRuntime,
  LessonStage,
  ObjectiveProgress,
} from "./types.js";

export function activeStage(runtime: LessonRuntime): LessonStage | undefined {
  return runtime.def.stages?.[runtime.stageIndex];
}

export function activeMode(runtime: LessonRuntime): FlightMode {
  return activeStage(runtime)?.mode ?? runtime.def.mode;
}

export function activeParams(runtime: LessonRuntime): FlightParams {
  return activeStage(runtime)?.params ?? runtime.def.params;
}

export function activeInitial(runtime: LessonRuntime): FlightInitial {
  return activeStage(runtime)?.initial ?? runtime.def.initial;
}

export function activeHardFail(runtime: LessonRuntime): number {
  return activeStage(runtime)?.hardFailAltFt ?? runtime.def.hardFailAltFt;
}

function objKey(runtime: LessonRuntime, id: string): string {
  const stage = activeStage(runtime);
  return stage ? `${stage.id}:${id}` : id;
}

function incompleteObjective(runtime: LessonRuntime): string | undefined {
  return runtime.objectives.find((o) => !o.complete)?.id;
}

function defaultWhatToChange(message: string): string {
  if (/flare|firm|bounce|sink|fpm/i.test(message)) {
    return "Flare is hold-off with S before the wheels meet the paint. Aim to arrive gently, then keep it down.";
  }
  if (/grey runway|LAT|grass|paint/i.test(message)) {
    return "LAT is left/right of the grey strip. Line up on 060 and land on the paint — grass does not count.";
  }
  if (/go around|do not land/i.test(message)) {
    return "This approach is not one to salvage. Full power (Shift or 9), climb attitude (S), fly away.";
  }
  if (/altitude loss|recover sooner/i.test(message)) {
    return "Lower the nose first (W), then add power. Do not try to climb until the horn stops.";
  }
  if (/too high|too far from the lesson altitude/i.test(message)) {
    return "Stay near the lesson altitude. Small pitch, then power — do not chase it with a big dive or zoom.";
  }
  if (/contacted the ground|hit the ground/i.test(message)) {
    return "This lesson is flown in the air. Reset and stay at height, or land only when the lesson asks for it.";
  }
  if (/rings|course finished/i.test(message)) {
    return "Look ahead for the next glow and fly through the disk. A miss still sends you onward — do not turn back.";
  }
  return "Read the coach line, then retry this bit. Small inputs. One thing at a time.";
}

function wrap360(d: number): number {
  let x = d % 360;
  if (x < 0) x += 360;
  return x;
}

function headingDiff(a: number, b: number): number {
  let d = wrap360(b) - wrap360(a);
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

function sample(runtime: LessonRuntime, snap: SimSnapshot): void {
  if (
    runtime.samples.length === 0 ||
    runtime.elapsedS - (runtime.samples[runtime.samples.length - 1]?.t ?? 0) >= 0.5
  ) {
    runtime.samples.push({
      t: runtime.elapsedS,
      altFt: snap.aircraft.altMslFt,
      iasKts: snap.aircraft.iasKts,
      bankDeg: snap.aircraft.bankDeg,
      hdg: snap.aircraft.headingTrueDeg,
    });
  }
}

function setObj(runtime: LessonRuntime, id: string, progress: number, complete: boolean, label?: string): void {
  const o = runtime.objectives.find((x) => x.id === objKey(runtime, id));
  if (!o) return;
  o.progress = Math.min(1, Math.max(0, progress));
  o.complete = complete;
  if (label) {
    const stage = activeStage(runtime);
    o.label = stage ? `${stage.label}: ${label}` : label;
  }
}

function emptyPhaseData(initial: FlightInitial): Record<string, number> {
  return {
    startHdg: initial.headingTrueDeg,
    turned: 0,
    pitchUp: 0,
    pitchDown: 0,
    rollL: 0,
    rollR: 0,
    yawL: 0,
    yawR: 0,
  };
}

function applyStageState(runtime: LessonRuntime, stageIndex: number, keepHoops: boolean): void {
  const hoops: Record<string, number> = {};
  if (keepHoops) {
    for (const key of ["nextHoop", "passedN", "missedN", "courseDone", "hasPos", "px", "py", "pz", "airborne"]) {
      const value = runtime.phaseData[key];
      if (typeof value === "number") hoops[key] = value;
    }
  }
  runtime.stageIndex = stageIndex;
  const params = activeParams(runtime);
  const mode = activeMode(runtime);
  runtime.phase = mode === "circuit" ? circuitStartPhase(params.circuitStart) : 0;
  runtime.holdAccumS = 0;
  runtime.bestHoldS = 0;
  runtime.phaseData = { ...emptyPhaseData(activeInitial(runtime)), ...hoops };
  runtime.stageRetryAvailable = false;
}

export function restartCurrentStage(runtime: LessonRuntime): LessonRuntime {
  applyStageState(runtime, runtime.stageIndex, false);
  runtime.status = "running";
  runtime.correction = undefined;
  runtime.stageIntro = undefined;
  runtime.powerMissSec = {};
  runtime.stageSpawnSeq += 1;
  const stage = activeStage(runtime);
  runtime.cues = [
    {
      id: "retry-stage",
      severity: "info",
      message: stage
        ? `Same bit again — ${stage.label}. ${stage.briefing?.[0] ?? "Watch the coach line."}`
        : "Reset. Watch the coach line and try again.",
    },
  ];
  return runtime;
}

function pass(runtime: LessonRuntime, message: string, minScore = 85): void {
  const stages = runtime.def.stages;
  const idx = runtime.stageIndex;
  if (stages && idx < stages.length - 1) {
    const prefix = `${stages[idx]!.id}:`;
    for (const o of runtime.objectives) {
      if (o.id.startsWith(prefix)) {
        o.complete = true;
        o.progress = 1;
      }
    }
    runtime.score = Math.max(runtime.score, minScore);
    const next = stages[idx + 1]!;
    applyStageState(runtime, idx + 1, !next.respawn);
    runtime.status = "running";
    if (next.respawn) {
      runtime.stageSpawnSeq += 1;
      runtime.stageIntro = {
        completedPart: idx + 1,
        completedLabel: stages[idx]!.label,
        nextPart: idx + 2,
        nextLabel: next.label,
        briefing: next.briefing ?? [next.label],
      };
    }
    runtime.cues = [
      {
        id: "stage",
        severity: "info",
        message: next.respawn
          ? `Part ${idx + 1} complete — ${stages[idx]!.label}.`
          : `${stages[idx]!.label} done. Next: ${next.label}. ${next.briefing?.[0] ?? message}`,
      },
    ];
    return;
  }

  runtime.status = "passed";
  runtime.score = Math.max(runtime.score, minScore);
  runtime.cues = [{ id: "pass", severity: "info", message }];
  runtime.stageRetryAvailable = false;
  runtime.correction = applyPowerDebrief(runtime, {
    outcome: "passed",
    whatHappened: message,
    whatToChange: "Nice. Replay if you want it smoother, or continue to the next round.",
  });
  for (const o of runtime.objectives) {
    o.complete = true;
    o.progress = 1;
  }
}

function fail(runtime: LessonRuntime, message: string, extra?: Partial<CorrectionCard>): void {
  runtime.status = "failed";
  runtime.cues = [{ id: "fail", severity: "warn", message }];
  runtime.stageRetryAvailable = Boolean(runtime.def.stages?.length || runtime.def.allowStageRetry);
  runtime.correction = applyPowerDebrief(runtime, {
    outcome: "failed",
    failedObjectiveId: extra?.failedObjectiveId ?? incompleteObjective(runtime),
    whatHappened: extra?.whatHappened ?? message,
    whatToChange: extra?.whatToChange ?? defaultWhatToChange(message),
    controls: extra?.controls,
  });
}

function isSlowFlight(runtime: LessonRuntime): boolean {
  return (activeParams(runtime).iasMaxKts ?? 120) <= 75;
}

function practiceLevelOf(snap: SimSnapshot): "easy" | "medium" | "advanced" {
  return snap.config.practiceLevel ?? "advanced";
}

function landingFlapsMin(runtime: LessonRuntime, snap?: SimSnapshot): number {
  const level = snap ? practiceLevelOf(snap) : "advanced";
  if (level === "easy") return 0;
  const p = activeParams(runtime);
  if (p.flapsMin != null) return p.flapsMin;
  if (p.flapsTeach) return 2 / 3;
  return 0;
}

function noteLandingFlaps(runtime: LessonRuntime, snap: SimSnapshot): void {
  const min = landingFlapsMin(runtime, snap);
  if (min <= 0) return;
  if (snap.aircraft.onGround) return;
  if (snap.controls.flaps + 0.05 >= min) {
    runtime.phaseData.hadFlaps = 1;
    setObj(runtime, "flaps", 1, true);
  } else {
    setObj(runtime, "flaps", snap.controls.flaps / min, false);
  }
}

function setCues(
  runtime: LessonRuntime,
  snap: SimSnapshot,
  dt: number,
  regime: PowerRegime | null,
  fallback: CoachCue[],
  opts?: { ignoreBank?: boolean },
): void {
  const pic = regime ? tickPowerPicture(runtime, snap, dt, regime, opts) : null;
  if (!pic) {
    runtime.cues = fallback;
    return;
  }
  const rest = fallback.filter((c) => !c.id.startsWith("pp-"));
  const warns = rest.filter((c) => c.severity === "warn");
  const other = rest.filter((c) => c.severity !== "warn");
  runtime.cues = [...warns, pic, ...other].slice(0, 3);
}

function hardFailCheck(runtime: LessonRuntime, snap: SimSnapshot, refAlt: number): boolean {
  const params = activeParams(runtime);
  const mode = activeMode(runtime);
  const groundOk = Boolean(params.allowGround) || mode === "circuit" || mode === "free";
  if (groundOk) {
    const ceiling = (params.patternAltMslFt ?? refAlt) + activeHardFail(runtime);
    if (snap.aircraft.altMslFt > ceiling) {
      fail(runtime, "Too high for this lesson. Reset and stay in the pattern.");
      return true;
    }
    return false;
  }
  const altErr = Math.abs(snap.aircraft.altMslFt - refAlt);
  if (altErr > activeHardFail(runtime)) {
    fail(runtime, "Too far from the lesson altitude band. Reset and try again.");
    return true;
  }
  if (snap.aircraft.onGround && runtime.elapsedS > 2) {
    fail(runtime, "Lesson ended — aircraft contacted the ground. Reset and try again.");
    return true;
  }
  return false;
}

function circuitStartPhase(start: FlightLessonDef["params"]["circuitStart"]): number {
  switch (start) {
    case "upwind":
      return 2;
    case "downwind":
      return 4;
    case "final":
      return 6;
    default:
      return 0;
  }
}

function circuitEndPhase(end: FlightLessonDef["params"]["circuitEnd"]): number {
  switch (end) {
    case "climbout":
      return 2;
    case "downwind":
      return 4;
    case "final":
      return 6;
    case "goaround":
      return 8;
    case "goaround-then-land":
      return 7;
    default:
      return 7;
  }
}

function modeObjectives(
  def: FlightLessonDef,
  mode: FlightMode,
  params: FlightParams,
  practiceLevel: "easy" | "medium" | "advanced" = "advanced",
): ObjectiveProgress[] {
  switch (mode) {
    case "hold":
    case "airspeed":
      return [
        { id: "altitude", label: "Altitude in band", progress: 0, complete: false },
        { id: "secondary", label: mode === "airspeed" ? "Airspeed in band" : "Wings level", progress: 0, complete: false },
        {
          id: "hold",
          label: params.holdContinuous
            ? `Hold continuously (${params.holdSeconds ?? 45}s)`
            : `Accumulate good time (${params.holdSeconds ?? 45}s)`,
          progress: 0,
          complete: false,
        },
      ];
    case "climb":
      return [
        { id: "climb", label: `Climb toward ${params.captureAltMslFt} ft`, progress: 0, complete: false },
        { id: "capture", label: "Capture target altitude", progress: 0, complete: false },
        { id: "level", label: "Level off and hold", progress: 0, complete: false },
      ];
    case "descent":
      return [
        { id: "descend", label: `Descend toward ${params.captureAltMslFt} ft`, progress: 0, complete: false },
        { id: "capture", label: "Capture target altitude", progress: 0, complete: false },
        { id: "level", label: "Level off and hold", progress: 0, complete: false },
      ];
    case "turn":
      return [
        { id: "bank", label: "Establish medium bank (~30°)", progress: 0, complete: false },
        { id: "turn", label: "Turn through ~180°", progress: 0, complete: false },
        { id: "rollout", label: "Roll out wings level on heading", progress: 0, complete: false },
      ];
    case "combined":
      return [
        { id: "p1", label: "Phase 1: climb & level at 2800 ft", progress: 0, complete: false },
        { id: "p2", label: "Phase 2: turn ~90°", progress: 0, complete: false },
        { id: "p3", label: "Phase 3: descend & level at 2200 ft", progress: 0, complete: false },
      ];
    case "axis-demo":
      return [
        { id: "pitch", label: "Pitch up and down", progress: 0, complete: false },
        { id: "roll", label: "Roll left and right", progress: 0, complete: false },
        { id: "yaw", label: "Yaw left and right (rudder)", progress: 0, complete: false },
      ];
    case "energy":
      return [
        { id: "bleed", label: "Pitch up — bleed airspeed", progress: 0, complete: false },
        { id: "gain", label: "Pitch down — regain airspeed", progress: 0, complete: false },
        { id: "recapture", label: "Recapture altitude, wings level", progress: 0, complete: false },
      ];
    case "stall-recovery":
      return [
        {
          id: "warn",
          label:
            (params.stallHoldSeconds ?? 0.8) <= 0.05
              ? "Hear/see the first stall warning"
              : `Hold the stall horn ~${params.stallHoldSeconds ?? 0.8}s`,
          progress: 0,
          complete: false,
        },
        { id: "recover", label: "Lower the nose and add power", progress: 0, complete: false },
        { id: "flyaway", label: "Return to controlled flight", progress: 0, complete: false },
      ];
    case "circuit": {
      const start = circuitStartPhase(params.circuitStart);
      const end = circuitEndPhase(params.circuitEnd);
      const all = [
        { id: "roll", label: "Accelerate on the runway", min: 0 },
        { id: "rotate", label: "Rotate and lift off (~55 kt, S)", min: 1 },
        { id: "climbout", label: "Climb away from the runway", min: 2 },
        { id: "xwind", label: "Left turn onto crosswind", min: 3 },
        { id: "downwind", label: "Establish downwind at pattern height", min: 4 },
        { id: "base", label: "Turn base", min: 5 },
        { id: "final", label: "Line up on final", min: 6 },
        { id: "landing", label: "Flare and touch down", min: 7 },
        { id: "goaround", label: "Go around — power up and climb away", min: 8 },
      ];
      const objs = all
        .filter((o) => {
          const gaThenLand = params.circuitEnd === "goaround-then-land";
          if (o.id === "goaround") return params.circuitEnd === "goaround" || gaThenLand;
          if (o.id === "landing" && params.circuitEnd === "goaround") return false;
          if (gaThenLand) return o.min >= 2 && o.min <= 7;
          return o.min >= start && o.min <= end;
        })
        .map(({ id, label }) => ({ id, label, progress: 0, complete: false }));
      if (
        practiceLevel !== "easy" &&
        (params.flapsMin != null || params.flapsTeach) &&
        params.circuitEnd !== "goaround"
      ) {
        objs.push({
          id: "flaps",
          label: "Two notches of flap on final (F, F)",
          progress: 0,
          complete: false,
        });
      }
      return objs;
    }
    case "course": {
      const n = courseForLesson(params.courseId ?? def.id)?.hoops.length ?? 4;
      return [
        { id: "rings", label: `Fly through the rings (0/${n})`, progress: 0, complete: false },
        { id: "finish", label: "Complete the course", progress: 0, complete: false },
      ];
    }
    case "free":
      return [{ id: "explore", label: "Explore freely — no score", progress: 1, complete: true }];
    default:
      return [];
  }
}

function prefixObjectives(stage: LessonStage, objs: ObjectiveProgress[]): ObjectiveProgress[] {
  return objs.map((o) => ({
    ...o,
    id: `${stage.id}:${o.id}`,
    label: `${stage.label}: ${o.label}`,
  }));
}

function baseObjectives(
  def: FlightLessonDef,
  practiceLevel: "easy" | "medium" | "advanced" = "advanced",
): ObjectiveProgress[] {
  if (def.stages?.length) {
    return def.stages.flatMap((stage) =>
      prefixObjectives(stage, modeObjectives(def, stage.mode, stage.params, practiceLevel)),
    );
  }
  return modeObjectives(def, def.mode, def.params, practiceLevel);
}

export function createLessonRuntime(
  def: FlightLessonDef,
  opts?: { practiceLevel?: "easy" | "medium" | "advanced" },
): LessonRuntime {
  const first = def.stages?.[0];
  const mode = first?.mode ?? def.mode;
  const params = first?.params ?? def.params;
  const initial = first?.initial ?? def.initial;
  const startMsg =
    mode === "free"
      ? "Sandbox active. Fly as you like."
      : first?.briefing?.[0] ?? def.briefing[0] ?? `Lesson ${def.id} started.`;

  return {
    def,
    status: "running",
    elapsedS: 0,
    holdAccumS: 0,
    bestHoldS: 0,
    phase: mode === "circuit" ? circuitStartPhase(params.circuitStart) : 0,
    phaseData: emptyPhaseData(initial),
    cues: [{ id: "start", severity: "info", message: startMsg }],
    objectives: baseObjectives(def, opts?.practiceLevel ?? "advanced"),
    score: 0,
    samples: [],
    stageIndex: 0,
    stageSpawnSeq: 0,
    stageRetryAvailable: false,
    powerMissSec: {},
    practiceLevel: opts?.practiceLevel ?? "advanced",
  };
}

export function updateLesson(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  if (runtime.status !== "running") return runtime;
  runtime.elapsedS += dt;
  sample(runtime, snap);

  const mode = activeMode(runtime);
  if (mode === "free") {
    runtime.score = 100;
    runtime.cues = [{ id: "free", severity: "info", message: "Free flight — Esc to pause." }];
    return runtime;
  }

  if (mode === "hold" || mode === "airspeed") return updateHold(runtime, snap, dt);
  if (mode === "climb") return updateClimb(runtime, snap, dt);
  if (mode === "descent") return updateDescent(runtime, snap, dt);
  if (mode === "turn") return updateTurn(runtime, snap, dt);
  if (mode === "combined") return updateCombined(runtime, snap, dt);
  if (mode === "axis-demo") return updateAxisDemo(runtime, snap, dt);
  if (mode === "energy") return updateEnergy(runtime, snap, dt);
  if (mode === "stall-recovery") return updateStallRecovery(runtime, snap, dt);
  if (mode === "circuit") return updateCircuit(runtime, snap, dt);
  if (mode === "course") return updateCourse(runtime, snap, dt);
  return runtime;
}

function padIds(prefix: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => `${prefix}${i}`);
}

function trackerFromRuntime(runtime: LessonRuntime): CourseTracker | null {
  const course = courseForLesson(activeParams(runtime).courseId ?? runtime.def.id);
  if (!course) return null;
  const tracker = createCourseTracker(course);
  tracker.nextIndex = runtime.phaseData.nextHoop ?? 0;
  tracker.passedIds = padIds("p", runtime.phaseData.passedN ?? 0);
  tracker.missedIds = padIds("m", runtime.phaseData.missedN ?? 0);
  if (runtime.phaseData.hasPos) {
    tracker.lastPos = {
      x: runtime.phaseData.px ?? 0,
      y: runtime.phaseData.py ?? 0,
      z: runtime.phaseData.pz ?? 0,
    };
  }
  if (runtime.phaseData.courseDone) tracker.status = "complete";
  return tracker;
}

function consumeHoopPass(runtime: LessonRuntime, pos: { x: number; y: number; z: number }) {
  const tracker = trackerFromRuntime(runtime);
  if (!tracker) return null;
  const event = stepCourseTracker(tracker, pos);
  writeTracker(runtime, tracker);
  return event;
}

function writeTracker(runtime: LessonRuntime, tracker: CourseTracker): void {
  runtime.phaseData.nextHoop = tracker.nextIndex;
  runtime.phaseData.passedN = tracker.passedIds.length;
  runtime.phaseData.missedN = tracker.missedIds.length;
  runtime.phaseData.courseDone = tracker.status === "complete" ? 1 : 0;
  if (tracker.lastPos) {
    runtime.phaseData.hasPos = 1;
    runtime.phaseData.px = tracker.lastPos.x;
    runtime.phaseData.py = tracker.lastPos.y;
    runtime.phaseData.pz = tracker.lastPos.z;
  }
}

function updateCourse(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const refAlt = activeParams(runtime).targetAltMslFt ?? activeParams(runtime).patternAltMslFt ?? 2500;
  if (hardFailCheck(runtime, snap, refAlt)) return runtime;

  const tracker = trackerFromRuntime(runtime);
  if (!tracker) {
    runtime.cues = [{ id: "course", severity: "warn", message: "No hoop course is defined for this lesson." }];
    return runtime;
  }

  const ac = snap.aircraft;
  const rwy = activeParams(runtime).runwayHeadingDeg ?? CIRCUIT.runwayHeadingDeg;
  const { alongM, rightM } = enuAlongRight(ac.position.x, ac.position.z, rwy);
  const circuitCourse =
    tracker.course.id.startsWith("circuit-") ||
    tracker.course.hoops.some((h) => h.id === "short-final");

  if (ac.onGround && runtime.elapsedS > 3 && (runtime.phaseData.airborne ?? 0) && tracker.status === "running") {
    if (circuitCourse && onPaintedRunway(alongM, rightM)) {
      // A runway landing is the end of the circuit, not a crash. Remaining
      // rings (often short-final past the numbers) are left as misses.
      while (tracker.nextIndex < tracker.course.hoops.length) {
        const left = tracker.course.hoops[tracker.nextIndex]!;
        tracker.missedIds.push(left.id);
        tracker.nextIndex += 1;
      }
      tracker.status = "complete";
      writeTracker(runtime, tracker);
    } else if (circuitCourse) {
      fail(
        runtime,
        "You landed off the grey runway before the rings were finished. Land on the paint, or reset.",
      );
      return runtime;
    } else {
      fail(runtime, "You hit the ground before finishing the rings. Reset and stay at height.");
      return runtime;
    }
  }
  if (!ac.onGround) runtime.phaseData.airborne = 1;

  const event = tracker.status === "running" ? stepCourseTracker(tracker, ac.position) : null;
  writeTracker(runtime, tracker);

  const n = tracker.course.hoops.length;
  const resolved = tracker.passedIds.length + tracker.missedIds.length;
  setObj(
    runtime,
    "rings",
    n ? tracker.passedIds.length / n : 1,
    tracker.passedIds.length >= Math.ceil(n * tracker.course.passFraction),
    `Fly through the rings (${tracker.passedIds.length}/${n})`,
  );
  setObj(runtime, "finish", n ? resolved / n : 1, tracker.status === "complete");

  const next = tracker.course.hoops[tracker.nextIndex];
  if (event?.type === "pass") {
    runtime.cues = [{ id: "ring", severity: "info", message: `Through ${event.hoop.name} — ${tracker.passedIds.length}/${n}.` }];
  } else if (event?.type === "miss") {
    runtime.cues = [
      {
        id: "ring",
        severity: "hint",
        message: `Missed ${event.hoop.name}. Look ahead for the next glow — do not turn back.`,
      },
    ];
  } else if (next) {
    const hint = hoopNavHint(next, ac.position, ac.headingTrueDeg);
    const km = hint.distM >= 1000 ? `${(hint.distM / 1000).toFixed(1)} km` : `${Math.round(hint.distM)} m`;
    const alt =
      Math.abs(hint.altDeltaFt) < 40
        ? "level"
        : hint.altDeltaFt > 0
          ? `${Math.round(hint.altDeltaFt)} ft above`
          : `${Math.round(-hint.altDeltaFt)} ft below`;
    const lr =
      Math.abs(hint.relativeDeg) < 8
        ? "ahead"
        : hint.relativeDeg > 0
          ? `${Math.round(hint.relativeDeg)}° right`
          : `${Math.round(-hint.relativeDeg)}° left`;
    runtime.cues = [
      {
        id: "ring",
        severity: "info",
        message: `Next ring: ${next.name} — ${km}, ${lr}, ${alt}.`,
      },
    ];
  }

  runtime.score = courseScore(tracker);
  if (tracker.status === "complete") {
    if (coursePassed(tracker)) {
      pass(runtime, `Course complete — ${tracker.passedIds.length}/${n} rings. Score ${runtime.score}.`);
    } else {
      fail(
        runtime,
        `Course finished with only ${tracker.passedIds.length}/${n} clean rings. Reset and fly through more of them.`,
      );
    }
  }
  return runtime;
}

function updateHold(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = activeParams(runtime);
  const target = p.targetAltMslFt ?? 2000;
  if (hardFailCheck(runtime, snap, target)) return runtime;

  const ac = snap.aircraft;
  const altErr = Math.abs(ac.altMslFt - target);
  const altOk = altErr <= (p.altToleranceFt ?? 100);
  const bankOk = Math.abs(ac.bankDeg) <= (p.bankToleranceDeg ?? 10);
  const iasOk = ac.iasKts >= (p.iasMinKts ?? 70) && ac.iasKts <= (p.iasMaxKts ?? 120);
  const hdgTol = p.headingToleranceDeg;
  const hdgErr = hdgTol == null ? 0 : Math.abs(headingDiff(activeInitial(runtime).headingTrueDeg, ac.headingTrueDeg));
  const hdgOk = hdgTol == null || hdgErr <= hdgTol;
  const secondaryOk = activeMode(runtime) === "airspeed" ? iasOk : bankOk;
  const good = altOk && secondaryOk && (activeMode(runtime) === "airspeed" ? bankOk : iasOk) && hdgOk && !ac.onGround;

  if (good) {
    runtime.holdAccumS += dt;
    runtime.bestHoldS = Math.max(runtime.bestHoldS, runtime.holdAccumS);
  } else if (p.holdContinuous) {
    runtime.holdAccumS = 0;
  }

  const need = p.holdSeconds ?? 45;
  setObj(runtime, "altitude", altOk ? 1 : Math.max(0, 1 - altErr / (activeHardFail(runtime) || 500)), altOk);
  setObj(
    runtime,
    "secondary",
    secondaryOk ? 1 : 0.3,
    secondaryOk,
    activeMode(runtime) === "airspeed" ? `Airspeed ${p.iasMinKts}–${p.iasMaxKts} kt` : "Wings level",
  );
  setObj(runtime, "hold", runtime.holdAccumS / need, runtime.holdAccumS >= need);

  const cues: CoachCue[] = [];
  if (!altOk) {
    cues.push({
      id: "alt",
      severity: altErr > (p.altToleranceFt ?? 100) * 2 ? "warn" : "hint",
      message: ac.altMslFt > target ? "Slightly high — ease the nose down." : "Slightly low — ease the nose up.",
    });
  }
  if (snap.controls.throttle < 0.12) {
    cues.push({
      id: "pwr",
      severity: ac.iasKts < (p.iasMinKts ?? 70) ? "warn" : "hint",
      message:
        "Power is idle. Hold Shift or press 6 for ~60%. Lower the nose (W) for speed — raising it will stall.",
    });
  } else if (!iasOk) {
    cues.push({
      id: "ias",
      severity: ac.iasKts < 60 ? "warn" : "hint",
      message:
        ac.iasKts < (p.iasMinKts ?? 0)
          ? "Speed low — lower the nose a little (W) and add power (Shift or 6)."
          : "Speed high — raise the nose slightly or reduce power (Ctrl).",
    });
  }
  if (!bankOk) {
    cues.push({
      id: "bank",
      severity: "hint",
      message: ac.bankDeg > 0 ? "Right wing low — roll left (A)." : "Left wing low — roll right (D).",
    });
  }
  if (!hdgOk) {
    cues.push({
      id: "hdg",
      severity: "hint",
      message:
        headingDiff(activeInitial(runtime).headingTrueDeg, ac.headingTrueDeg) > 0
          ? "Heading drifting right — shallow left roll to come back."
          : "Heading drifting left — shallow right roll to come back.",
    });
  }
  if (good) {
    cues.push({
      id: "good",
      severity: "info",
      message: `Holding well — ${Math.floor(runtime.holdAccumS)}/${need}s`,
    });
  }
  if (ac.stallWarning) {
    cues.push({ id: "stall", severity: "warn", message: "Stall warning — lower the nose, add power." });
  }
  const holdPic = isSlowFlight(runtime) ? null : holdRegime(ac.altMslFt, target, ac.vsFpm);
  setCues(runtime, snap, dt, holdPic, cues.length ? cues : runtime.cues.slice(0, 1));
  runtime.score = Math.round(Math.min(100, (runtime.holdAccumS / need) * 85 + (good ? 15 : 0)));

  if (runtime.holdAccumS >= need) {
    pass(runtime, `Passed ${runtime.def.title} — score ${runtime.score}.`);
  }
  return runtime;
}

function updateClimb(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = activeParams(runtime);
  const capture = p.captureAltMslFt ?? 3000;
  const startAlt = activeInitial(runtime).altMslFt;
  if (hardFailCheck(runtime, snap, (startAlt + capture) / 2)) return runtime;

  const ac = snap.aircraft;
  const climbProg = Math.min(1, Math.max(0, (ac.altMslFt - startAlt) / (capture - startAlt)));
  const climbing = ac.vsFpm >= (p.minClimbFpm ?? 200);
  const iasOk = ac.iasKts >= (p.climbIasMinKts ?? 65) && ac.iasKts <= (p.climbIasMaxKts ?? 95);

  if (runtime.phase === 0) {
    setObj(runtime, "climb", climbProg, climbProg > 0.9 && climbing);
    setCues(runtime, snap, dt, "climb", [
      {
        id: "c",
        severity: iasOk ? "info" : "hint",
        message: climbing
          ? iasOk
            ? `Climbing — ${Math.round(ac.altMslFt)} → ${capture} ft · ${Math.round(ac.iasKts)} kt`
            : ac.iasKts < (p.climbIasMinKts ?? 65)
              ? "Speed low — lower the nose a little. Pitch is trading speed for height."
              : "Speed high — raise the nose a little or the climb will be shallow."
          : "Add power first, then raise the nose into a climb.",
      },
    ]);
    if (ac.altMslFt >= capture - (p.altToleranceFt ?? 120)) {
      runtime.phase = 1;
      runtime.holdAccumS = 0;
    }
  }

  if (runtime.phase >= 1) {
    const altOk = Math.abs(ac.altMslFt - capture) <= (p.altToleranceFt ?? 120);
    const vsOk = Math.abs(ac.vsFpm) <= (p.levelOffVsFpm ?? 200);
    const bankOk = Math.abs(ac.bankDeg) <= (p.bankToleranceDeg ?? 15);
    const iasHoldOk = ac.iasKts >= (p.iasMinKts ?? 60) && ac.iasKts <= (p.iasMaxKts ?? 130);
    setObj(runtime, "capture", altOk ? 1 : 0.5, altOk);
    const roughlyLevel = altOk && bankOk && iasHoldOk && Math.abs(ac.vsFpm) <= (p.levelOffVsFpm ?? 200);
    creditLevelHold(runtime, dt, roughlyLevel);
    const need = p.holdSeconds ?? 20;
    setObj(runtime, "level", runtime.holdAccumS / need, runtime.holdAccumS >= need);
    setObj(runtime, "climb", 1, true);
    setCues(runtime, snap, dt, altOk ? "level" : ac.altMslFt > capture ? "descent" : "climb", [
      {
        id: "level",
        severity: "info",
        message: altOk
          ? roughlyLevel
            ? `Level enough — hold ${Math.floor(runtime.holdAccumS)}/${need}s. Small nips are fine.`
            : "Still climbing — lower the nose toward 0° and ease power toward 50%."
          : ac.altMslFt > capture
            ? "A bit high — gentle descent back to target."
            : "Almost there — continue to the target altitude.",
      },
    ]);
    runtime.score = Math.round(40 + 60 * Math.min(1, runtime.holdAccumS / need));
    if (runtime.holdAccumS >= need) pass(runtime, `Passed Climbs — nice level-off. Score ${runtime.score}.`);
  }
  return runtime;
}

function updateDescent(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = activeParams(runtime);
  const capture = p.captureAltMslFt ?? 2000;
  const startAlt = activeInitial(runtime).altMslFt;
  if (hardFailCheck(runtime, snap, (startAlt + capture) / 2)) return runtime;

  const ac = snap.aircraft;
  const descProg = Math.min(1, Math.max(0, (startAlt - ac.altMslFt) / (startAlt - capture)));
  const descending = ac.vsFpm <= (p.minDescentFpm ?? -150);
  const iasHot = ac.iasKts > (p.iasMaxKts ?? 130);

  if (runtime.phase === 0) {
    setObj(runtime, "descend", descProg, descProg > 0.9);
    setCues(runtime, snap, dt, "descent", [
      {
        id: "d",
        severity: iasHot ? "warn" : "info",
        message: iasHot
          ? `Speed ${Math.round(ac.iasKts)} kt — raise the nose or cut power. Diving trades height for speed.`
          : descending
            ? `Descending — ${Math.round(ac.altMslFt)} → ${capture} ft · ${Math.round(ac.iasKts)} kt`
            : "Reduce power first (20% or less), then pitch about −4°.",
      },
    ]);
    if (ac.altMslFt <= capture + (p.altToleranceFt ?? 120)) {
      runtime.phase = 1;
      runtime.holdAccumS = 0;
    }
  }

  if (runtime.phase >= 1) {
    const altOk = Math.abs(ac.altMslFt - capture) <= (p.altToleranceFt ?? 120);
    const vsOk = Math.abs(ac.vsFpm) <= (p.levelOffVsFpm ?? 200);
    const bankOk = Math.abs(ac.bankDeg) <= (p.bankToleranceDeg ?? 15);
    const iasHoldOk = ac.iasKts >= (p.iasMinKts ?? 60) && ac.iasKts <= (p.iasMaxKts ?? 130);
    setObj(runtime, "capture", altOk ? 1 : 0.5, altOk);
    const roughlyLevel = altOk && bankOk && iasHoldOk && Math.abs(ac.vsFpm) <= (p.levelOffVsFpm ?? 200);
    creditLevelHold(runtime, dt, roughlyLevel);
    const need = p.holdSeconds ?? 20;
    setObj(runtime, "level", runtime.holdAccumS / need, runtime.holdAccumS >= need);
    setObj(runtime, "descend", 1, true);
    setCues(runtime, snap, dt, altOk ? "level" : ac.altMslFt < capture ? "climb" : "descent", [
      {
        id: "level",
        severity: "info",
        message: altOk
          ? roughlyLevel
            ? `Level enough — hold ${Math.floor(runtime.holdAccumS)}/${need}s. Small nips are fine.`
            : "Still descending — raise the nose toward 0° and bring power toward 50%."
          : ac.altMslFt < capture
            ? "A bit low — gentle climb back."
            : "Continue down to the target.",
      },
    ]);
    runtime.score = Math.round(40 + 60 * Math.min(1, runtime.holdAccumS / need));
    if (runtime.holdAccumS >= need) pass(runtime, `Passed Descents — score ${runtime.score}.`);
  }
  return runtime;
}

function updateTurn(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = activeParams(runtime);
  const targetAlt = p.targetAltMslFt ?? 2500;
  if (hardFailCheck(runtime, snap, targetAlt)) return runtime;

  const ac = snap.aircraft;
  const absBank = Math.abs(ac.bankDeg);
  const bankMin = p.targetBankMinDeg ?? 22;
  const bankMax = p.targetBankMaxDeg ?? 38;
  const inBank = absBank >= bankMin && absBank <= bankMax;
  const altOk = Math.abs(ac.altMslFt - targetAlt) <= (p.altToleranceFt ?? 150);

  if (runtime.phaseData.startHdg === undefined) {
    runtime.phaseData.startHdg = ac.headingTrueDeg;
  }
  const startHdg = runtime.phaseData.startHdg;
  const progressed = Math.abs(headingDiff(startHdg, ac.headingTrueDeg));
  // accumulate turn progress monotonically
  runtime.phaseData.turned = Math.max(runtime.phaseData.turned ?? 0, progressed);
  // if crossed 180 via continuous turn, use integrated bank*dt approx
  if (inBank && altOk) {
    runtime.phaseData.turnIntegral = (runtime.phaseData.turnIntegral ?? 0) + absBank * dt;
  }
  const turned = Math.max(runtime.phaseData.turned, Math.min(180, (runtime.phaseData.turnIntegral ?? 0) / 30));

  setObj(runtime, "bank", inBank ? 1 : absBank / bankMin, inBank || absBank > 15);
  setObj(runtime, "turn", turned / (p.turnHeadingDeltaDeg ?? 180), turned >= (p.turnHeadingDeltaDeg ?? 180) - 5);

  const cues: CoachCue[] = [];
  const ball = ac.sideslipDeg ?? 0;
  const yawCoach = practiceLevelOf(snap) !== "easy";
  if (yawCoach && practiceLevelOf(snap) === "advanced" && inBank && Math.abs(ball) > 4.5) {
    runtime.powerMissSec = runtime.powerMissSec ?? {};
    runtime.powerMissSec["turn-slip"] = (runtime.powerMissSec["turn-slip"] ?? 0) + dt;
  }
  if (runtime.phase === 0) {
    if (yawCoach && Math.abs(ball) > 4.5 && absBank > 8) {
      cues.push({
        id: "slip",
        severity: "hint",
        message:
          ball > 0
            ? "Ball is right of centre — hold E (right rudder) until it sits in the middle."
            : "Ball is left of centre — hold Q (left rudder) until it sits in the middle.",
      });
    } else if (!inBank) {
      cues.push({
        id: "roll",
        severity: "hint",
        message:
          absBank < bankMin
            ? "Roll into about 30° bank. As you roll right use E; as you roll left use Q — chase the ball."
            : "Bank a bit steep — ease toward 30°.",
      });
    } else if (!altOk) {
      cues.push({
        id: "alt",
        severity: "hint",
        message:
          ac.altMslFt < (p.targetAltMslFt ?? 2500)
            ? "Sinking — ease the nose up a little (S). That is back pressure, not throttle."
            : "A bit high — ease the nose down slightly (W).",
      });
    } else {
      cues.push({
        id: "turn",
        severity: "info",
        message: `Good bank — keep turning (${Math.round(turned)}° / 180°).`,
      });
    }
    if (turned >= (p.turnHeadingDeltaDeg ?? 180) - 5) {
      runtime.phase = 1;
      runtime.holdAccumS = 0;
    }
  }

  if (runtime.phase >= 1) {
    const wingsLevel = absBank <= (p.bankToleranceDeg ?? 12);
    const hdgErr = Math.abs(Math.abs(headingDiff(startHdg, ac.headingTrueDeg)) - 180);
    // accept any reciprocal-ish: turned enough and wings level
    const hdgOk = turned >= 160 && hdgErr <= (p.rolloutToleranceDeg ?? 15) + 20;
    if (wingsLevel && altOk) runtime.holdAccumS += dt;
    setObj(
      runtime,
      "rollout",
      wingsLevel ? Math.min(1, runtime.holdAccumS / (p.holdSeconds ?? 8)) : 0.3,
      wingsLevel && runtime.holdAccumS >= (p.holdSeconds ?? 8),
    );
    cues.push({
      id: "out",
      severity: "info",
      message: wingsLevel
        ? `Wings level — hold ${Math.floor(runtime.holdAccumS)}/${p.holdSeconds ?? 8}s`
        : "Roll out to wings level to finish the turn.",
    });
    const holdNeed = p.holdSeconds ?? 8;
    const turnNeed = (p.turnHeadingDeltaDeg ?? 180) - 5;
    const turnPts = 50 * Math.min(1, turned / Math.max(turnNeed, 1));
    runtime.score = Math.round(
      Math.min(100, turnPts + (wingsLevel ? 30 : 0) + (runtime.holdAccumS / holdNeed) * 20),
    );
    if (wingsLevel && runtime.holdAccumS >= holdNeed && (hdgOk || turned >= 170)) {
      pass(runtime, `Passed Medium Turns — score ${runtime.score}.`);
    }
  }

  setCues(runtime, snap, dt, "level", cues, { ignoreBank: runtime.phase === 0 });
  return runtime;
}

function updateCombined(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = activeParams(runtime);
  if (hardFailCheck(runtime, snap, 2500)) return runtime;
  const ac = snap.aircraft;
  const altTol = p.altToleranceFt ?? 100;
  const vsTol = p.levelOffVsFpm ?? 170;
  const bankOut = p.bankToleranceDeg ?? 12;
  const holdNeed = p.holdSeconds ?? 10;

  // Phase 0: climb to 2800
  if (runtime.phase === 0) {
    const target = 2800;
    const prog = Math.min(1, Math.max(0, (ac.altMslFt - 2200) / 600));
    setObj(runtime, "p1", prog, false);
    setCues(
      runtime,
      snap,
      dt,
      ac.altMslFt < target - altTol ? "climb" : "level",
      [
        {
          id: "p1",
          severity: ac.iasKts < 65 ? "warn" : "info",
          message:
            ac.altMslFt < target - altTol
              ? `Phase 1: climb toward 2800 ft (${Math.round(ac.iasKts)} kt).`
              : Math.abs(ac.vsFpm) > vsTol
                ? "Level off at 2800 — ease the nose down and watch speed."
                : "Hold 2800 briefly…",
        },
      ],
    );
    if (Math.abs(ac.altMslFt - target) <= altTol && Math.abs(ac.vsFpm) <= vsTol) {
      runtime.holdAccumS += dt;
    } else {
      runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt);
    }
    if (runtime.holdAccumS >= 8) {
      setObj(runtime, "p1", 1, true);
      runtime.phase = 1;
      runtime.holdAccumS = 0;
      runtime.phaseData.startHdg = ac.headingTrueDeg;
      runtime.phaseData.turned = 0;
      runtime.phaseData.turnIntegral = 0;
    }
    runtime.score = Math.round(prog * 30);
    return runtime;
  }

  // Phase 1: turn 90
  if (runtime.phase === 1) {
    const startHdg = runtime.phaseData.startHdg ?? ac.headingTrueDeg;
    const absBank = Math.abs(ac.bankDeg);
    const bankMin = p.targetBankMinDeg ?? 20;
    if (absBank >= bankMin) {
      runtime.phaseData.turnIntegral = (runtime.phaseData.turnIntegral ?? 0) + absBank * dt;
    }
    const turned = Math.max(
      Math.abs(headingDiff(startHdg, ac.headingTrueDeg)),
      Math.min(90, (runtime.phaseData.turnIntegral ?? 0) / 28),
    );
    runtime.phaseData.turned = turned;
    setObj(runtime, "p2", turned / 90, turned >= 85);
    setCues(
      runtime,
      snap,
      dt,
      "level",
      [
        {
          id: "p2",
          severity: Math.abs(ac.altMslFt - 2800) > altTol ? "hint" : "info",
          message:
            turned < 85
              ? `Phase 2: turn ~90° (${Math.round(turned)}°). Hold height — bank costs lift.`
              : "Roll out wings level.",
        },
      ],
      { ignoreBank: turned < 85 },
    );
    if (turned >= 85 && absBank <= bankOut) {
      runtime.holdAccumS += dt;
      if (runtime.holdAccumS >= 5) {
        setObj(runtime, "p2", 1, true);
        runtime.phase = 2;
        runtime.holdAccumS = 0;
      }
    }
    runtime.score = 30 + Math.round((turned / 90) * 35);
    return runtime;
  }

  // Phase 2: descend to 2200 and level
  const target = 2200;
  const prog = Math.min(1, Math.max(0, (2800 - ac.altMslFt) / 600));
  setObj(runtime, "p3", prog, false);
  const iasHot = ac.iasKts > (p.iasMaxKts ?? 118);
  if (ac.altMslFt > target + altTol) {
    setCues(runtime, snap, dt, "descent", [
      {
        id: "p3",
        severity: iasHot ? "warn" : "info",
        message: iasHot
          ? `Speed ${Math.round(ac.iasKts)} kt — don't dive it off. Reduce power.`
          : "Phase 3: descend toward 2200 ft.",
      },
    ]);
    runtime.holdAccumS = 0;
  } else if (Math.abs(ac.altMslFt - target) <= altTol && Math.abs(ac.vsFpm) <= vsTol && !iasHot) {
    runtime.holdAccumS += dt;
    setCues(runtime, snap, dt, "level", [
      {
        id: "p3",
        severity: "info",
        message: `Level at 2200 — hold ${Math.floor(runtime.holdAccumS)}/${holdNeed}s`,
      },
    ]);
    setObj(runtime, "p3", 0.5 + 0.5 * (runtime.holdAccumS / holdNeed), runtime.holdAccumS >= holdNeed);
    const turnFrac = Math.min(1, (runtime.phaseData.turned ?? 90) / 90);
    runtime.score = Math.round(30 + 35 * turnFrac + 35 * Math.min(1, runtime.holdAccumS / holdNeed));
    if (runtime.holdAccumS >= holdNeed) {
      setObj(runtime, "p3", 1, true);
      pass(runtime, `Passed Combined Maneuvers — score ${runtime.score}.`);
    }
  } else {
    setCues(runtime, snap, dt, "level", [
      { id: "p3", severity: "hint", message: "Capture 2200 ft and level off without overspeeding." },
    ]);
    runtime.score = Math.max(runtime.score, 65 + Math.round(prog * 25));
  }
  return runtime;
}

function updateAxisDemo(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const need = activeParams(runtime).axisHoldSeconds ?? 2;
  const c = snap.controls;
  const ac = snap.aircraft;
  if (hardFailCheck(runtime, snap, activeParams(runtime).targetAltMslFt ?? 2500)) return runtime;

  // phase 0 pitch, 1 roll, 2 yaw
  const phases = [
    {
      id: "pitch",
      cue: "Pitch: hold nose up (S) then nose down (W), ~2s each.",
      up: () => c.pitch > 0.4,
      down: () => c.pitch < -0.4,
      upKey: "pitchUp",
      downKey: "pitchDown",
    },
    {
      id: "roll",
      cue: "Roll: hold right (D) then left (A), ~2s each.",
      up: () => c.roll > 0.4,
      down: () => c.roll < -0.4,
      upKey: "rollR",
      downKey: "rollL",
    },
    {
      id: "yaw",
      cue: "Rudder: hold right (E) then left (Q), ~2s each.",
      up: () => c.yaw > 0.15,
      down: () => c.yaw < -0.15,
      upKey: "yawR",
      downKey: "yawL",
    },
  ] as const;

  const ph = Math.min(runtime.phase, 2);
  const spec = phases[ph]!;

  if (spec.up()) runtime.phaseData[spec.upKey] = (runtime.phaseData[spec.upKey] ?? 0) + dt;
  if (spec.down()) runtime.phaseData[spec.downKey] = (runtime.phaseData[spec.downKey] ?? 0) + dt;

  const upDone = (runtime.phaseData[spec.upKey] ?? 0) >= need;
  const downDone = (runtime.phaseData[spec.downKey] ?? 0) >= need;
  const done = upDone && downDone;
  setObj(runtime, spec.id, ((upDone ? 0.5 : 0) + (downDone ? 0.5 : 0)), done);

  // mark previous complete
  for (let i = 0; i < ph; i++) {
    setObj(runtime, phases[i]!.id, 1, true);
  }

  runtime.cues = [
    {
      id: "axis",
      severity: "info",
      message: done ? "Nice — next axis coming up…" : spec.cue,
    },
  ];

  if (done && runtime.phase < 2) {
    runtime.phase += 1;
  } else if (done && runtime.phase >= 2) {
    runtime.score = 90;
    pass(runtime, "Passed Controls in Motion — you felt all three axes.");
  }

  if (ac.stallWarning) {
    runtime.cues.push({ id: "stall", severity: "warn", message: "Easy — lower the nose a little." });
  }

  runtime.score = Math.round(
    (((runtime.phaseData.pitchUp ?? 0) >= need ? 1 : 0) +
      ((runtime.phaseData.pitchDown ?? 0) >= need ? 1 : 0) +
      ((runtime.phaseData.rollL ?? 0) >= need ? 1 : 0) +
      ((runtime.phaseData.rollR ?? 0) >= need ? 1 : 0) +
      ((runtime.phaseData.yawL ?? 0) >= need ? 1 : 0) +
      ((runtime.phaseData.yawR ?? 0) >= need ? 1 : 0)) *
      (100 / 6),
  );

  return runtime;
}

function updateEnergy(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = activeParams(runtime);
  const target = p.targetAltMslFt ?? activeInitial(runtime).altMslFt;
  if (hardFailCheck(runtime, snap, target)) return runtime;

  const ac = snap.aircraft;
  const dropNeed = p.energyDropKts ?? 18;
  const riseNeed = p.energyRiseKts ?? 18;
  if (runtime.phaseData.startIas === undefined) {
    runtime.phaseData.startIas = ac.iasKts;
  }
  const startIas = runtime.phaseData.startIas;

  if (runtime.phase === 0) {
    const dropped = Math.max(0, startIas - ac.iasKts);
    const pitchingUp = ac.pitchDeg > 4 || ac.vsFpm > 250 || snap.controls.pitch > 0.2;
    setObj(runtime, "bleed", clamp01(dropped / dropNeed), dropped >= dropNeed);
    runtime.score = Math.round((dropped / dropNeed) * 30);
    if (dropped >= dropNeed && pitchingUp) {
      runtime.phase = 1;
      runtime.phaseData.minIas = ac.iasKts;
      runtime.cues = [{ id: "e1", severity: "info", message: "Speed is down — now lower the nose and let it build." }];
      return runtime;
    }
    runtime.cues = [
      {
        id: "e0",
        severity: pitchingUp ? "info" : "hint",
        message: pitchingUp
          ? `Good — speed ${Math.round(ac.iasKts)} kt (need −${dropNeed} from ${Math.round(startIas)}).`
          : "Raise the nose (S). Leave the throttle. Watch airspeed fall as you climb.",
      },
    ];
    if (ac.stallWarning) {
      runtime.cues.push({ id: "stall", severity: "warn", message: "That's enough nose-up — don't stall. Ease forward." });
    }
    return runtime;
  }

  if (runtime.phase === 1) {
    runtime.phaseData.minIas = Math.min(runtime.phaseData.minIas ?? ac.iasKts, ac.iasKts);
    const gained = Math.max(0, ac.iasKts - (runtime.phaseData.minIas ?? ac.iasKts));
    const pitchingDown = ac.pitchDeg < -2 || ac.vsFpm < -200 || snap.controls.pitch < -0.15;
    setObj(runtime, "bleed", 1, true);
    setObj(runtime, "gain", clamp01(gained / riseNeed), gained >= riseNeed);
    runtime.score = 30 + Math.round((gained / riseNeed) * 35);
    if (gained >= riseNeed && pitchingDown) {
      runtime.phase = 2;
      runtime.holdAccumS = 0;
      runtime.cues = [{ id: "e2", severity: "info", message: "Speed is back — recapture altitude and level off." }];
      return runtime;
    }
    runtime.cues = [
      {
        id: "e1",
        severity: pitchingDown ? "info" : "hint",
        message: pitchingDown
          ? `Building — ${Math.round(ac.iasKts)} kt (need +${riseNeed} from the low).`
          : "Lower the nose (W). Height turns back into airspeed.",
      },
    ];
    return runtime;
  }

  const altOk = Math.abs(ac.altMslFt - target) <= (p.altToleranceFt ?? 140);
  const vsOk = Math.abs(ac.vsFpm) <= 220;
  const bankOk = Math.abs(ac.bankDeg) <= (p.bankToleranceDeg ?? 15);
  setObj(runtime, "bleed", 1, true);
  setObj(runtime, "gain", 1, true);
  if (altOk && vsOk && bankOk) runtime.holdAccumS += dt;
  else runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.3);
  const need = p.holdSeconds ?? 8;
  setObj(runtime, "recapture", runtime.holdAccumS / need, runtime.holdAccumS >= need);
  runtime.cues = [
    {
      id: "e2",
      severity: altOk ? "info" : "hint",
      message: altOk
        ? vsOk
          ? `Level — hold ${Math.floor(runtime.holdAccumS)}/${need}s`
          : "Arrest the vertical speed — small pitch and power."
        : ac.altMslFt > target
          ? "A bit high — ease down to the target."
          : "Climb back to the target altitude.",
    },
  ];
  runtime.score = 65 + Math.round(35 * Math.min(1, runtime.holdAccumS / need));
  if (runtime.holdAccumS >= need) pass(runtime, `Passed Energy Trade — you felt the speed/height swap. Score ${runtime.score}.`);
  return runtime;
}

function updateStallRecovery(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = activeParams(runtime);
  const startAlt = activeInitial(runtime).altMslFt;
  if (hardFailCheck(runtime, snap, startAlt)) return runtime;

  const ac = snap.aircraft;
  const warnNeed = p.stallHoldSeconds ?? 0.8;
  const firstIndication = warnNeed <= 0.05;
  const maxLoss = p.maxAltLossFt ?? 350;
  const flyIasMin = p.iasMinKts ?? 75;
  const flyIasMax = p.iasMaxKts ?? 120;

  if (runtime.phaseData.peakAlt === undefined) runtime.phaseData.peakAlt = ac.altMslFt;
  runtime.phaseData.peakAlt = Math.max(runtime.phaseData.peakAlt, ac.altMslFt);

  if (runtime.phase === 0) {
    if (ac.stallWarning) {
      runtime.phaseData.heard = 1;
      runtime.holdAccumS += dt;
    } else if (!runtime.phaseData.heard) {
      runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.2);
    }
    const ready = Boolean(runtime.phaseData.heard) && (firstIndication || runtime.holdAccumS >= warnNeed);
    setObj(
      runtime,
      "warn",
      firstIndication ? (runtime.phaseData.heard ? 1 : 0) : clamp01(runtime.holdAccumS / Math.max(warnNeed, 0.01)),
      ready,
    );
    runtime.score = Math.round((firstIndication ? (runtime.phaseData.heard ? 1 : 0) : runtime.holdAccumS / Math.max(warnNeed, 0.01)) * 30);

    if (ready) {
      runtime.phase = 1;
      runtime.phaseData.breakAlt = ac.altMslFt;
      runtime.phaseData.breakPitch = ac.pitchDeg;
      runtime.phaseData.breakThrottle = snap.controls.throttle;
      runtime.holdAccumS = 0;
      runtime.cues = [
        {
          id: "s1",
          severity: "warn",
          message: firstIndication
            ? "Horn! Recover now — lower the nose (W), then add power (Shift or 6)."
            : `${warnNeed.toFixed(1)}s held — recover now: nose down first (W), then power.`,
        },
      ];
      return runtime;
    }

    runtime.cues = [
      {
        id: "s0",
        severity: ac.stallWarning ? "warn" : "hint",
        message: ac.stallWarning
          ? `Hold the horn — ${runtime.holdAccumS.toFixed(1)} / ${warnNeed.toFixed(1)} s — then recover.`
          : runtime.phaseData.heard
            ? `Horn faded too soon — raise the nose again and hold about ${warnNeed.toFixed(1)} s.`
            : firstIndication
              ? "Idle (Ctrl) and raise the nose (S) until the horn, then recover immediately."
              : `Idle (Ctrl) and raise the nose (S). When the horn sounds, hold it about ${warnNeed.toFixed(1)} s, then recover.`,
      },
    ];
    return runtime;
  }

  const breakAlt = runtime.phaseData.breakAlt ?? startAlt;
  const altLost = Math.max(0, breakAlt - ac.altMslFt);
  if (altLost > maxLoss + 80) {
    fail(runtime, `Altitude loss ${Math.round(altLost)} ft exceeded the ${maxLoss} ft limit. Reset and recover sooner.`);
    return runtime;
  }

  if (runtime.phase === 1) {
    const breakPitch = runtime.phaseData.breakPitch ?? 12;
    const breakThr = runtime.phaseData.breakThrottle ?? 0;
    const noseDown =
      snap.controls.pitch < -0.08 || ac.pitchDeg < 6 || ac.pitchDeg <= breakPitch - 7;
    const powerOn = snap.controls.throttle >= 0.3 || snap.controls.throttle >= breakThr + 0.18;
    const warningGone = !ac.stallWarning;
    const flying = ac.iasKts >= 65;
    if (noseDown) runtime.phaseData.nose = 1;
    if (powerOn) runtime.phaseData.pwr = 1;
    const recoverProg =
      (runtime.phaseData.nose ?? 0) * 0.4 + (runtime.phaseData.pwr ?? 0) * 0.3 + (warningGone && flying ? 0.3 : 0);
    setObj(runtime, "warn", 1, true);
    setObj(runtime, "recover", recoverProg, recoverProg >= 0.95);
    runtime.score = 30 + Math.round(recoverProg * 35);
    runtime.cues = [
      {
        id: "s1",
        severity: warningGone ? "info" : "warn",
        message: !runtime.phaseData.nose
          ? "Recover — lower the nose first (W). Reducing AoA is the priority."
          : !runtime.phaseData.pwr
            ? "Nose is coming down — now add power (Shift or 6)."
            : !warningGone
              ? "Keep the nose down until the horn stops."
              : `Recovering — ${Math.round(altLost)} / ${maxLoss} ft lost.`,
      },
    ];
    if (recoverProg >= 0.95 && flying) {
      runtime.phase = 2;
      runtime.holdAccumS = 0;
    }
    return runtime;
  }

  const iasOk = ac.iasKts >= flyIasMin && ac.iasKts <= flyIasMax;
  const bankOk = Math.abs(ac.bankDeg) <= (p.bankToleranceDeg ?? 14);
  const vsOk = ac.vsFpm > -400;
  const wings = bankOk && !ac.stallWarning;
  setObj(runtime, "warn", 1, true);
  setObj(runtime, "recover", 1, true);
  if (iasOk && wings && vsOk) runtime.holdAccumS += dt;
  else runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.25);
  const need = p.holdSeconds ?? 6;
  setObj(runtime, "flyaway", runtime.holdAccumS / need, runtime.holdAccumS >= need);
  runtime.cues = [
    {
      id: "s2",
      severity: ac.stallWarning ? "warn" : "info",
      message: !wings
        ? "Wings level — don't climb back into a secondary stall."
        : !iasOk
          ? `Get ${flyIasMin}–${flyIasMax} kt and stay there.`
          : `Stable fly-away — ${Math.floor(runtime.holdAccumS)}/${need}s (${Math.round(altLost)} ft lost).`,
    },
  ];
  runtime.score = 70 + Math.round(30 * Math.min(1, runtime.holdAccumS / need));
  if (runtime.holdAccumS >= need) {
    const bonus = altLost <= maxLoss * 0.6 ? 5 : 0;
    runtime.score = Math.min(100, runtime.score + bonus);
    pass(runtime, `Passed stall recovery — ${Math.round(altLost)} ft lost. Score ${runtime.score}.`);
  }
  return runtime;
}

function hdgOn(current: number, target: number, tol: number): boolean {
  return Math.abs(headingDiff(current, target)) <= tol;
}

function updateCircuit(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = activeParams(runtime);
  const rwy = p.runwayHeadingDeg ?? 60;
  const pat = p.patternAltMslFt ?? 1100;
  const endAt = circuitEndPhase(p.circuitEnd);
  const rotateAt = p.rotateMinKts ?? 55;
  const maxSink = p.maxTouchdownFpm ?? 450;
  if (hardFailCheck(runtime, snap, pat)) return runtime;

  const ac = snap.aircraft;
  if (!ac.onGround) {
    runtime.phaseData.lastVs = ac.vsFpm;
    runtime.phaseData.airborne = 1;
  }

  const landingEnd = p.circuitEnd === "landing" || p.circuitEnd === "goaround-then-land";
  if (
    landingEnd &&
    ac.onGround &&
    (runtime.phaseData.airborne ?? 0) &&
    runtime.phase >= 2 &&
    runtime.phase < 6
  ) {
    fail(
      runtime,
      "You landed before the circuit was finished. Stay on downwind until TO 06 is about 2 km past the numbers (along the runway, not LAT), then base and final.",
    );
    return runtime;
  }

  const markDone = (id: string) => setObj(runtime, id, 1, true);
  const advance = () => {
    runtime.phase += 1;
    runtime.holdAccumS = 0;
  };
  const nextHoopPhase = (): number | null => {
    const course = courseForLesson(activeParams(runtime).courseId ?? runtime.def.id);
    const next = course?.hoops[runtime.phaseData.nextHoop ?? 0];
    return next ? circuitHoopPhase(next.id) : null;
  };
  const hoopsOutstanding = () => nextHoopPhase() != null;
  const maybePass = (msg: string) => {
    if (hoopsOutstanding()) return false;
    if (runtime.phase - 1 >= endAt) {
      runtime.score = 100;
      pass(runtime, msg);
      return true;
    }
    return false;
  };

  const hdgTol = p.headingToleranceDeg ?? 28;
  const altTol = p.altToleranceFt ?? 150;
  const { alongM, rightM } = enuAlongRight(ac.position.x, ac.position.z, rwy);
  const needsExtend = endAt > 4;
  const waitingOnFirstGoAround =
    (p.circuitEnd === "goaround" || p.circuitEnd === "goaround-then-land") && !(runtime.phaseData.gaDone ?? 0);
  // Only the landing final counts — not base, not the rejected approach, not a go-around climb.
  if (runtime.phase === 6 && !ac.onGround && !waitingOnFirstGoAround && ac.vsFpm < 80) {
    runtime.phaseData.finalPeakIas = Math.max(runtime.phaseData.finalPeakIas ?? 0, ac.iasKts);
    if (alongM > CIRCUIT.finalGateAlongM + 500 && alongM < CIRCUIT.stripHalfLengthM) {
      runtime.phaseData.shortFinalPeakIas = Math.max(runtime.phaseData.shortFinalPeakIas ?? 0, ac.iasKts);
    }
  }
  const hoopPass = consumeHoopPass(runtime, ac.position);
  const hoopPhase = hoopPass?.type === "pass" ? circuitHoopPhase(hoopPass.hoop.id) : null;
  const hoopCredits = (phase: number) => hoopPhase === phase && nextHoopPhase() !== phase;
  const holdBlocked = (phase: number) => {
    const np = nextHoopPhase();
    return np != null && np <= phase;
  };

  // 0 — takeoff roll
  if (runtime.phase === 0) {
    const sped = ac.iasKts / rotateAt;
    setObj(runtime, "roll", clamp01(sped), ac.iasKts >= rotateAt * 0.7);
    const hdgOff = headingDiff(rwy, ac.headingTrueDeg);
    const rudderHint =
      practiceLevelOf(snap) === "easy"
        ? ""
        : ac.iasKts > 18 && hdgOff < -6
          ? " Nose is going left — a little right rudder (E) to stay on 060."
          : ac.iasKts > 18 && hdgOff > 8
            ? " Nose is right of 060 — a little left rudder (Q)."
            : "";
    setCues(runtime, snap, dt, "takeoff", [
      {
        id: "roll",
        severity: "info",
        message:
          ac.iasKts < 15
            ? "Full power (hold Shift, or tap 9). Stay on 060 with rudder (Q/E)."
            : `Rolling — ${Math.round(ac.iasKts)} kt. At ~${rotateAt} kt ease the nose up (S) to rotate.${rudderHint}`,
      },
    ]);
    runtime.score = Math.round(clamp01(sped) * 15);
    if (ac.iasKts >= rotateAt * 0.85 && snap.controls.pitch > 0.15) {
      markDone("roll");
      advance();
    } else if (!ac.onGround && ac.altMslFt > 110) {
      markDone("roll");
      markDone("rotate");
      runtime.phase = 2;
      runtime.holdAccumS = 0;
    }
    return runtime;
  }

  // 1 — rotate / liftoff
  if (runtime.phase === 1) {
    const up = !ac.onGround && ac.altMslFt > 105;
    setObj(runtime, "rotate", up ? 1 : clamp01(ac.iasKts / rotateAt), up);
    runtime.cues = [
      {
        id: "rot",
        severity: ac.stallWarning ? "warn" : "info",
        message: up
          ? "Airborne — hold a climb attitude, do not shove the nose down."
          : ac.iasKts < rotateAt
            ? "A bit more speed, then S to rotate."
            : "Rotate — hold S until you leave the ground.",
      },
    ];
    runtime.score = 20;
    if (up) {
      markDone("rotate");
      advance();
      if (maybePass("Passed takeoff — you are climbing away.")) return runtime;
    }
    return runtime;
  }

  // 2 — climb-out
  if (runtime.phase === 2) {
    const climbAlt = p.captureAltMslFt ?? Math.min(pat, 550);
    const patternCapture = climbAlt >= pat - 50;
    const climbed = patternCapture
      ? ac.altMslFt >= climbAlt - altTol
      : ac.altMslFt >= climbAlt && ac.vsFpm > 100;
    setObj(runtime, "climbout", clamp01((ac.altMslFt - 99) / Math.max(climbAlt - 99, 200)), climbed);
    setCues(runtime, snap, dt, "climb", [
      {
        id: "cl",
        severity: ac.stallWarning ? "warn" : "info",
        message: climbed
          ? "Good height. Fly through the 1100 ft ring, then turn left."
          : `Climb through ${Math.round(climbAlt)} ft (now ${Math.round(ac.altMslFt)}). The first ring is at pattern height — do not turn early.`,
      },
    ]);
    if (climbed) runtime.holdAccumS += dt;
    else runtime.holdAccumS = 0;
    runtime.score = Math.max(runtime.score, 25 + Math.round(clamp01((ac.altMslFt - 99) / 400) * 15));
    if (hoopCredits(2) || (!holdBlocked(2) && runtime.holdAccumS >= 3)) {
      markDone("climbout");
      advance();
      if (maybePass("Passed climb-out. Score 100.")) return runtime;
    }
    return runtime;
  }

  // 3 — crosswind (left toward 330) until offset LEFT of the strip
  if (runtime.phase === 3) {
    const xwind = wrap360(rwy + 270); // left 90 from 060 = 330
    const turning = ac.bankDeg < -12 || hdgOn(ac.headingTrueDeg, xwind, 40);
    const on = hdgOn(ac.headingTrueDeg, xwind, hdgTol);
    const offsetOk = rightM < CIRCUIT.crosswindReadyRightM;
    setObj(runtime, "xwind", on && offsetOk ? 1 : on || turning ? 0.5 : 0, on && offsetOk);
    runtime.cues = [crosswindCue({ onHdg: on, offsetOk, rightM })];
    if (on && offsetOk) runtime.holdAccumS += dt;
    if (hoopCredits(3) || (!holdBlocked(3) && on && offsetOk && runtime.holdAccumS >= 1.5)) {
      markDone("xwind");
      advance();
      if (maybePass("Passed the crosswind leg.")) return runtime;
    }
    runtime.score = Math.max(runtime.score, 45);
    return runtime;
  }

  // 4 — downwind (240), LEFT of the strip — LAT ~800L–1600L, not on the centreline
  if (runtime.phase === 4) {
    const dwh = wrap360(rwy + 180);
    const onHdg = hdgOn(ac.headingTrueDeg, dwh, hdgTol);
    const onAlt = Math.abs(ac.altMslFt - pat) <= altTol;
    const band = lateralBand(rightM);
    const spacingOk = band === "good-left";
    const readyAlong = !needsExtend || farEnoughForBase(alongM);
    const turningLeftForOffset =
      headingDiff(dwh, ac.headingTrueDeg) < -15 && headingDiff(dwh, ac.headingTrueDeg) > -150;
    setObj(runtime, "downwind", onHdg && onAlt && spacingOk ? 1 : onHdg || onAlt ? 0.5 : 0.2, false);

    setCues(runtime, snap, dt, "level", [
      downwindCue({
        rightM,
        alongM,
        onHdg,
        onAlt,
        headingTrueDeg: ac.headingTrueDeg,
        downwindHdg: dwh,
        patternAlt: pat,
        altMslFt: ac.altMslFt,
        turningLeftForOffset,
        holdS: runtime.holdAccumS,
        needsExtend,
      }),
    ]);
    if (onHdg && onAlt && spacingOk) runtime.holdAccumS += dt;
    else runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.3);
    runtime.score = Math.max(runtime.score, 55 + Math.round(Math.min(1, runtime.holdAccumS / 5) * 10));
    if (hoopCredits(4) || (!holdBlocked(4) && runtime.holdAccumS >= 5 && readyAlong && spacingOk)) {
      setObj(runtime, "downwind", 1, true);
      advance();
      if (maybePass("Passed downwind. Score 100.")) return runtime;
    }
    return runtime;
  }

  // 5 — base (rwy+90 left = 150 for rwy 060)
  if (runtime.phase === 5) {
    const baseH = wrap360(rwy + 90);
    const on = hdgOn(ac.headingTrueDeg, baseH, hdgTol + 8) || headingDiff(wrap360(rwy + 180), ac.headingTrueDeg) > 50;
    setObj(runtime, "base", on ? 1 : Math.abs(ac.bankDeg) > 12 ? 0.5 : 0.15, on);
    const roomForFinal = enoughFinal(alongM);
    runtime.cues = [baseCue({ on, alongM, rightM })];
    if (on) runtime.holdAccumS += dt;
    if (hoopCredits(5) || (!holdBlocked(5) && on && roomForFinal && runtime.holdAccumS >= 2)) {
      markDone("base");
      advance();
      if (maybePass("Passed base.")) return runtime;
    }
    runtime.score = Math.max(runtime.score, 70);
    return runtime;
  }

  // 6 — final (or go-around from final)
  if (runtime.phase === 6) {
    if (
      (p.circuitEnd === "goaround" || p.circuitEnd === "goaround-then-land") &&
      !(runtime.phaseData.gaDone ?? 0)
    ) {
      if (ac.onGround && runtime.elapsedS > 2 && !(runtime.phaseData.gaDone ?? 0)) {
        fail(runtime, "Go around first — do not land this approach. Add power, climb, and fly away.");
        return runtime;
      }
      const power = snap.controls.throttle >= 0.65;
      const climbing = ac.vsFpm > 180;
      const highEnough = ac.altMslFt >= 480;
      const iasOk = ac.iasKts >= 62 && ac.iasKts <= 105;
      const good = power && climbing && highEnough && iasOk && !ac.stallWarning;
      setObj(runtime, "final", 1, true);
      setObj(runtime, "goaround", good ? Math.min(1, (runtime.holdAccumS + dt) / 4) : 0.35, false);
      const thenLand = p.circuitEnd === "goaround-then-land";
      runtime.cues = [
        {
          id: "ga",
          severity: ac.onGround ? "warn" : "info",
          message: !power
            ? "Go around now — full power (hold Shift or tap 9). Do not land this one."
            : !climbing
              ? "Power is up — raise the nose to a climb (S). Do not stall."
              : ac.stallWarning
                ? "Stall warning — ease the nose down a little, keep the power."
                : !highEnough
                  ? `Climbing — keep going through 500 ft (now ${Math.round(ac.altMslFt)}).`
                  : thenLand
                    ? `Good go-around — ${Math.floor(runtime.holdAccumS)}/4s, then you will fly a full circuit to land.`
                    : `Good go-around — hold the climb ${Math.floor(runtime.holdAccumS)}/4s.`,
        },
      ];
      if (good) runtime.holdAccumS += dt;
      else runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.2);
      runtime.score = Math.round(35 + 15 * Math.min(1, runtime.holdAccumS / 4));
      const gaRingsLeft = nextHoopPhase() === 8;
      const gaComplete =
        (hoopCredits(8) && !ac.onGround && !ac.stallWarning) ||
        (runtime.holdAccumS >= 4 && !gaRingsLeft);
      if (gaComplete) {
        setObj(runtime, "goaround", 1, true);
        if (!thenLand) {
          pass(runtime, "Passed go-around — you flew the aeroplane away instead of forcing a landing.");
          return runtime;
        }
        runtime.phaseData.gaDone = 1;
        runtime.phaseData.finalPeakIas = 0;
        runtime.phaseData.shortFinalPeakIas = 0;
        runtime.phase = 2;
        runtime.holdAccumS = 0;
        runtime.cues = [
          {
            id: "ga2",
            severity: "info",
            message: "Go-around complete. Now a left-hand circuit: 1100 ft downwind, then land on the grey runway.",
          },
        ];
      } else if (runtime.holdAccumS >= 4 && gaRingsLeft) {
        runtime.cues = [
          {
            id: "ga",
            severity: "info",
            message: "Good climb — keep going through the next ring before the lesson finishes.",
          },
        ];
      }
      return runtime;
    }

    const onHdg = hdgOn(ac.headingTrueDeg, rwy, hdgTol);
    const descending = ac.vsFpm < -80 || ac.altMslFt < pat - 80;
    const iasOk = ac.iasKts >= (p.iasMinKts ?? 60) && ac.iasKts <= (p.iasMaxKts ?? 110);
    const linedUp = Math.abs(rightM) < CIRCUIT.lineupAbsRightM;
    const onApproach = onFinalApproach(alongM);
    const stable = onHdg && descending && iasOk && !ac.stallWarning && linedUp && onApproach;
    setObj(runtime, "final", stable ? 1 : onHdg ? 0.55 : 0.2, false);
    noteLandingFlaps(runtime, snap);
    const flapMin = landingFlapsMin(runtime, snap);
    const needFlaps = flapMin > 0 && !(runtime.phaseData.hadFlaps ?? 0);
    setCues(runtime, snap, dt, "descent", [
      needFlaps
        ? {
            id: "flaps",
            severity: "hint",
            message: "Landing flaps: press F twice (20°). They add drag so you can fly ~70 kt without a steep nose.",
          }
        : finalCue({
            alongM,
            rightM,
            onHdg,
            linedUp,
            descending,
            iasOk,
            iasKts: ac.iasKts,
            stallWarning: ac.stallWarning,
            onApproach,
            holdS: runtime.holdAccumS,
            rwy,
            headingTrueDeg: ac.headingTrueDeg,
          }),
    ]);
    if (stable) runtime.holdAccumS += dt;
    else runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.2);
    runtime.score = Math.max(runtime.score, 80 + Math.round(Math.min(1, runtime.holdAccumS / 5) * 8));
    if (hoopCredits(6) || (!holdBlocked(6) && runtime.holdAccumS >= 5)) {
      setObj(runtime, "final", 1, true);
      advance();
      if (maybePass("Passed a stable final. Score 100.")) return runtime;
    }
    if (ac.onGround && runtime.elapsedS > 3) {
      setObj(runtime, "final", 1, true);
      runtime.phase = 7;
      runtime.holdAccumS = 0;
      // Fall through so a first-touch firm arrival is scored on this contact,
      // not after the bounce hop has already put us back in the air.
    } else {
      return runtime;
    }
  }

  // 7 — landing
  const settleNeed = p.settleSeconds ?? 0;
  const fieldFt = CIRCUIT.fieldElevFt;
  const aglFt = ac.altMslFt - fieldFt;
  const firstTouch = !(runtime.phaseData.touched ?? 0);
  const sink = firstTouch
    ? Math.abs(ac.justContacted && ac.contactSinkFpm != null ? ac.contactSinkFpm : (runtime.phaseData.lastVs ?? ac.vsFpm))
    : Math.abs(runtime.phaseData.lastVs ?? ac.vsFpm);

  if ((runtime.phaseData.touched ?? 0) && !ac.onGround) {
    runtime.phaseData.bounced = 1;
    runtime.phaseData.rebound = 1;
    runtime.phaseData.bouncePeak = Math.max(runtime.phaseData.bouncePeak ?? 0, aglFt);
    runtime.holdAccumS = 0;
    const goingAround = snap.controls.throttle > 0.55 && (ac.vsFpm > 80 || ac.iasKts > 68);
    if (goingAround) {
      runtime.cues = [
        {
          id: "ld",
          severity: "hint",
          message:
            aglFt > 60
              ? "Go-around — good. Climb away, then come back and land it. Hold a climb attitude (S) and keep the wings level."
              : "Go-around — power and climb. Don't try to salvage this one. Come back for another landing.",
        },
      ];
      if (aglFt > 80) {
        runtime.phase = 6;
        runtime.phaseData.touched = 0;
        runtime.phaseData.rebound = 0;
        runtime.phaseData.bounced = 0;
        runtime.phaseData.goAroundAfterFirm = runtime.phaseData.firmTouch ?? 0;
        runtime.phaseData.finalPeakIas = 0;
        runtime.phaseData.shortFinalPeakIas = 0;
        runtime.holdAccumS = 0;
      }
      setObj(runtime, "landing", 0.4, false, "Go around, then land");
      return runtime;
    }
    if (aglFt > 28) {
      fail(runtime, "You ballooned after touchdown. Hold the flare (S), do not shove the nose down. Reset and let it settle — or go around.");
      return runtime;
    }
    runtime.cues = [
      {
        id: "ld",
        severity: "hint",
        message: "Bounce — hold the flare attitude (S). Do not push the nose down. Let it settle; add a touch of power only if you get high.",
      },
    ];
    setObj(runtime, "landing", 0.7, false, "Stay down after the bounce");
    return runtime;
  }

  if (ac.onGround && runtime.elapsedS > 2) {
    const flared = (runtime.phaseData.flared ?? 0) > 0 || ac.pitchDeg > 1;
    const useSink = firstTouch ? sink : (runtime.phaseData.touchSink ?? sink);
    const soft = useSink <= maxSink;
    const hdgOk = hdgOn(ac.headingTrueDeg, rwy, 30);
    const onStrip = onPaintedRunway(alongM, rightM);
    setObj(runtime, "landing", soft && hdgOk && onStrip ? (settleNeed > 0 ? 0.75 : 1) : 0.55, false);
    if (!onStrip && firstTouch) {
      fail(
        runtime,
        `You landed ${describeLateral(rightM)}, not on the grey runway. LAT is left/right of the paint — grass does not count.`,
      );
      return runtime;
    }
    if (!onStrip && !firstTouch) {
      runtime.phaseData.rolledOff = 1;
      const hdgErr = headingDiff(ac.headingTrueDeg, rwy);
      runtime.cues = [
        {
          id: "ld",
          severity: "warn",
          message:
            hdgErr < -6
              ? "You're rolling onto the grass. Rudder right (E) toward 060 — after touchdown the wheels follow the nose, not the crab."
              : hdgErr > 6
                ? "You're rolling onto the grass. Rudder left (Q) toward 060 so the wheels stay on the paint."
                : "You're rolling off the paint. Steer with rudder (Q/E) back to 060.",
        },
      ];
      runtime.score = Math.max(runtime.score, 80);
      return runtime;
    }
    const roomToRecover = alongM < CIRCUIT.stripHalfLengthM - 180;
    if (!soft && firstTouch) {
      // Near the numbers there is still runway — bounce, settle, or go around.
      // A crash rate, or a firm arrival with no pavement left, still ends it.
      if (onStrip && roomToRecover && sink < 1200) {
        runtime.phaseData.touched = 1;
        runtime.phaseData.touchSink = sink;
        runtime.phaseData.touchIas = ac.iasKts;
        runtime.phaseData.firmTouch = 1;
        runtime.phaseData.bounced = 1;
        runtime.holdAccumS = 0;
        runtime.cues = [
          {
            id: "ld",
            severity: "warn",
            message: `Firm arrival (${Math.round(sink)} fpm) — that can bounce. Hold the flare (S), do not shove the nose down. Let it settle, or go around (power and climb).`,
          },
        ];
        setObj(runtime, "landing", 0.45, false, "Recover the firm arrival");
        runtime.score = Math.max(runtime.score, 70);
        return runtime;
      }
      fail(
        runtime,
        roomToRecover
          ? `Firm arrival (${Math.round(useSink)} fpm). Aim below ${maxSink} fpm — flare with S before touchdown.`
          : `Firm arrival (${Math.round(useSink)} fpm) with little runway left. Aim below ${maxSink} fpm, or go around earlier.`,
      );
      return runtime;
    }
    if (!firstTouch && (runtime.phaseData.rebound ?? 0) && sink > maxSink + 120) {
      fail(
        runtime,
        `Second firm arrival (${Math.round(sink)} fpm). Hold the flare or go around — don't drive it on.`,
      );
      return runtime;
    }
    if (!firstTouch) runtime.phaseData.rebound = 0;
    if (firstTouch) {
      runtime.phaseData.touched = 1;
      runtime.phaseData.touchSink = sink;
      runtime.phaseData.touchIas = ac.iasKts;
      runtime.holdAccumS = 0;
    }
    if (settleNeed > 0 && runtime.holdAccumS < settleNeed) {
      runtime.holdAccumS += dt;
      setObj(
        runtime,
        "landing",
        0.75 + 0.25 * (runtime.holdAccumS / settleNeed),
        false,
        `Stay down — ${runtime.holdAccumS.toFixed(1)}/${settleNeed.toFixed(1)}s`,
      );
      const hdgErr = headingDiff(ac.headingTrueDeg, rwy);
      runtime.cues = [
        {
          id: "ld",
          severity: Math.abs(hdgErr) > 10 ? "hint" : "info",
          message:
            hdgErr < -8
              ? `On the paint. Rudder right (E) to 060 — a left crab will roll you onto the grass. ${runtime.holdAccumS.toFixed(1)}/${settleNeed.toFixed(1)}s.`
              : hdgErr > 8
                ? `On the paint. Rudder left (Q) to 060 so the wheels stay on the strip. ${runtime.holdAccumS.toFixed(1)}/${settleNeed.toFixed(1)}s.`
                : (runtime.phaseData.bounced ?? 0)
                  ? `Good, you're down again. Hold the flare and keep power low — ${runtime.holdAccumS.toFixed(1)}/${settleNeed.toFixed(1)}s.`
                  : `On the runway. Keep it there — hold the flare (S), power idle. ${runtime.holdAccumS.toFixed(1)}/${settleNeed.toFixed(1)}s.`,
        },
      ];
      runtime.score = Math.max(runtime.score, 88);
      return runtime;
    }
    if ((runtime.phaseData.rolledOff ?? 0) && !onPaintedRunway(alongM, rightM)) {
      fail(
        runtime,
        "You rolled off the paint after a good touch. After touchdown, rudder to 060 — the crab that held the centreline in the air will take you sideways on the ground.",
      );
      return runtime;
    }
    if (landingFlapsMin(runtime, snap) > 0 && !(runtime.phaseData.hadFlaps ?? 0)) {
      const requireFlaps = practiceLevelOf(snap) === "advanced" && !activeParams(runtime).flapsTeach;
      if (requireFlaps) {
        fail(
          runtime,
          "On the paint, but flaps were still up. Press F twice on final for 20° — then you can fly about 70 kt without a steep nose.",
        );
        return runtime;
      }
      runtime.powerMissSec = runtime.powerMissSec ?? {};
      runtime.powerMissSec["flaps-up"] = Math.max(runtime.powerMissSec["flaps-up"] ?? 0, 3);
    }
    const touchIas = runtime.phaseData.touchIas ?? ac.iasKts;
    const approachIas = Math.max(runtime.phaseData.shortFinalPeakIas ?? 0, runtime.phaseData.finalPeakIas ?? 0, touchIas);
    const fast = touchIas > 85 || approachIas > 95;
    runtime.score = flared ? 100 : 92;
    if (fast) runtime.score = Math.min(runtime.score, 88);
    if (runtime.phaseData.bounced) runtime.score = Math.min(runtime.score, 90);
    const speedNote = fast
      ? ` Approach was fast (${Math.round(Math.max(touchIas, approachIas))} kt). Next time: once you are level at 1100 ft, ease power. Keep reducing toward idle or about 10% on final so you can hold the descent attitude without the speed rising.`
      : "";
    const bounceNote = runtime.phaseData.firmTouch
      ? ` First touch was firm (${Math.round(runtime.phaseData.touchSink ?? useSink)} fpm) — you recovered. Next time flare a little earlier.`
      : runtime.phaseData.bounced
        ? " You bounced, then settled — next time hold the flare a little longer."
        : "";
    pass(
      runtime,
      `On the runway — ${Math.round(useSink)} fpm. ${flared ? "Nice flare." : "Next time ease S to flare."}${bounceNote} Score ${runtime.score}.${speedNote}`,
    );
    return runtime;
  }

  if (ac.pitchDeg > 2 && ac.altMslFt < 250 && ac.vsFpm > -700) runtime.phaseData.flared = 1;
  setObj(runtime, "landing", ac.altMslFt < 300 ? 0.45 : 0.2, false);
  noteLandingFlaps(runtime, snap);
  runtime.cues = [landingCue({ rightM, altMslFt: ac.altMslFt, stallWarning: ac.stallWarning })];
  runtime.score = Math.max(runtime.score, 88);
  return runtime;
}

/** Count good level-off time; ignore brief corrections so the clock does not thrash. */
function creditLevelHold(runtime: LessonRuntime, dt: number, good: boolean): void {
  if (good) {
    runtime.holdAccumS += dt;
    runtime.phaseData.outS = 0;
    return;
  }
  runtime.phaseData.outS = (runtime.phaseData.outS ?? 0) + dt;
  if (runtime.phaseData.outS > 1.4) {
    runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.25);
  }
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
