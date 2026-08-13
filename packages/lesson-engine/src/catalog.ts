import type { AnyLessonDef, FlightLessonDef, GroundLessonDef, LessonMeta } from "./types.js";

const flightInit = (
  partial: Partial<FlightLessonDef["initial"]> & Pick<FlightLessonDef["initial"], "altMslFt" | "throttle">,
): FlightLessonDef["initial"] => ({
  iasKts: 95,
  headingTrueDeg: 60,
  stabilityAssist: 0.25,
  ...partial,
});

/** Module 0 — Ground School Lite */
export const M0_L01: GroundLessonDef = {
  id: "M0-L01",
  moduleId: "M0",
  title: "Welcome & Controls",
  kind: "ground",
  groundType: "welcome",
  summary: "Meet the aircraft controls and confirm this is a training game.",
  estMinutes: 8,
  requires: null,
  briefing: [
    "Welcome to Flight Learning Simulator.",
    "You will learn on a light high-wing trainer based at Jandakot.",
    "This is a game for practice — not dual instruction and not a licence course.",
  ],
};

export const M0_L02: GroundLessonDef = {
  id: "M0-L02",
  moduleId: "M0",
  title: "Axes of Flight",
  kind: "ground",
  groundType: "axes-quiz",
  summary: "Pitch, roll, and yaw — the three axes you control.",
  estMinutes: 10,
  requires: "M0-L01",
  briefing: ["Aircraft move about three axes. Match each name to what it does."],
};

export const M0_L03: FlightLessonDef = {
  id: "M0-L03",
  moduleId: "M0",
  title: "Controls in Motion",
  kind: "flight",
  mode: "axis-demo",
  summary: "Feel pitch, roll, and yaw from a stable demo flight.",
  estMinutes: 12,
  requires: "M0-L02",
  briefing: [
    "You start in stable flight. The coach will ask for each control in turn.",
    "Hold the requested input for a couple of seconds so you feel the attitude change.",
    "Notice that pitching up bleeds airspeed and pitching down makes it rise — that is energy.",
    "Small inputs are enough — this is exploration, not precision flying yet.",
  ],
  initial: flightInit({ altMslFt: 2500, iasKts: 95, throttle: 0.65, stabilityAssist: 0.4 }),
  hardFailAltFt: 800,
  params: {
    targetAltMslFt: 2500,
    altToleranceFt: 400,
    axisHoldSeconds: 2,
    bankToleranceDeg: 45,
    iasMinKts: 55,
    iasMaxKts: 140,
  },
};

export const M0_L04: GroundLessonDef = {
  id: "M0-L04",
  moduleId: "M0",
  title: "Flight Instruments",
  kind: "ground",
  groundType: "instruments-quiz",
  summary: "Match the six basic instruments to what they tell you.",
  estMinutes: 12,
  requires: "M0-L03",
  briefing: ["These instruments will appear on your HUD and later in a fuller cockpit."],
};

export const M0_L05: GroundLessonDef = {
  id: "M0-L05",
  moduleId: "M0",
  title: "Checklist Culture",
  kind: "ground",
  groundType: "checklist",
  summary: "Do–verify: complete a simple before-takeoff flow with the coach.",
  estMinutes: 10,
  requires: "M0-L04",
  briefing: ["Checklists catch mistakes. Read the item, do the action, then confirm."],
};

export const M0_PROF: GroundLessonDef = {
  id: "M0-PROF",
  moduleId: "M0",
  title: "Module 0 Proficiency",
  kind: "ground",
  groundType: "proficiency",
  summary: "Quick check: axes, instruments, and safety framing.",
  estMinutes: 8,
  requires: "M0-L05",
  briefing: ["Show you remember the essentials before basic maneuvers."],
};

/** Module 1 — Basic maneuvers */
export const M1_L01: FlightLessonDef = {
  id: "M1-L01",
  moduleId: "M1",
  title: "Straight & Level",
  kind: "flight",
  mode: "hold",
  summary: "Hold altitude and keep the wings roughly level.",
  estMinutes: 12,
  requires: "M0-PROF",
  requiresAny: ["M0-PROF", "M0-L05"], // L05 path or PROF; also grandfather via progress helper
  briefing: [
    "You are airborne in the practice area near Jandakot.",
    "Goal: hold altitude and keep the wings roughly level.",
    "Pitch gently for altitude — raising the nose will also bleed airspeed.",
    "Pass: accumulate 45 seconds within ±110 ft with wings nearly level (first lesson — still friendly).",
  ],
  initial: flightInit({ altMslFt: 2000, throttle: 0.65, stabilityAssist: 0.28 }),
  hardFailAltFt: 480,
  params: {
    targetAltMslFt: 2000,
    altToleranceFt: 110,
    holdSeconds: 45,
    bankToleranceDeg: 10,
    iasMinKts: 72,
    iasMaxKts: 120,
  },
};

export const M1_L02: FlightLessonDef = {
  id: "M1-L02",
  moduleId: "M1",
  title: "Power for Airspeed",
  kind: "flight",
  mode: "airspeed",
  summary: "Hold altitude while capturing a target airspeed with power.",
  estMinutes: 12,
  requires: "M1-L01",
  briefing: [
    "Stay near 2000 ft and use throttle to settle near 90 kt.",
    "Set attitude for level flight, then adjust power. Pitching to hold height will change speed — that's energy.",
    "Pass: 45 seconds with altitude and airspeed both in band.",
  ],
  initial: flightInit({ altMslFt: 2000, iasKts: 108, throttle: 0.78, stabilityAssist: 0.2 }),
  hardFailAltFt: 400,
  params: {
    targetAltMslFt: 2000,
    altToleranceFt: 90,
    holdSeconds: 45,
    bankToleranceDeg: 10,
    iasMinKts: 84,
    iasMaxKts: 96,
  },
};

export const M1_L03: FlightLessonDef = {
  id: "M1-L03",
  moduleId: "M1",
  title: "Climbs",
  kind: "flight",
  mode: "climb",
  summary: "Climb from 2000 to 3000 ft, then level off.",
  estMinutes: 12,
  requires: "M1-L02",
  briefing: [
    "Add power first, then raise the nose to a climb attitude. Watch airspeed — too high a nose bleeds speed toward the stall.",
    "Climb toward 3000 ft near Vy (~74 kt). When you get there, lower the nose and reduce power to level off.",
    "Pass: reach the target in the climb-speed band, then hold level for 22 seconds.",
  ],
  initial: flightInit({ altMslFt: 2000, iasKts: 90, throttle: 0.72, stabilityAssist: 0.18 }),
  hardFailAltFt: 550,
  params: {
    targetAltMslFt: 2000,
    captureAltMslFt: 3000,
    altToleranceFt: 90,
    holdSeconds: 22,
    bankToleranceDeg: 12,
    climbIasMinKts: 68,
    climbIasMaxKts: 88,
    minClimbFpm: 280,
    levelOffVsFpm: 160,
    iasMinKts: 70,
    iasMaxKts: 115,
  },
};

export const M1_L04: FlightLessonDef = {
  id: "M1-L04",
  moduleId: "M1",
  title: "Descents",
  kind: "flight",
  mode: "descent",
  summary: "Descend from 3000 to 2000 ft, then level off smoothly.",
  estMinutes: 12,
  requires: "M1-L03",
  briefing: [
    "Reduce power first. If you only push the nose down, airspeed will rush up — that's the energy trade.",
    "Aim for 2000 ft without exceeding about 110 kt, then level off without ballooning.",
    "Pass: capture the altitude and hold level for 22 seconds.",
  ],
  initial: flightInit({ altMslFt: 3000, iasKts: 95, throttle: 0.52, stabilityAssist: 0.18 }),
  hardFailAltFt: 550,
  params: {
    targetAltMslFt: 3000,
    captureAltMslFt: 2000,
    altToleranceFt: 90,
    holdSeconds: 22,
    bankToleranceDeg: 12,
    minDescentFpm: -200,
    levelOffVsFpm: 160,
    iasMinKts: 75,
    iasMaxKts: 112,
  },
};

export const M1_L05: FlightLessonDef = {
  id: "M1-L05",
  moduleId: "M1",
  title: "Medium Turns",
  kind: "flight",
  mode: "turn",
  summary: "Roll into a ~30° bank turn through 180°, then roll out.",
  estMinutes: 15,
  requires: "M1-L04",
  briefing: [
    "From straight and level, roll to about 30° bank and turn through 180°.",
    "A bank increases load — you will sink unless you add a little back pressure, which also costs speed.",
    "Hold altitude ±100 ft. Roll out within about 12° of the reciprocal heading.",
  ],
  initial: flightInit({ altMslFt: 2500, iasKts: 95, throttle: 0.68, stabilityAssist: 0.12 }),
  hardFailAltFt: 380,
  params: {
    targetAltMslFt: 2500,
    altToleranceFt: 100,
    holdSeconds: 8,
    bankToleranceDeg: 10,
    targetBankMinDeg: 25,
    targetBankMaxDeg: 35,
    turnHeadingDeltaDeg: 180,
    rolloutToleranceDeg: 12,
    iasMinKts: 75,
    iasMaxKts: 115,
  },
};

export const M1_L06: FlightLessonDef = {
  id: "M1-L06",
  moduleId: "M1",
  title: "Combined Maneuvers",
  kind: "flight",
  mode: "combined",
  summary: "Climb, turn, descend — string basic skills together.",
  estMinutes: 18,
  requires: "M1-L05",
  briefing: [
    "Phase 1: climb to 2800 ft and level off (altitude ±100 ft).",
    "Phase 2: turn about 90° at medium bank while holding height.",
    "Phase 3: descend back to 2200 ft without overspeeding, then level off.",
    "Smooth energy management — power and attitude together.",
  ],
  initial: flightInit({ altMslFt: 2200, iasKts: 92, throttle: 0.7, stabilityAssist: 0.08 }),
  hardFailAltFt: 520,
  params: {
    targetAltMslFt: 2200,
    altToleranceFt: 100,
    holdSeconds: 10,
    bankToleranceDeg: 12,
    targetBankMinDeg: 20,
    targetBankMaxDeg: 36,
    turnHeadingDeltaDeg: 90,
    rolloutToleranceDeg: 14,
    climbIasMinKts: 68,
    climbIasMaxKts: 92,
    minClimbFpm: 250,
    minDescentFpm: -180,
    levelOffVsFpm: 170,
    iasMinKts: 70,
    iasMaxKts: 118,
  },
};

export const M1_PROF: FlightLessonDef = {
  id: "M1-PROF",
  moduleId: "M1",
  title: "Module 1 Proficiency",
  kind: "flight",
  mode: "hold",
  summary: "Tighter straight-and-level with less help — prove the basics.",
  estMinutes: 10,
  requires: "M1-L06",
  briefing: [
    "Assist is off. Hold 2500 ft ±55 ft, wings level, 88–108 kt, continuously for 50 seconds.",
    "Leaving the band resets the timer. Coach talk is minimal. Fly smoothly.",
  ],
  initial: flightInit({ altMslFt: 2500, iasKts: 95, throttle: 0.65, stabilityAssist: 0 }),
  hardFailAltFt: 280,
  params: {
    targetAltMslFt: 2500,
    altToleranceFt: 55,
    holdSeconds: 50,
    bankToleranceDeg: 6,
    iasMinKts: 88,
    iasMaxKts: 108,
    holdContinuous: true,
  },
};

/** Module 2 — Energy, slow flight, stalls */
export const M2_L01: FlightLessonDef = {
  id: "M2-L01",
  moduleId: "M2",
  title: "Energy Trade",
  kind: "flight",
  mode: "energy",
  summary: "Pitch up to bleed speed, pitch down to gain it — without relying on throttle.",
  estMinutes: 12,
  requires: "M1-PROF",
  requiresAny: ["M1-PROF", "M1-L06"],
  briefing: [
    "Leave the throttle alone. Pitch is how you move energy between speed and height.",
    "Raise the nose until airspeed drops at least 18 kt, then lower it until speed builds back at least 18 kt.",
    "Finish by recapturing 2600 ft, wings level.",
  ],
  initial: flightInit({ altMslFt: 2600, iasKts: 98, throttle: 0.65, stabilityAssist: 0.08 }),
  hardFailAltFt: 900,
  params: {
    targetAltMslFt: 2600,
    altToleranceFt: 140,
    holdSeconds: 8,
    bankToleranceDeg: 15,
    energyDropKts: 18,
    energyRiseKts: 18,
    iasMinKts: 55,
    iasMaxKts: 150,
  },
};

export const M2_L02: FlightLessonDef = {
  id: "M2-L02",
  moduleId: "M2",
  title: "Slow Flight",
  kind: "flight",
  mode: "airspeed",
  summary: "Hold height in the 58–70 kt band — mushy controls, high nose, precise power.",
  estMinutes: 14,
  requires: "M2-L01",
  briefing: [
    "Slow to 58–70 kt and hold 2400 ft. Controls will feel heavier and less crisp.",
    "Do not raise the nose to get speed back — that bleeds more speed and leads to a stall.",
    "If you get slow or idle: lower the nose (W) and add power (Shift, or press 6 for 60%).",
    "0% on the lever is idle, not engine off. A tap of Shift jumps power immediately.",
    "If the stall horn sounds, lower the nose first, then add power.",
    "Pass: 40 continuous seconds in both bands, wings nearly level.",
  ],
  initial: flightInit({ altMslFt: 2400, iasKts: 90, throttle: 0.48, stabilityAssist: 0.06 }),
  hardFailAltFt: 420,
  params: {
    targetAltMslFt: 2400,
    altToleranceFt: 90,
    holdSeconds: 40,
    bankToleranceDeg: 10,
    iasMinKts: 58,
    iasMaxKts: 70,
    holdContinuous: true,
  },
};

export const M2_L03: FlightLessonDef = {
  id: "M2-L03",
  moduleId: "M2",
  title: "Stall Recognition",
  kind: "flight",
  mode: "stall-recovery",
  summary: "Feel the buffet/horn, then recover on first indication.",
  estMinutes: 12,
  requires: "M2-L02",
  briefing: [
    "From 3000 ft, reduce power and raise the nose until the stall warning sounds.",
    "On the first warning: lower the nose, add power, wings level. Do not wait for a full break.",
    "Pass: recover with less than 350 ft lost and return to flying speed.",
  ],
  initial: flightInit({ altMslFt: 3000, iasKts: 85, throttle: 0.4, stabilityAssist: 0.05 }),
  hardFailAltFt: 1100,
  params: {
    targetAltMslFt: 3000,
    altToleranceFt: 200,
    holdSeconds: 6,
    bankToleranceDeg: 18,
    stallHoldSeconds: 0.6,
    maxAltLossFt: 350,
    iasMinKts: 50,
    iasMaxKts: 140,
  },
};

export const M2_L04: FlightLessonDef = {
  id: "M2-L04",
  moduleId: "M2",
  title: "Stall Recovery",
  kind: "flight",
  mode: "stall-recovery",
  summary: "Hold the stall a moment, then a clean recovery with limited height loss.",
  estMinutes: 14,
  requires: "M2-L03",
  briefing: [
    "Idle, raise the nose, and hold the stall warning for about 1.5 seconds.",
    "Recover: nose down first, then power, wings level. Climbing out too soon can cause a secondary stall.",
    "Pass: recover, lose less than 280 ft from the break, then hold a stable climb-out.",
  ],
  initial: flightInit({ altMslFt: 3200, iasKts: 80, throttle: 0.35, stabilityAssist: 0 }),
  hardFailAltFt: 1200,
  params: {
    targetAltMslFt: 3200,
    altToleranceFt: 180,
    holdSeconds: 7,
    bankToleranceDeg: 14,
    stallHoldSeconds: 1.5,
    maxAltLossFt: 280,
    iasMinKts: 50,
    iasMaxKts: 140,
  },
};

export const M2_PROF: FlightLessonDef = {
  id: "M2-PROF",
  moduleId: "M2",
  title: "Module 2 Proficiency",
  kind: "flight",
  mode: "stall-recovery",
  summary: "No assist, light gusts: stall, recover cleanly, then fly away stable.",
  estMinutes: 12,
  requires: "M2-L04",
  briefing: [
    "Assist is off and there is a light gust. Demonstrate a stall and a disciplined recovery.",
    "Hold the warning ~1.2 s, recover with less than 240 ft lost, then hold 80–105 kt wings level.",
  ],
  initial: flightInit({
    altMslFt: 3300,
    iasKts: 88,
    throttle: 0.45,
    stabilityAssist: 0,
    windFromDegTrue: 240,
    windSpeedKts: 6,
    windGustKts: 5,
  }),
  hardFailAltFt: 1000,
  params: {
    targetAltMslFt: 3300,
    altToleranceFt: 150,
    holdSeconds: 8,
    bankToleranceDeg: 10,
    stallHoldSeconds: 1.2,
    maxAltLossFt: 240,
    iasMinKts: 80,
    iasMaxKts: 105,
  },
};

export const SB_PRACTICE: FlightLessonDef = {
  id: "SB-practice-area",
  moduleId: "SB",
  title: "Practice Area (Free Flight)",
  kind: "sandbox",
  mode: "free",
  summary: "Calm free flight north-east of Jandakot. No pass/fail.",
  estMinutes: 0,
  requires: "M1-L04",
  requiresAny: ["M1-L04", "M1-PROF", "M1-L06"],
  briefing: [
    "Sandbox — explore the practice area.",
    "No scoring. Pause anytime. Reset returns you here.",
    "Try energy trades: pitch up and watch speed fall, pitch down and watch it rise.",
  ],
  initial: flightInit({ altMslFt: 2500, iasKts: 95, throttle: 0.65, stabilityAssist: 0.1 }),
  hardFailAltFt: 5000,
  params: {
    targetAltMslFt: 2500,
    altToleranceFt: 2000,
    bankToleranceDeg: 90,
    iasMinKts: 0,
    iasMaxKts: 200,
  },
};

export const ALL_LESSONS: AnyLessonDef[] = [
  M0_L01,
  M0_L02,
  M0_L03,
  M0_L04,
  M0_L05,
  M0_PROF,
  M1_L01,
  M1_L02,
  M1_L03,
  M1_L04,
  M1_L05,
  M1_L06,
  M1_PROF,
  M2_L01,
  M2_L02,
  M2_L03,
  M2_L04,
  M2_PROF,
  SB_PRACTICE,
];

export const MODULES: { id: string; title: string; description: string; lessonIds: string[] }[] = [
  {
    id: "M0",
    title: "Module 0 · Ground School Lite",
    description: "Controls, axes, instruments, and checklist habits — before precision flying.",
    lessonIds: ["M0-L01", "M0-L02", "M0-L03", "M0-L04", "M0-L05", "M0-PROF"],
  },
  {
    id: "M1",
    title: "Module 1 · Basic Maneuvers",
    description: "Straight & level, power, climbs, descents, and medium turns — tolerances tighten as you go.",
    lessonIds: ["M1-L01", "M1-L02", "M1-L03", "M1-L04", "M1-L05", "M1-L06", "M1-PROF"],
  },
  {
    id: "M2",
    title: "Module 2 · Energy, Slow Flight & Stalls",
    description: "Pitch trades speed for height. Then slow flight, stall recognition, and recovery.",
    lessonIds: ["M2-L01", "M2-L02", "M2-L03", "M2-L04", "M2-PROF"],
  },
  {
    id: "SB",
    title: "Sandbox",
    description: "Free flight in the practice area once you have basic control.",
    lessonIds: ["SB-practice-area"],
  },
];

export function getLesson(id: string): AnyLessonDef | undefined {
  return ALL_LESSONS.find((l) => l.id === id);
}

export function getFlightLesson(id: string): FlightLessonDef | undefined {
  const l = getLesson(id);
  return l && (l.kind === "flight" || l.kind === "sandbox") ? l : undefined;
}

export function getGroundLesson(id: string): GroundLessonDef | undefined {
  const l = getLesson(id);
  return l && l.kind === "ground" ? l : undefined;
}

export function listMetas(): LessonMeta[] {
  return ALL_LESSONS.map(({ id, moduleId, title, kind, summary, estMinutes, requires, requiresAny }) => ({
    id,
    moduleId,
    title,
    kind,
    summary,
    estMinutes,
    requires: requires ?? null,
    requiresAny,
  }));
}
