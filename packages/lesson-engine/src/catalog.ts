import { CIRCUIT, positionOnCircuit } from "@fls/sim-core";
import type {
  AnyLessonDef,
  FlightLessonDef,
  GroundLessonDef,
  LessonMeta,
  LessonStage,
  QuizQuestion,
} from "./types.js";

const flightInit = (
  partial: Partial<FlightLessonDef["initial"]> & Pick<FlightLessonDef["initial"], "altMslFt" | "throttle">,
): FlightLessonDef["initial"] => ({
  iasKts: 95,
  headingTrueDeg: 60,
  stabilityAssist: 0.25,
  ...partial,
});

/** Place a lesson start on the 06 along/right grid. */
const atRwy = (
  alongM: number,
  rightM: number,
  partial: Partial<FlightLessonDef["initial"]> & Pick<FlightLessonDef["initial"], "altMslFt" | "throttle">,
): FlightLessonDef["initial"] => {
  const { x, z } = positionOnCircuit(alongM, rightM);
  return flightInit({ ...partial, xM: x, zM: z });
};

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
    "Rudder (Q/E) yaws the nose. It does not bank the wings — bank (A/D) is what turns you. A little rudder keeps the nose with the bank.",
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
  summary: "Do–verify: walk a short before-flight flow with the coach, one item at a time.",
  estMinutes: 10,
  requires: "M0-L04",
  briefing: [
    "This lesson is about checklist habit, not memorising a real POH.",
    "Read the item, do the action (or acknowledge it), then confirm. The coach will say why that step comes now.",
    "You cannot skip ahead — that is the point. Finish the flow for 100.",
  ],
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
  summary: "Climb up to 2000 ft, level the wings, then hold straight and level.",
  estMinutes: 12,
  requires: "M0-PROF",
  requiresAny: ["M0-PROF", "M0-L05"], // L05 path or PROF; also grandfather via progress helper
  briefing: [
    "You start low, with a wing down — the aircraft will not pass itself.",
    "Climb to 2000 ft, roll the wings level, and stay near heading 060.",
    "Pitch gently for altitude. Small roll inputs keep the wings level.",
    "Pass: hold 2000 ft ±90 ft, wings within 8°, heading within 20°, continuously for 40 seconds.",
  ],
  initial: flightInit({
    altMslFt: 1680,
    iasKts: 92,
    throttle: 0.62,
    stabilityAssist: 0.16,
    bankDeg: 22,
  }),
  hardFailAltFt: 480,
  params: {
    targetAltMslFt: 2000,
    altToleranceFt: 90,
    holdSeconds: 40,
    bankToleranceDeg: 8,
    headingToleranceDeg: 20,
    iasMinKts: 72,
    iasMaxKts: 120,
    holdContinuous: true,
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
    "Add power first (Shift or 8), then raise the nose (S) into a climb. Watch airspeed — too high a nose bleeds speed.",
    "Climb toward 3000 ft. Around 74 kt is a good climb speed, not a precise target.",
    "To level off: lower the nose (W) and ease power (Ctrl). Attitude first, then power — there is no single magic throttle number.",
    "Small corrections are fine. The hold clock ignores brief blips. Pass: stay near 3000 ft, roughly level, for 16 seconds.",
  ],
  initial: flightInit({ altMslFt: 2000, iasKts: 90, throttle: 0.75, stabilityAssist: 0.22 }),
  hardFailAltFt: 550,
  params: {
    targetAltMslFt: 2000,
    captureAltMslFt: 3000,
    altToleranceFt: 120,
    holdSeconds: 16,
    bankToleranceDeg: 15,
    climbIasMinKts: 65,
    climbIasMaxKts: 95,
    minClimbFpm: 220,
    levelOffVsFpm: 280,
    iasMinKts: 65,
    iasMaxKts: 125,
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
    "Pass: capture the altitude and hold roughly level for 16 seconds. Brief corrections will not reset the clock.",
  ],
  initial: flightInit({ altMslFt: 3000, iasKts: 95, throttle: 0.52, stabilityAssist: 0.2 }),
  hardFailAltFt: 550,
  params: {
    targetAltMslFt: 3000,
    captureAltMslFt: 2000,
    altToleranceFt: 120,
    holdSeconds: 16,
    bankToleranceDeg: 15,
    minDescentFpm: -180,
    levelOffVsFpm: 280,
    iasMinKts: 70,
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
    "E is the right pedal: it yaws the yellow nose to YOUR right. Q yaws it left. Bank (A/D) is what curves the path you fly.",
    "The camera follows where you are going. If the nose points off that path, the ball walks out — chase it with Q/E until nose and path match.",
    "In a bank the wing must work harder, so you will sink unless you ease the nose up a little (S) — that is “back pressure,” not extra throttle.",
    "A bit of S holds height; too much S bleeds speed. Add a touch of power (Shift) only if airspeed starts to fall.",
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
  summary: "Capture 2500 ft from an off-condition, then hold tight S&L with assist off.",
  estMinutes: 10,
  requires: "M1-L06",
  briefing: [
    "You start low, a wing down, and a bit fast. Assist is off.",
    "Level the wings, climb to 2500 ft, settle 88–108 kt, and stay near heading 060.",
    "Pass: hold 2500 ±55 ft, bank within 6°, heading within 18°, continuously for 50 seconds.",
    "Leaving the band resets the timer. Light gusts — you have to fly it.",
  ],
  initial: flightInit({
    altMslFt: 2320,
    iasKts: 112,
    throttle: 0.72,
    stabilityAssist: 0,
    bankDeg: 16,
    windFromDegTrue: 200,
    windSpeedKts: 4,
    windGustKts: 5,
  }),
  hardFailAltFt: 280,
  params: {
    targetAltMslFt: 2500,
    altToleranceFt: 55,
    holdSeconds: 50,
    bankToleranceDeg: 6,
    headingToleranceDeg: 18,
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
    "From 3000 ft, reduce power and raise the nose until the stall horn sounds (and STALL HORN flashes on the HUD).",
    "Turn your volume up — the horn is a high, pulsing tone. If the browser blocked sound, the red STALL HORN banner still counts.",
    "On the first warning: lower the nose, add power, wings level. Do not wait for a full break.",
    "The first horn counts — you do not need to hold it. Then stay in controlled flight for a few seconds.",
    "Pass: recover with less than 350 ft lost and return to flying speed.",
  ],
  initial: flightInit({ altMslFt: 3000, iasKts: 85, throttle: 0.4, stabilityAssist: 0.05 }),
  hardFailAltFt: 1100,
  params: {
    targetAltMslFt: 3000,
    altToleranceFt: 200,
    holdSeconds: 5,
    bankToleranceDeg: 18,
    stallHoldSeconds: 0,
    maxAltLossFt: 350,
    iasMinKts: 55,
    iasMaxKts: 150,
  },
};

export const M2_L04: FlightLessonDef = {
  id: "M2-L04",
  moduleId: "M2",
  title: "Stall Recovery",
  kind: "flight",
  mode: "stall-recovery",
  summary: "Hold the stall horn about 1.5 seconds, then a clean recovery with limited height loss.",
  estMinutes: 14,
  requires: "M2-L03",
  briefing: [
    "Idle, raise the nose, and hold the stall horn (tone + STALL HORN banner) for about 1.5 seconds.",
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

/** Module 3 — Takeoff, circuit, landing (left-hand 06 at YPJT) */
export const M3_L01: FlightLessonDef = {
  id: "M3-L01",
  moduleId: "M3",
  title: "Takeoff",
  kind: "flight",
  mode: "circuit",
  summary: "Full power, roll, rotate at ~55 kt, and climb away from runway 06.",
  estMinutes: 10,
  requires: "M2-PROF",
  requiresAny: ["M2-PROF", "M2-L04"],
  briefing: [
    "You are lined up on runway 06 at Jandakot. This is a left-hand circuit later — today is the takeoff only.",
    "Hold Shift (or tap 9) for power. Q/E keep you roughly on heading 060.",
    "At about 55 kt ease S to rotate. Climb to ~550 ft without stalling.",
    "Pass: airborne and a stable climb. Do not try to land.",
  ],
  initial: atRwy(-450, 0, {
    altMslFt: 99,
    iasKts: 0,
    headingTrueDeg: 60,
    throttle: 0,
    stabilityAssist: 0.12,
    onGround: true,
  }),
  hardFailAltFt: 1800,
  params: {
    allowGround: true,
    circuitStart: "ground",
    circuitEnd: "climbout",
    patternAltMslFt: 1100,
    captureAltMslFt: 550,
    rotateMinKts: 55,
    runwayHeadingDeg: 60,
    headingToleranceDeg: 30,
    altToleranceFt: 160,
    iasMinKts: 0,
    iasMaxKts: 140,
  },
};

export const M3_L02: FlightLessonDef = {
  id: "M3-L02",
  moduleId: "M3",
  title: "Crosswind & Downwind",
  kind: "flight",
  mode: "circuit",
  summary: "From climb-out, turn left onto crosswind then downwind at 1100 ft.",
  estMinutes: 12,
  requires: "M3-L01",
  briefing: [
    "You start just after takeoff, climbing on 060. Left-hand circuit.",
    "Five rings. Fly through all of them — the lesson does not finish early.",
    "Ring 1 is ~3 km ahead at 1100 ft on 060. Climb to it; do not turn until you are through.",
    "After each ring the next glow is ahead-left. Keep a little of your current heading, then left 90°.",
    "Crosswind is 330°, then downwind 240° at about 1100 L. Do not cut back toward a ring you already passed.",
  ],
  initial: atRwy(600, 0, {
    altMslFt: 400,
    iasKts: 80,
    headingTrueDeg: 60,
    throttle: 0.88,
    stabilityAssist: 0.1,
  }),
  hardFailAltFt: 1600,
  params: {
    allowGround: true,
    circuitStart: "upwind",
    circuitEnd: "downwind",
    patternAltMslFt: 1100,
    captureAltMslFt: 1100,
    runwayHeadingDeg: 60,
    headingToleranceDeg: 28,
    altToleranceFt: 150,
    targetBankMinDeg: 15,
    targetBankMaxDeg: 40,
    iasMinKts: 65,
    iasMaxKts: 120,
  },
};

export const M3_L03: FlightLessonDef = {
  id: "M3-L03",
  moduleId: "M3",
  title: "Base & Final",
  kind: "flight",
  mode: "circuit",
  summary: "From downwind, turn base then final and hold a stable approach.",
  estMinutes: 12,
  requires: "M3-L02",
  briefing: [
    "You start on downwind at 1100 ft, heading 240. Reduce power a little and start a gentle descent.",
    "Each ring is lower than the last (~3°). Hold that nose attitude through the turns so speed stays around 75–85 kt.",
    "Stay on 240 through the first two rings, then left to 150° for base, then left to 060° for final.",
    "Do not dive for a ring — if you are high, shallow the descent, do not push the nose down hard.",
  ],
  initial: atRwy(0, CIRCUIT.downwindIdealRightM, {
    altMslFt: 1100,
    iasKts: 90,
    headingTrueDeg: 240,
    throttle: 0.62,
    stabilityAssist: 0.08,
  }),
  hardFailAltFt: 1400,
  params: {
    allowGround: true,
    circuitStart: "downwind",
    circuitEnd: "final",
    patternAltMslFt: 1100,
    runwayHeadingDeg: 60,
    headingToleranceDeg: 26,
    altToleranceFt: 150,
    iasMinKts: 62,
    iasMaxKts: 100,
  },
};

export const M3_L04: FlightLessonDef = {
  id: "M3-L04",
  moduleId: "M3",
  title: "Landing",
  kind: "flight",
  mode: "circuit",
  summary: "From short final, flare and touch down without a firm arrival.",
  estMinutes: 12,
  requires: "M3-L03",
  briefing: [
    "You start on a ~2 km final for 06. Three rings sit on the centreline — this is not a turning lesson.",
    "Keep the wings nearly level. Descend through each ring (about 70–75 kt). A 10° heading change is enough if LAT drifts.",
    "Flare is hold-off: when low, ease S to check the sink — not a takeoff rotate.",
    "Pass: on the grey runway, below about 450 fpm, and stay down for a couple of seconds. Grass does not count.",
    "If you arrive firm near the numbers it will bounce — hold the flare and settle, or go around. It will not fail you on the first hop if there is runway left.",
  ],
  initial: atRwy(CIRCUIT.finalGateAlongM, 0, {
    altMslFt: 620,
    iasKts: 75,
    headingTrueDeg: 60,
    throttle: 0.32,
    stabilityAssist: 0.08,
  }),
  hardFailAltFt: 1200,
  params: {
    allowGround: true,
    circuitStart: "final",
    circuitEnd: "landing",
    patternAltMslFt: 1100,
    runwayHeadingDeg: 60,
    headingToleranceDeg: 24,
    maxTouchdownFpm: 450,
    settleSeconds: 2.5,
    iasMinKts: 58,
    iasMaxKts: 100,
  },
};

export const M3_L05: FlightLessonDef = {
  id: "M3-L05",
  moduleId: "M3",
  title: "Full Circuit",
  kind: "flight",
  mode: "circuit",
  summary: "One left-hand circuit: takeoff, downwind at 1100 ft, final, landing.",
  estMinutes: 18,
  requires: "M3-L04",
  briefing: [
    "One complete left-hand circuit: roll, rotate, climb, downwind at 1100 ft, base, final, land.",
    "Once you reach 1100 ft, ease power. Keep reducing toward idle or about 10% on final so speed stays ~70–85 kt.",
    "LAT = left/right of the strip (downwind about 800L–1400L). TO 06 = along the runway.",
    "Stay on downwind until TO 06 is about 2 km past the numbers, then a ~2 km final. Grass does not count.",
    "After touchdown stay on the paint for a couple of seconds — the landing is not done at first contact.",
    "A firm arrival near the numbers will bounce — hold the flare and settle, or go around. It is not an instant fail if there is runway left.",
    "Headings: 060 / 330 / 240 / 150 / 060.",
  ],
  initial: atRwy(-450, 0, {
    altMslFt: 99,
    iasKts: 0,
    headingTrueDeg: 60,
    throttle: 0,
    stabilityAssist: 0.06,
    onGround: true,
  }),
  hardFailAltFt: 1800,
  params: {
    allowGround: true,
    circuitStart: "ground",
    circuitEnd: "landing",
    patternAltMslFt: 1100,
    captureAltMslFt: 550,
    rotateMinKts: 55,
    runwayHeadingDeg: 60,
    headingToleranceDeg: 28,
    altToleranceFt: 160,
    maxTouchdownFpm: 480,
    settleSeconds: 2.5,
    iasMinKts: 60,
    iasMaxKts: 105,
  },
};

export const M3_PROF: FlightLessonDef = {
  id: "M3-PROF",
  moduleId: "M3",
  title: "Module 3 Proficiency",
  kind: "flight",
  mode: "circuit",
  summary: "One clean circuit, assist off, tighter landing.",
  estMinutes: 15,
  requires: "M3-L05",
  briefing: [
    "Assist is off. One complete left-hand circuit to a landing below 380 fpm on the grey runway.",
    "LAT 800L–1400L on downwind. Stay out until TO 06 is ~2 km, then a stable final and a hold-off flare.",
    "After touchdown stay on the paint for a couple of seconds.",
    "A firm arrival near the numbers bounces — hold the flare and settle, or go around. It is not an instant fail if there is runway left.",
  ],
  initial: atRwy(-450, 0, {
    altMslFt: 99,
    iasKts: 0,
    headingTrueDeg: 60,
    throttle: 0,
    stabilityAssist: 0,
    onGround: true,
  }),
  hardFailAltFt: 1400,
  params: {
    allowGround: true,
    circuitStart: "ground",
    circuitEnd: "landing",
    patternAltMslFt: 1100,
    captureAltMslFt: 550,
    rotateMinKts: 55,
    runwayHeadingDeg: 60,
    headingToleranceDeg: 22,
    altToleranceFt: 120,
    maxTouchdownFpm: 380,
    settleSeconds: 2.5,
    iasMinKts: 62,
    iasMaxKts: 98,
  },
};

/** Module 4 — Go-around and crosswind */
export const M4_L01: FlightLessonDef = {
  id: "M4-L01",
  moduleId: "M4",
  title: "Go-Around",
  kind: "flight",
  mode: "circuit",
  summary: "From an unstable final, add power and climb away. Do not force the landing.",
  estMinutes: 10,
  requires: "M3-PROF",
  requiresAny: ["M3-PROF", "M3-L04"],
  briefing: [
    "You are high and close on final. This approach is not one to land.",
    "Decision: go around. Full power (Shift or 9), climb attitude (S), fly through both rings — the second is the climb-away gate.",
    "Do not try to salvage the landing. If the wheels touch, the lesson fails.",
  ],
  initial: atRwy(-900, 0, {
    altMslFt: 520,
    iasKts: 85,
    headingTrueDeg: 60,
    throttle: 0.28,
    stabilityAssist: 0.08,
  }),
  hardFailAltFt: 1600,
  params: {
    allowGround: true,
    circuitStart: "final",
    circuitEnd: "goaround",
    patternAltMslFt: 1100,
    runwayHeadingDeg: 60,
    headingToleranceDeg: 30,
    iasMinKts: 60,
    iasMaxKts: 110,
  },
};

export const M4_L02: FlightLessonDef = {
  id: "M4-L02",
  moduleId: "M4",
  title: "Settle the Landing",
  kind: "flight",
  mode: "circuit",
  summary: "From very short final, flare and stay down — do not bounce back into the air.",
  estMinutes: 10,
  requires: "M4-L01",
  briefing: [
    "You start just above the runway. Idle or near-idle, flare with S, and let it stay on the ground.",
    "If you bounce: hold the flare attitude, do not shove the nose down. Add a little power only if you balloon high.",
    "The lesson waits a couple of seconds after first contact — it will not pass if you bounce back into the air.",
  ],
  initial: atRwy(-600, 0, {
    altMslFt: 220,
    iasKts: 70,
    headingTrueDeg: 60,
    throttle: 0.18,
    stabilityAssist: 0.06,
  }),
  hardFailAltFt: 1100,
  params: {
    allowGround: true,
    circuitStart: "final",
    circuitEnd: "landing",
    patternAltMslFt: 1100,
    runwayHeadingDeg: 60,
    headingToleranceDeg: 22,
    maxTouchdownFpm: 420,
    settleSeconds: 4,
    iasMinKts: 55,
    iasMaxKts: 95,
  },
};

export const M4_L03: GroundLessonDef = {
  id: "M4-L03",
  moduleId: "M4",
  title: "Crosswind Ideas",
  kind: "ground",
  groundType: "crosswind-quiz",
  summary: "Crab, wing-low, and when to say no to the landing.",
  estMinutes: 8,
  requires: "M4-L02",
  briefing: [
    "A crosswind tries to push you sideways. You can crab (point into wind) or lower the into-wind wing.",
    "This is a teaching game — not a real-world limit. If the drift is too much, go around.",
  ],
};

export const M4_L04: FlightLessonDef = {
  id: "M4-L04",
  moduleId: "M4",
  title: "Crosswind Landing",
  kind: "flight",
  mode: "circuit",
  summary: "You start drifted right in a 12 kt left crosswind — crab back to the strip and land.",
  estMinutes: 14,
  requires: "M4-L03",
  briefing: [
    "Wind is from 330 at 12 kt — a solid left crosswind on 06. You start already right of the centreline.",
    "If you hold 060 the wind will keep pushing you right. Point left into wind (about 045–055) until LAT comes back toward CL.",
    "LAT is left/right of the paint — not how far you still have to the numbers (that is TO 06).",
    "When LAT is near CL, keep a little left heading so you do not drift off again. Flare is hold-off (S), power low.",
    "Just before or as you touch: rudder to 060 (E if the nose is left) so the wheels roll down the strip. On the ground they follow the nose, not the crab.",
    "Pass: on the grey runway, below 400 fpm, and stay down for a couple of seconds — a bounce will not count yet.",
  ],
  initial: atRwy(-2400, 180, {
    altMslFt: 780,
    iasKts: 76,
    headingTrueDeg: 60,
    throttle: 0.36,
    stabilityAssist: 0.04,
    windFromDegTrue: 330,
    windSpeedKts: 12,
    windGustKts: 5,
  }),
  hardFailAltFt: 1200,
  params: {
    allowGround: true,
    circuitStart: "final",
    circuitEnd: "landing",
    patternAltMslFt: 1100,
    runwayHeadingDeg: 60,
    headingToleranceDeg: 28,
    maxTouchdownFpm: 400,
    settleSeconds: 4,
    iasMinKts: 58,
    iasMaxKts: 100,
  },
};

export const M4_PROF: FlightLessonDef = {
  id: "M4-PROF",
  moduleId: "M4",
  title: "Module 4 Proficiency",
  kind: "flight",
  mode: "circuit",
  summary: "Go around from a poor final, then fly a full left-hand circuit to a landing on the strip.",
  estMinutes: 18,
  requires: "M4-L04",
  briefing: [
    "Assist is off. Part 1: this final is no good — go around (power, climb, 4 s through 500 ft). Do not land it.",
    "Part 2: fly a left-hand circuit at 1100 ft (060 / 330 / 240 / 150 / 060) and land on the grey runway.",
    "LAT = left/right of the strip. TO 06 = along it. Stay on downwind until TO 06 is ~2 km, then a ~2 km final.",
    "LAT must come back to CL. Grass does not count. There is a little wind.",
    "After touchdown stay on the paint for a few seconds — a bounce or a roll-off will not count as done yet.",
  ],
  initial: atRwy(-800, 0, {
    altMslFt: 500,
    iasKts: 86,
    headingTrueDeg: 60,
    throttle: 0.2,
    stabilityAssist: 0,
    windFromDegTrue: 20,
    windSpeedKts: 6,
    windGustKts: 3,
  }),
  hardFailAltFt: 1600,
  params: {
    allowGround: true,
    circuitStart: "final",
    circuitEnd: "goaround-then-land",
    patternAltMslFt: 1100,
    captureAltMslFt: 550,
    runwayHeadingDeg: 60,
    headingToleranceDeg: 24,
    altToleranceFt: 130,
    maxTouchdownFpm: 380,
    settleSeconds: 4,
    iasMinKts: 62,
    iasMaxKts: 98,
  },
};

export const SB_CIRCUITS: FlightLessonDef = {
  id: "SB-ypjt-circuits",
  moduleId: "SB",
  title: "YPJT Circuits (Free Flight)",
  kind: "sandbox",
  mode: "free",
  summary: "Free practice from the runway at Jandakot. No pass/fail.",
  estMinutes: 0,
  requires: "M3-L01",
  requiresAny: ["M3-L01", "M3-PROF"],
  briefing: [
    "Sandbox on runway 06. Fly circuits at your own pace. Rings mark the teaching pattern and loop after short final.",
    "LAT is left/right of the strip; TO 06 is along it. Downwind ~1100 L, extend to ~2 km, then land on the grey paint.",
    "To land: idle or low power, line up 060, flare is hold-off (S), keep power low so it stays down.",
    "Pattern height 1100 ft. Left hand. Reset puts you back on the numbers.",
  ],
  initial: atRwy(-450, 0, {
    altMslFt: 99,
    iasKts: 0,
    headingTrueDeg: 60,
    throttle: 0,
    stabilityAssist: 0.08,
    onGround: true,
  }),
  hardFailAltFt: 5000,
  params: {
    allowGround: true,
    targetAltMslFt: 1100,
    altToleranceFt: 2000,
    bankToleranceDeg: 90,
    iasMinKts: 0,
    iasMaxKts: 200,
  },
};

export const SB_HOOPS_BRONZE: FlightLessonDef = {
  id: "SB-hoops-bronze",
  moduleId: "SB",
  title: "Hoop Course · Bronze",
  kind: "sandbox",
  mode: "course",
  summary: "A 2 km box of wide glowing rings north-east of the field. Fly through each one.",
  estMinutes: 10,
  requires: "M1-L04",
  requiresAny: ["M1-L04", "M1-PROF", "M1-L06"],
  briefing: [
    "This is a navigation game, not a scored circuit. Wide rings mark a left-hand box.",
    "Each ring sits after a corner on the new heading. The next glow is ahead-left — do not turn 90° the instant you go through.",
    "Keep a little of your current heading, then left. Legs are about 2 km.",
    "Pass: fly through at least 3 of the 4 rings. Missing one still advances you to the next.",
  ],
  initial: {
    ...flightInit({ altMslFt: 2500, iasKts: 95, throttle: 0.65, stabilityAssist: 0.1, headingTrueDeg: 0 }),
    xM: 3200,
    zM: 500,
  },
  hardFailAltFt: 1800,
  params: {
    courseId: "SB-hoops-bronze",
    allowGround: true,
    targetAltMslFt: 2500,
    patternAltMslFt: 2500,
    altToleranceFt: 400,
    iasMinKts: 70,
    iasMaxKts: 130,
  },
};

export const SB_HOOPS_SILVER: FlightLessonDef = {
  id: "SB-hoops-silver",
  moduleId: "SB",
  title: "Hoop Course · Silver",
  kind: "sandbox",
  mode: "course",
  summary: "Reversing turns — left and right 90s at 2500 ft in the practice area.",
  estMinutes: 12,
  requires: "M3-L02",
  requiresAny: ["M3-L02", "M3-PROF"],
  briefing: [
    "This is not the circuit. The modules are all left-hand — silver asks for left AND right 90° turns.",
    "Stay near 2500 ft and about 90 kt. After a left turn the next ring is ahead-left; after a right, ahead-right.",
    "Do not keep turning the same way. Two lefts, then two rights, then a left.",
    "The GPS inset (track-up, like a 172 moving map) shows the next two rings if you lose the glow.",
    "Pass: clean through at least 5 of the 6 rings. A miss still counts you onward.",
  ],
  initial: {
    ...flightInit({ altMslFt: 2500, iasKts: 95, throttle: 0.65, stabilityAssist: 0.08, headingTrueDeg: 0 }),
    xM: 3200,
    zM: 550,
  },
  hardFailAltFt: 1800,
  params: {
    courseId: "SB-hoops-silver",
    allowGround: true,
    targetAltMslFt: 2500,
    patternAltMslFt: 2500,
    altToleranceFt: 400,
    iasMinKts: 70,
    iasMaxKts: 125,
  },
};

export const SB_HOOPS_GOLD: FlightLessonDef = {
  id: "SB-hoops-gold",
  moduleId: "SB",
  title: "Hoop Course · Gold",
  kind: "sandbox",
  mode: "course",
  summary: "Tight rings, 400 ft of climb or descent on every leg, and a little wind.",
  estMinutes: 14,
  requires: "M3-L05",
  requiresAny: ["M3-L05", "M3-PROF", "M4-PROF"],
  briefing: [
    "Smaller rings than silver, and the height changes every leg: 2500 → 2900 → 2500 → 2100 → 2500 → 2900.",
    "Start the climb or descent as soon as you are through the previous ring. 400 ft on a ~1.5 km leg is about 500–700 fpm.",
    "There is an 8 kt breeze from 330. Hold heading with a little bank or crab — do not chase the next ring with a late hard turn.",
    "The GPS inset shows the next two rings. Next glow is ahead-left after each left 90°.",
    "Pass: clean through 5 of 6 rings. Reset puts you south of the first northbound ring.",
  ],
  initial: {
    ...flightInit({
      altMslFt: 2500,
      iasKts: 92,
      throttle: 0.68,
      stabilityAssist: 0.02,
      headingTrueDeg: 0,
      windFromDegTrue: 330,
      windSpeedKts: 8,
      windGustKts: 2,
    }),
    xM: 3150,
    zM: 620,
  },
  hardFailAltFt: 1600,
  params: {
    courseId: "SB-hoops-gold",
    allowGround: true,
    targetAltMslFt: 2500,
    patternAltMslFt: 2500,
    iasMinKts: 70,
    iasMaxKts: 125,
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
    "Sandbox — explore the practice area. A wide box of rings sits north-east of the field if you want a path to fly.",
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

function stageFrom(
  id: string,
  label: string,
  src: FlightLessonDef,
  opts?: {
    respawn?: boolean;
    briefing?: string[];
    courseId?: string;
    initial?: FlightLessonDef["initial"];
    params?: Partial<FlightLessonDef["params"]>;
  },
): LessonStage {
  return {
    id,
    label,
    mode: src.mode,
    briefing: opts?.briefing ?? src.briefing.slice(0, 2),
    initial: opts?.initial ?? src.initial,
    respawn: opts?.respawn,
    hardFailAltFt: src.hardFailAltFt,
    params: {
      ...src.params,
      ...opts?.params,
      courseId: opts?.courseId ?? src.params.courseId,
    },
  };
}

function compoundFlight(
  partial: Omit<FlightLessonDef, "kind" | "mode" | "initial" | "hardFailAltFt" | "params"> & {
    stages: [LessonStage, ...LessonStage[]];
  },
): FlightLessonDef {
  const first = partial.stages[0];
  return {
    kind: "flight",
    mode: first.mode,
    initial: first.initial ?? flightInit({ altMslFt: 2000, throttle: 0.65 }),
    hardFailAltFt: first.hardFailAltFt ?? 800,
    params: first.params,
    allowStageRetry: true,
    ...partial,
  };
}

const CROSSWIND_PREFLIGHT: QuizQuestion[] = [
  { q: "A wind from the left on final will try to push you…", options: ["Left of the runway", "Right of the runway", "Straight up"], answer: 1 },
  { q: "Crabbing means…", options: ["Pointing the nose into the wind", "Only using more throttle", "Raising both wings"], answer: 0 },
  { q: "If the approach is drifting badly and you cannot stay lined up, you should…", options: ["Force the landing anyway", "Go around", "Close your eyes"], answer: 1 },
];

/** Campaign M0 — one ground school + controls in motion. */
export const M0_A: GroundLessonDef = {
  id: "M0-A",
  moduleId: "M0",
  title: "Ground School",
  kind: "ground",
  groundType: "ground-school",
  summary: "Controls, axes, instruments, and a short checklist — the hangar brief before you fly.",
  estMinutes: 18,
  requires: null,
  briefing: [
    "Four short steps: find the controls, name the axes, read the six-pack, walk a do–verify checklist.",
    "This is a game for practice — not dual instruction and not a licence course.",
  ],
};

export const M0_B: FlightLessonDef = {
  ...M0_L03,
  id: "M0-B",
  title: "Controls in Motion",
  requires: "M0-A",
  requiresAny: undefined,
  summary: "Feel pitch, roll, and yaw from a stable demo flight — three axes in one hop.",
  allowStageRetry: true,
};

export const M1_A: FlightLessonDef = compoundFlight({
  id: "M1-A",
  moduleId: "M1",
  title: "Attitude and Power",
  summary: "Climb to 2000 ft and hold straight and level, then keep height while capturing ~90 kt with power.",
  estMinutes: 16,
  requires: "M0-B",
  briefing: [
    "Two points this round. First: climb to 2000 ft, wings level, heading 060, and hold it.",
    "Climb picture: near-full power, pitch 5–10°. Level picture: about 50% power, pitch and wings level.",
    "Then you will start a bit fast — keep 2000 ft and use throttle to settle near 90 kt.",
  ],
  stages: [
    stageFrom("sl", "Straight & level", M1_L01),
    stageFrom("pwr", "Power for airspeed", M1_L02, { respawn: true }),
  ],
});

export const M1_B: FlightLessonDef = compoundFlight({
  id: "M1-B",
  moduleId: "M1",
  title: "Climb and Descent",
  summary: "Climb to 3000 and level off, then descend back to 2000 without overspeeding.",
  estMinutes: 16,
  requires: "M1-A",
  briefing: [
    "Two points. Climb 2000 → 3000 and level off. Then descend 3000 → 2000 and level off.",
    "Climb: near-full power, pitch 5–10°. Level: about 50% power, pitch 0°.",
    "Descent: 20% or less (idle is fine), pitch about −4°. More power and speed runs away.",
  ],
  stages: [
    stageFrom("climb", "Climb", M1_L03),
    stageFrom("descent", "Descent", M1_L04),
  ],
});

export const M1_C: FlightLessonDef = compoundFlight({
  id: "M1-C",
  moduleId: "M1",
  title: "Turns",
  summary: "A medium 180° turn, then string climb / turn / descend together.",
  estMinutes: 18,
  requires: "M1-B",
  briefing: [
    "First: roll to about 30° bank, turn 180°. E yaws the yellow nose right; Q left. Bank curves the path.",
    "If the nose is not pointing where you are going, the slip ball walks out — Q if it is left, E if it is right.",
    "Same pictures: climb = near-full / 5–10°, level = ~50% / 0°, descent = 20% or less / −4°.",
    "Then a three-part box: climb and level, turn 90°, descend and level.",
  ],
  stages: [
    stageFrom("turn", "Medium turn", M1_L05),
    stageFrom("box", "Combined", M1_L06, { respawn: true }),
  ],
});

export const M1_CH: FlightLessonDef = {
  ...M1_PROF,
  id: "M1-CH",
  title: "Module 1 Challenge",
  summary: "Optional. Tight S&L, assist off, light gusts — not required to continue.",
  requires: "M1-C",
  requiresAny: undefined,
  challenge: true,
  allowStageRetry: true,
};

export const M2_A: FlightLessonDef = compoundFlight({
  id: "M2-A",
  moduleId: "M2",
  title: "Energy and Slow Flight",
  summary: "Pitch trades speed for height, then hold 58–70 kt without stalling.",
  estMinutes: 16,
  requires: "M1-C",
  requiresAny: ["M1-C", "M1-CH"],
  briefing: [
    "Leave the throttle alone first: pitch up to bleed speed, pitch down to get it back, recapture height.",
    "Then slow to 58–70 kt and hold 2400 ft. If the horn sounds, lower the nose first.",
  ],
  stages: [
    stageFrom("energy", "Energy trade", M2_L01),
    stageFrom("slow", "Slow flight", M2_L02, { respawn: true }),
  ],
});

export const M2_B: FlightLessonDef = compoundFlight({
  id: "M2-B",
  moduleId: "M2",
  title: "Stall",
  summary: "Recover on the first horn, then hold the warning briefly and recover with limited height loss.",
  estMinutes: 16,
  requires: "M2-A",
  briefing: [
    "First stall: recover on the first horn — nose down, then power.",
    "Second: hold the horn about 1.5 s, then a clean recovery. Climbing out too soon can stall you again.",
  ],
  stages: [
    stageFrom("first", "First indication", M2_L03),
    stageFrom("held", "Held recovery", M2_L04, { respawn: true }),
  ],
});

export const M2_CH: FlightLessonDef = {
  ...M2_PROF,
  id: "M2-CH",
  title: "Module 2 Challenge",
  summary: "Optional. No assist, light gusts, tighter height-loss limit.",
  requires: "M2-B",
  requiresAny: undefined,
  challenge: true,
  allowStageRetry: true,
};

export const M3_A: FlightLessonDef = compoundFlight({
  id: "M3-A",
  moduleId: "M3",
  title: "Into the Pattern",
  summary: "Take off on 06 and fly left-hand to downwind. Then the same again from the numbers, with a crosswind.",
  estMinutes: 16,
  requires: "M2-B",
  requiresAny: ["M2-B", "M2-CH"],
  briefing: [
    "Part 1 — calm. Full power. The nose wants to wander left on the roll — a little right rudder (E) holds 060.",
    "Rotate at ~55 kt, climb, then left onto crosswind and downwind at 1100 ft.",
    "Fly through the rings. The round pauses when you have a left downwind — you do not land yet.",
    "Part 2 starts back on the numbers with a left crosswind. Same path; point a little into wind so LAT stays honest.",
  ],
  stages: [
    stageFrom("to", "Calm takeoff to downwind", M3_L01, {
      courseId: "M3-A",
      briefing: [
        "Calm wind. Take off on 06, climb through the first rings, then left to downwind at 1100 ft.",
        "Do not land. The round will pause when the downwind rings are done.",
      ],
      params: { circuitEnd: "downwind" },
    }),
    stageFrom("xw", "Same again with a crosswind", M3_L01, {
      respawn: true,
      courseId: "M3-A",
      initial: {
        ...M3_L01.initial,
        windFromDegTrue: 330,
        windSpeedKts: 10,
        windGustKts: 3,
      },
      briefing: [
        "Back on the numbers. Wind is from 330 at 10 kt — a left crosswind on 06.",
        "Same path: take off, rings, left downwind at 1100. Crab a little left (about 050–055) so the wind does not shove you right of the strip.",
      ],
      params: { circuitEnd: "downwind" },
    }),
  ],
});

export const M3_B: FlightLessonDef = compoundFlight({
  id: "M3-B",
  moduleId: "M3",
  title: "Approach and Land",
  summary: "From downwind, fly base and a stable final, then flare and settle on the grey runway.",
  estMinutes: 16,
  requires: "M3-A",
  briefing: [
    "Start on downwind. Descend through the rings onto base and final — do not dive for a ring.",
    "On the landing: F twice for 20° flap. They add lift and drag — you can fly about 70 kt without a high nose, and the descent stays manageable.",
    "Then a short-final flare: hold-off with S, land on the paint, stay down a couple of seconds.",
  ],
  stages: [
    stageFrom("app", "Base & final", M3_L03, { courseId: "M3-L03" }),
    stageFrom("land", "Landing", M3_L04, {
      respawn: true,
      courseId: "M3-L04",
      params: { flapsTeach: true, flapsMin: 2 / 3 },
    }),
  ],
});

export const M3_C: FlightLessonDef = {
  ...M3_L05,
  id: "M3-C",
  title: "Full Circuit",
  requires: "M3-B",
  requiresAny: undefined,
  summary: "One complete left-hand circuit: takeoff, downwind at 1100, final, land.",
  allowStageRetry: true,
  briefing: [
    ...M3_L05.briefing,
    "On final: F twice (20° flap). A clean landing with flaps up will not count from here on.",
  ],
  params: { ...M3_L05.params, flapsMin: 2 / 3 },
};

export const M3_CH: FlightLessonDef = {
  ...M3_PROF,
  id: "M3-CH",
  title: "Module 3 Challenge",
  summary: "Optional. Assist off, tighter landing. Not required to continue.",
  requires: "M3-C",
  requiresAny: undefined,
  challenge: true,
  allowStageRetry: true,
  params: { ...M3_PROF.params, flapsMin: 2 / 3 },
};

export const M4_A: FlightLessonDef = compoundFlight({
  id: "M4-A",
  moduleId: "M4",
  title: "Refuse or Settle",
  summary: "Go around from a bad final, then settle a short-final landing without bouncing back up.",
  estMinutes: 14,
  requires: "M3-C",
  requiresAny: ["M3-C", "M3-CH", "M3-B"],
  briefing: [
    "First: this final is no good. Full power, climb away. Do not land it.",
    "Then a very short final: F twice for 20° flap, idle, flare, stay down. A bounce is recoverable if you hold the flare or go around.",
  ],
  stages: [
    stageFrom("ga", "Go-around", M4_L01, { courseId: "M4-L01" }),
    stageFrom("settle", "Settle the landing", M4_L02, {
      respawn: true,
      courseId: "M4-L02",
      params: { flapsMin: 2 / 3 },
    }),
  ],
});

export const M4_B: FlightLessonDef = {
  ...M4_L04,
  id: "M4-B",
  title: "Crosswind",
  requires: "M4-A",
  requiresAny: undefined,
  summary: "Three quick ideas, then crab back to the strip in a 12 kt left crosswind and land.",
  allowStageRetry: true,
  briefing: [
    "A short quiz first — crab, drift, and when to go around.",
    ...M4_L04.briefing,
    "F twice on final (20° flap) before you land.",
  ],
  params: { ...M4_L04.params, flapsMin: 2 / 3 },
  preflightQuiz: {
    title: "Crosswind ideas",
    passFraction: 0.66,
    questions: CROSSWIND_PREFLIGHT,
  },
};

export const M4_CH: FlightLessonDef = {
  ...M4_PROF,
  id: "M4-CH",
  title: "Module 4 Challenge",
  summary: "Optional. Go around, then a full circuit to land. Assist off.",
  requires: "M4-B",
  requiresAny: undefined,
  challenge: true,
  allowStageRetry: true,
  params: { ...M4_PROF.params, flapsMin: 2 / 3 },
};

export const SB_PRACTICE_V2: FlightLessonDef = {
  ...SB_PRACTICE,
  requires: "M1-B",
  requiresAny: ["M1-B", "M1-C", "M1-CH"],
};

export const SB_CIRCUITS_V2: FlightLessonDef = {
  ...SB_CIRCUITS,
  requires: "M3-A",
  requiresAny: ["M3-A", "M3-C", "M3-CH"],
};

export const SB_HOOPS_BRONZE_V2: FlightLessonDef = {
  ...SB_HOOPS_BRONZE,
  requires: "M1-B",
  requiresAny: ["M1-B", "M1-C", "M1-CH"],
};

export const SB_HOOPS_SILVER_V2: FlightLessonDef = {
  ...SB_HOOPS_SILVER,
  requires: "M3-A",
  requiresAny: ["M3-A", "M3-C", "M3-CH"],
};

export const SB_HOOPS_GOLD_V2: FlightLessonDef = {
  ...SB_HOOPS_GOLD,
  requires: "M3-C",
  requiresAny: ["M3-C", "M3-CH", "M4-CH"],
};

export const ALL_LESSONS: AnyLessonDef[] = [
  M0_A,
  M0_B,
  M1_A,
  M1_B,
  M1_C,
  M1_CH,
  M2_A,
  M2_B,
  M2_CH,
  M3_A,
  M3_B,
  M3_C,
  M3_CH,
  M4_A,
  M4_B,
  M4_CH,
  SB_PRACTICE_V2,
  SB_CIRCUITS_V2,
  SB_HOOPS_BRONZE_V2,
  SB_HOOPS_SILVER_V2,
  SB_HOOPS_GOLD_V2,
];

export const MODULES: { id: string; title: string; description: string; lessonIds: string[] }[] = [
  {
    id: "M0",
    title: "Module 0 · Ground school",
    description: "Hangar brief, then feel the three axes in the air.",
    lessonIds: ["M0-A", "M0-B"],
  },
  {
    id: "M1",
    title: "Module 1 · Basic maneuvers",
    description: "Attitude, power, climb/descent, and turns — two or three points per round.",
    lessonIds: ["M1-A", "M1-B", "M1-C", "M1-CH"],
  },
  {
    id: "M2",
    title: "Module 2 · Energy and stalls",
    description: "Pitch trades speed for height. Then slow flight and stall recovery.",
    lessonIds: ["M2-A", "M2-B", "M2-CH"],
  },
  {
    id: "M3",
    title: "Module 3 · Circuit",
    description: "Takeoff into the Jandakot 06 pattern, then land, then one full circuit.",
    lessonIds: ["M3-A", "M3-B", "M3-C", "M3-CH"],
  },
  {
    id: "M4",
    title: "Module 4 · Go-around and crosswind",
    description: "Refuse a bad landing, settle a bounce, then land with a crosswind.",
    lessonIds: ["M4-A", "M4-B", "M4-CH"],
  },
  {
    id: "SB",
    title: "Sandbox",
    description: "Free flight, circuits, and hoop courses that get tighter as your flying improves.",
    lessonIds: [
      "SB-practice-area",
      "SB-ypjt-circuits",
      "SB-hoops-bronze",
      "SB-hoops-silver",
      "SB-hoops-gold",
    ],
  },
];

/** Old catalog ids → new campaign rounds (bookmarks + progress migration). */
export const LEGACY_LESSON_IDS: Record<string, string> = {
  "M0-L01": "M0-A",
  "M0-L02": "M0-A",
  "M0-L04": "M0-A",
  "M0-L05": "M0-A",
  "M0-PROF": "M0-A",
  "M0-L03": "M0-B",
  "M1-L01": "M1-A",
  "M1-L02": "M1-A",
  "M1-L03": "M1-B",
  "M1-L04": "M1-B",
  "M1-L05": "M1-C",
  "M1-L06": "M1-C",
  "M1-PROF": "M1-CH",
  "M2-L01": "M2-A",
  "M2-L02": "M2-A",
  "M2-L03": "M2-B",
  "M2-L04": "M2-B",
  "M2-PROF": "M2-CH",
  "M3-L01": "M3-A",
  "M3-L02": "M3-A",
  "M3-L03": "M3-B",
  "M3-L04": "M3-B",
  "M3-L05": "M3-C",
  "M3-PROF": "M3-CH",
  "M4-L01": "M4-A",
  "M4-L02": "M4-A",
  "M4-L03": "M4-B",
  "M4-L04": "M4-B",
  "M4-PROF": "M4-CH",
};

export function resolveLessonId(id: string): string {
  return LEGACY_LESSON_IDS[id] ?? id;
}

/** Passed-old-path rules used to mark a new round complete on load. */
export const CAMPAIGN_MIGRATION: Record<string, { allOf?: string[]; anyOf?: string[] }> = {
  "M0-A": { anyOf: ["M0-PROF", "M0-L05"], allOf: ["M0-L01", "M0-L02", "M0-L04", "M0-L05"] },
  "M0-B": { anyOf: ["M0-L03", "M0-PROF"] },
  "M1-A": { anyOf: ["M1-PROF"], allOf: ["M1-L01", "M1-L02"] },
  "M1-B": { anyOf: ["M1-PROF"], allOf: ["M1-L03", "M1-L04"] },
  "M1-C": { anyOf: ["M1-PROF"], allOf: ["M1-L05", "M1-L06"] },
  "M1-CH": { anyOf: ["M1-PROF"] },
  "M2-A": { anyOf: ["M2-PROF"], allOf: ["M2-L01", "M2-L02"] },
  "M2-B": { anyOf: ["M2-PROF"], allOf: ["M2-L03", "M2-L04"] },
  "M2-CH": { anyOf: ["M2-PROF"] },
  "M3-A": { anyOf: ["M3-PROF"], allOf: ["M3-L01", "M3-L02"] },
  "M3-B": { anyOf: ["M3-PROF"], allOf: ["M3-L03", "M3-L04"] },
  "M3-C": { anyOf: ["M3-PROF", "M3-L05"] },
  "M3-CH": { anyOf: ["M3-PROF"] },
  "M4-A": { anyOf: ["M4-PROF"], allOf: ["M4-L01", "M4-L02"] },
  "M4-B": { anyOf: ["M4-PROF", "M4-L04"] },
  "M4-CH": { anyOf: ["M4-PROF"] },
};

export function getLesson(id: string): AnyLessonDef | undefined {
  const resolved = resolveLessonId(id);
  return ALL_LESSONS.find((l) => l.id === resolved);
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
