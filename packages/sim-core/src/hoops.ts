/**
 * Giant fly-through rings used as visual navigation and scored courses.
 *
 * A hoop is a vertical disk. Consecutive rings after a heading change sit
 * *ahead-left* of the previous heading (not 90° abeam). That leaves room for
 * the ~400–600 m a 90 kt / 30° turn still travels forward.
 */
import { CIRCUIT, positionOnCircuit } from "./circuit.js";
import { DEG2RAD, FT_TO_M, M_TO_FT, vec3, vec3Dot, vec3Sub, wrapDeg360, type Vec3 } from "./math.js";

export type HoopDifficulty = "bronze" | "silver" | "gold";

export interface Hoop {
  id: string;
  name: string;
  /** ENU metres (y = MSL). */
  position: Vec3;
  /** True heading the ring faces — fly this way through it. */
  headingTrueDeg: number;
  /** Pass radius (m) around the centre. */
  radiusM: number;
}

export interface Course {
  id: string;
  title: string;
  summary: string;
  hoops: Hoop[];
  /** After the last ring, start again (sandbox practice). */
  loop: boolean;
  /** Fraction of rings that must be clean passes for a scored course. */
  passFraction: number;
}

export type HoopCrossing = "none" | "pass" | "miss";

export interface CourseTracker {
  course: Course;
  nextIndex: number;
  passedIds: string[];
  missedIds: string[];
  lastPos: Vec3 | null;
  status: "running" | "complete";
}

export interface CourseEvent {
  type: "pass" | "miss";
  hoop: Hoop;
  index: number;
}

export const HOOP_RADIUS_M: Record<HoopDifficulty, number> = {
  bronze: 70,
  silver: 44,
  gold: 22,
};

/** Same-heading checkpoint rings (climb then upwind) may be this close. */
export const MIN_HOOP_SPACING_M = 330;
/** Rings that need a 90° turn stay farther — ~90 kt / 30° bank needs ~380 m radius. */
export const MIN_TURN_SPACING_M = 650;

export function hoopNormal(hoop: Hoop): Vec3 {
  const th = hoop.headingTrueDeg * DEG2RAD;
  return { x: Math.sin(th), y: 0, z: Math.cos(th) };
}

export function hoopFromAlongRight(
  id: string,
  name: string,
  alongM: number,
  rightM: number,
  altMslFt: number,
  headingTrueDeg: number,
  radiusM: number,
): Hoop {
  const { x, z } = positionOnCircuit(alongM, rightM, CIRCUIT.runwayHeadingDeg);
  return {
    id,
    name,
    position: vec3(x, altMslFt * FT_TO_M, z),
    headingTrueDeg,
    radiusM,
  };
}

/**
 * Classify a segment vs a hoop. Only a *forward* plane crossing counts
 * (behind the disk → in front) so flying back through does not re-trigger.
 */
export function classifyHoopCrossing(prev: Vec3, curr: Vec3, hoop: Hoop, marginM = 10): HoopCrossing {
  const n = hoopNormal(hoop);
  const c = hoop.position;
  const d0 = vec3Dot(vec3Sub(prev, c), n);
  const d1 = vec3Dot(vec3Sub(curr, c), n);
  if (d0 >= 0 || d1 < 0) return "none";
  const denom = d0 - d1;
  if (Math.abs(denom) < 1e-8) return "none";
  const t = d0 / denom;
  if (t < 0 || t > 1) return "none";
  const qx = prev.x + (curr.x - prev.x) * t;
  const qy = prev.y + (curr.y - prev.y) * t;
  const qz = prev.z + (curr.z - prev.z) * t;
  const radial = Math.hypot(qx - c.x, qy - c.y, qz - c.z);
  return radial <= hoop.radiusM + marginM ? "pass" : "miss";
}

/** True when the aircraft has gone well past the disk without a crossing this tick. */
/** True when the aircraft is well past the disk (on-axis or not). */
export function hoopBypassed(curr: Vec3, hoop: Hoop): boolean {
  const n = hoopNormal(hoop);
  const along = vec3Dot(vec3Sub(curr, hoop.position), n);
  return along > Math.max(140, hoop.radiusM * 2.2);
}

export function distanceToHoop(pos: Vec3, hoop: Hoop): number {
  return Math.hypot(pos.x - hoop.position.x, pos.y - hoop.position.y, pos.z - hoop.position.z);
}

export function bearingToHoopDeg(pos: Vec3, hoop: Hoop): number {
  const dx = hoop.position.x - pos.x;
  const dz = hoop.position.z - pos.z;
  return wrapDeg360(Math.atan2(dx, dz) / DEG2RAD);
}

export function hoopNavHint(
  hoop: Hoop,
  pos: Vec3,
  headingTrueDeg: number,
): { distM: number; altDeltaFt: number; bearingDeg: number; relativeDeg: number } {
  const distM = distanceToHoop(pos, hoop);
  const altDeltaFt = hoop.position.y * M_TO_FT - pos.y * M_TO_FT;
  const bearingDeg = bearingToHoopDeg(pos, hoop);
  let relativeDeg = bearingDeg - wrapDeg360(headingTrueDeg);
  if (relativeDeg > 180) relativeDeg -= 360;
  if (relativeDeg < -180) relativeDeg += 360;
  return { distM, altDeltaFt, bearingDeg, relativeDeg };
}

export function createCourseTracker(course: Course): CourseTracker {
  return {
    course,
    nextIndex: 0,
    passedIds: [],
    missedIds: [],
    lastPos: null,
    status: course.hoops.length === 0 ? "complete" : "running",
  };
}

function copyPos(pos: Vec3): Vec3 {
  return { x: pos.x, y: pos.y, z: pos.z };
}

export function stepCourseTracker(tracker: CourseTracker, pos: Vec3): CourseEvent | null {
  if (tracker.status !== "running") {
    tracker.lastPos = copyPos(pos);
    return null;
  }
  const hoop = tracker.course.hoops[tracker.nextIndex];
  if (!hoop) {
    tracker.status = "complete";
    tracker.lastPos = copyPos(pos);
    return null;
  }
  if (!tracker.lastPos) {
    tracker.lastPos = copyPos(pos);
    return null;
  }

  let kind = classifyHoopCrossing(tracker.lastPos, pos, hoop);
  if (kind === "none" && hoopBypassed(pos, hoop)) kind = "miss";
  tracker.lastPos = copyPos(pos);
  if (kind === "none") return null;

  if (kind === "pass") tracker.passedIds.push(hoop.id);
  else tracker.missedIds.push(hoop.id);

  const event: CourseEvent = { type: kind, hoop, index: tracker.nextIndex };
  const last = tracker.course.hoops.length - 1;
  if (tracker.nextIndex >= last) {
    if (tracker.course.loop) {
      tracker.nextIndex = 0;
    } else {
      tracker.nextIndex = tracker.course.hoops.length;
      tracker.status = "complete";
    }
  } else {
    tracker.nextIndex += 1;
  }
  return event;
}

export function courseScore(tracker: CourseTracker): number {
  const n = tracker.course.hoops.length;
  if (n === 0) return 100;
  const passed = tracker.passedIds.length;
  const missed = tracker.missedIds.length;
  return Math.max(0, Math.round((100 * passed) / n - 8 * missed));
}

export function coursePassed(tracker: CourseTracker): boolean {
  if (tracker.status !== "complete" || tracker.course.loop) return false;
  const n = tracker.course.hoops.length;
  if (n === 0) return true;
  return tracker.passedIds.length / n >= tracker.course.passFraction;
}

/** Lower each ring along a constant slope from a start point (horizontal path). */
export function withPathDescent(
  course: Course,
  start: Vec3,
  startAltFt: number,
  slopeDeg: number,
): Course {
  const slope = Math.tan(slopeDeg * DEG2RAD);
  let dist = 0;
  let prev = start;
  return {
    ...course,
    hoops: course.hoops.map((h) => {
      dist += Math.hypot(h.position.x - prev.x, h.position.z - prev.z);
      prev = h.position;
      const altFt = startAltFt - dist * slope * M_TO_FT;
      return { ...h, position: { x: h.position.x, y: altFt * FT_TO_M, z: h.position.z } };
    }),
  };
}

export function sliceCourse(course: Course, ids: string[]): Course {
  const want = new Set(ids);
  return {
    ...course,
    id: `${course.id}:${ids.join("+")}`,
    hoops: course.hoops.filter((h) => want.has(h.id)),
    loop: false,
  };
}

function headingDeltaDeg(a: number, b: number): number {
  let d = wrapDeg360(b) - wrapDeg360(a);
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return Math.abs(d);
}

/** Move along/right by forward/left in the aircraft's true heading. */
export function shiftAlongRight(
  alongM: number,
  rightM: number,
  headingTrueDeg: number,
  forwardM: number,
  leftM: number,
): { alongM: number; rightM: number } {
  const rel = ((headingTrueDeg - CIRCUIT.runwayHeadingDeg) * Math.PI) / 180;
  return {
    alongM: alongM + forwardM * Math.cos(rel) + leftM * Math.sin(rel),
    rightM: rightM + forwardM * Math.sin(rel) - leftM * Math.cos(rel),
  };
}

/** How the next ring sits relative to the previous ring's face. */
export function hoopPairLead(from: Hoop, to: Hoop): { aheadM: number; leftM: number; bearingAbsDeg: number } {
  const n = hoopNormal(from);
  const rel = vec3Sub(to.position, from.position);
  const aheadM = vec3Dot(rel, n);
  const leftM = n.z * rel.x - n.x * rel.z;
  const bearingAbsDeg = (Math.abs(Math.atan2(leftM, Math.max(aheadM, 1))) * 180) / Math.PI;
  return { aheadM, leftM, bearingAbsDeg };
}

function circuitTemplate(radiusM: number, extra: boolean): Hoop[] {
  const rwy = CIRCUIT.runwayHeadingDeg;
  const xw = wrapDeg360(rwy + 270);
  const dw = wrapDeg360(rwy + 180);
  const ba = wrapDeg360(rwy + 90);
  const pat = CIRCUIT.patternAltMslFt;
  const left = CIRCUIT.downwindIdealRightM;
  // ~31° ahead-left (900 m on heading, 550 m left). A 45°/550 m gate
  // forces ~50° bank if the turn starts a few seconds late.
  const turnFwd = 900;
  const turnLeft = 550;

  const up = { alongM: 3400, rightM: 0 };
  const xAim = shiftAlongRight(up.alongM, up.rightM, rwy, turnFwd, turnLeft);
  const xEnd = shiftAlongRight(xAim.alongM, xAim.rightM, xw, 550, 0);
  const dAim = shiftAlongRight(xEnd.alongM, xEnd.rightM, xw, turnFwd, turnLeft);
  const dEst = shiftAlongRight(dAim.alongM, dAim.rightM, dw, 900, 350);
  const dEnd = { alongM: -1600, rightM: left };
  const bAim = shiftAlongRight(dEnd.alongM, dEnd.rightM, dw, turnFwd, turnLeft);
  const fJoin = shiftAlongRight(bAim.alongM, bAim.rightM, ba, 650, 400);

  const hoops: Hoop[] = [
    hoopFromAlongRight("climbout", "Climb-out 550", 1500, 0, 550, rwy, radiusM),
    hoopFromAlongRight("upwind", "Upwind 1100", up.alongM, up.rightM, pat, rwy, radiusM),
    hoopFromAlongRight("xwind-aim", "Start crosswind", xAim.alongM, xAim.rightM, pat, xw, radiusM),
    hoopFromAlongRight("xwind-end", "Crosswind 1100", xEnd.alongM, xEnd.rightM, pat, xw, radiusM),
    hoopFromAlongRight("dw-aim", "Start downwind", dAim.alongM, dAim.rightM, pat, dw, radiusM),
    hoopFromAlongRight("dw-establish", "Downwind 1100", dEst.alongM, dEst.rightM, pat, dw, radiusM),
    hoopFromAlongRight("dw-abeam", "Downwind abeam", 0, left, pat, dw, radiusM),
    hoopFromAlongRight("dw-extend", "Downwind extend", -700, left, 980, dw, radiusM),
  ];
  if (extra) {
    hoops.push(hoopFromAlongRight("dw-late", "Downwind late", -1150, left, 900, dw, radiusM));
  }
  hoops.push(
    hoopFromAlongRight("dw-end", "Downwind end", dEnd.alongM, dEnd.rightM, 820, dw, radiusM),
    hoopFromAlongRight("base", "Base", bAim.alongM, bAim.rightM, 640, ba, radiusM),
    hoopFromAlongRight("final-join", "Final join", fJoin.alongM, fJoin.rightM, 500, rwy, radiusM),
    hoopFromAlongRight("mid-final", "Mid final", -1100, 0, 340, rwy, radiusM),
    hoopFromAlongRight("short-final", "Short final", -400, 0, 160, rwy, extra ? radiusM * 0.92 : radiusM),
  );
  return hoops;
}

/** Circuit lesson phase completed by flying through this ring. */
export function circuitHoopPhase(hoopId: string): number | null {
  const id = hoopId.includes(":") ? hoopId.slice(hoopId.lastIndexOf(":") + 1) : hoopId;
  switch (id) {
    case "climbout":
    case "upwind":
      return 2;
    case "xwind":
    case "xwind-aim":
    case "xwind-end":
      return 3;
    case "dw-aim":
    case "dw-establish":
    case "dw-abeam":
    case "dw-extend":
    case "dw-end":
    case "dw-late":
      return 4;
    case "base":
      return 5;
    case "final-join":
    case "mid-final":
    case "short-final":
      return 6;
    case "ga-1":
    case "ga-2":
      return 8;
    default:
      return null;
  }
}

/** Smallest 3D gap between consecutive rings whose headings differ by ≥ 40°. */
export function minTurnSpacing(course: Course): number {
  let min = Infinity;
  for (let i = 1; i < course.hoops.length; i++) {
    const a = course.hoops[i - 1]!;
    const b = course.hoops[i]!;
    if (headingDeltaDeg(a.headingTrueDeg, b.headingTrueDeg) < 40) continue;
    min = Math.min(min, Math.hypot(
      a.position.x - b.position.x,
      a.position.y - b.position.y,
      a.position.z - b.position.z,
    ));
  }
  return min;
}

export function buildCircuitCourse(difficulty: HoopDifficulty, loop = false): Course {
  const radius = HOOP_RADIUS_M[difficulty];
  const extra = difficulty !== "bronze";
  const titles = {
    bronze: "YPJT circuit rings (wide)",
    silver: "YPJT circuit rings",
    gold: "YPJT circuit rings (tight)",
  };
  return {
    id: `circuit-${difficulty}`,
    title: titles[difficulty],
    summary: "Left-hand 06 pattern marked by glowing rings.",
    hoops: circuitTemplate(radius, extra),
    loop,
    passFraction: difficulty === "gold" ? 0.85 : difficulty === "silver" ? 0.75 : 0.65,
  };
}

/**
 * Straight-in 06 final for the landing lesson. No corners — wings stay
 * near level. Heights step down from a ~2 km start toward a flare gate.
 */
export function buildLandingFinalCourse(radiusM = HOOP_RADIUS_M.bronze): Course {
  const rwy = CIRCUIT.runwayHeadingDeg;
  return {
    id: "landing-final",
    title: "Final approach rings",
    summary: "Wings-level descent on the 06 centreline, then flare.",
    hoops: [
      hoopFromAlongRight("final-join", "Long final", -1550, 0, 520, rwy, radiusM),
      hoopFromAlongRight("mid-final", "Mid final", -950, 0, 310, rwy, radiusM),
      hoopFromAlongRight("short-final", "Short final", -380, 0, 150, rwy, radiusM),
    ],
    loop: false,
    passFraction: 1,
  };
}

export function buildGoAroundCourse(radiusM = HOOP_RADIUS_M.bronze): Course {
  const rwy = CIRCUIT.runwayHeadingDeg;
  return {
    id: "goaround",
    title: "Go-around rings",
    summary: "Climb away through the rings — do not land.",
    hoops: [
      hoopFromAlongRight("ga-1", "Go-around", 180, 0, 520, rwy, radiusM),
      hoopFromAlongRight("ga-2", "Climb away", 700, 0, 920, rwy, radiusM),
    ],
    loop: false,
    passFraction: 0.5,
  };
}

/**
 * Left-hand box. Each ring sits *after* a corner on the new heading so a
 * 90° turn still has the next gate ahead-left, not behind the wing.
 */
export function leftHandBoxHoops(
  cx: number,
  cz: number,
  half: number,
  lead: number,
  altsFt: number[],
  radiusM: number,
  idPrefix: string,
): Hoop[] {
  const ne = { x: cx + half, z: cz + half };
  const nw = { x: cx - half, z: cz + half };
  const sw = { x: cx - half, z: cz - half };
  const se = { x: cx + half, z: cz - half };
  const specs: { id: string; name: string; x: number; z: number; hdg: number }[] = [
    { id: `${idPrefix}n`, name: "Northbound", x: se.x, z: se.z + lead, hdg: 0 },
    { id: `${idPrefix}w`, name: "Westbound", x: ne.x - lead, z: ne.z, hdg: 270 },
    { id: `${idPrefix}s`, name: "Southbound", x: nw.x, z: nw.z - lead, hdg: 180 },
    { id: `${idPrefix}e`, name: "Eastbound", x: sw.x + lead, z: sw.z, hdg: 90 },
    { id: `${idPrefix}n2`, name: "Northbound", x: se.x, z: se.z + lead + 240, hdg: 0 },
    { id: `${idPrefix}w2`, name: "Westbound", x: ne.x - lead - 240, z: ne.z, hdg: 270 },
  ];
  return altsFt.map((alt, i) => {
    const s = specs[i] ?? specs[i % 4]!;
    return {
      id: s.id,
      name: `${s.name} ${alt}`,
      position: vec3(s.x, alt * FT_TO_M, s.z),
      headingTrueDeg: s.hdg,
      radiusM,
    };
  });
}

/** Practice-area box NE of YPJT. */
export function buildPracticeBoxCourse(difficulty: HoopDifficulty, loop = false): Course {
  const radius = HOOP_RADIUS_M[difficulty];
  return {
    id: `practice-box-${difficulty}`,
    title: difficulty === "bronze" ? "Practice-area rings" : "Practice-area rings (tight)",
    summary: "A 2 km left-hand box north-east of the field. Next ring is always ahead-left.",
    hoops: leftHandBoxHoops(2200, 1800, 1000, 700, [2500, 2500, 2500, 2500], radius, "box-"),
    loop,
    passFraction: 0.75,
  };
}

function offsetEnu(
  x: number,
  z: number,
  headingTrueDeg: number,
  forwardM: number,
  leftM: number,
): { x: number; z: number } {
  const r = headingTrueDeg * DEG2RAD;
  const fx = Math.sin(r);
  const fz = Math.cos(r);
  return {
    x: x + fx * forwardM + -fz * leftM,
    z: z + fz * forwardM + fx * leftM,
  };
}

/**
 * Silver sandbox: left AND right 90° turns at 2500 ft.
 * Modules and the bronze box are all left-hand — this is the missing skill.
 */
export function buildReversingCourse(difficulty: HoopDifficulty = "silver", loop = false): Course {
  const radius = HOOP_RADIUS_M[difficulty];
  const fwd = 920;
  const side = 560;
  let hdg = 0;
  let p = { x: 3200, z: 1500 };
  const steps: { id: string; name: string; turn: "left" | "right" | "start" }[] = [
    { id: "rev-n1", name: "North", turn: "start" },
    { id: "rev-w1", name: "Left to west", turn: "left" },
    { id: "rev-s1", name: "Left to south", turn: "left" },
    { id: "rev-w2", name: "Right to west", turn: "right" },
    { id: "rev-n2", name: "Right to north", turn: "right" },
    { id: "rev-w3", name: "Left to west", turn: "left" },
  ];
  const hoops: Hoop[] = [];
  for (const s of steps) {
    if (s.turn !== "start") {
      p = offsetEnu(p.x, p.z, hdg, fwd, s.turn === "left" ? side : -side);
      hdg = wrapDeg360(hdg + (s.turn === "left" ? 270 : 90));
    }
    hoops.push({
      id: s.id,
      name: s.name,
      position: vec3(p.x, 2500 * FT_TO_M, p.z),
      headingTrueDeg: hdg,
      radiusM: radius,
    });
  }
  return {
    id: `reversing-${difficulty}`,
    title: "Reversing turns",
    summary: "Left and right 90° turns. Next ring is ahead-left after a left, ahead-right after a right.",
    hoops,
    loop,
    passFraction: 0.75,
  };
}

/** Gold: tighter box, 400 ft energy change on every leg. */
export function buildEnergyBoxCourse(loop = false): Course {
  const r = HOOP_RADIUS_M.gold;
  const hoops = leftHandBoxHoops(2200, 1800, 950, 680, [2500, 2900, 2500, 2100, 2500, 2900], r, "en-");
  hoops[0]!.name = "North 2500";
  hoops[1]!.name = "West 2900";
  hoops[2]!.name = "South 2500";
  hoops[3]!.name = "East 2100";
  hoops[4]!.name = "North 2500";
  hoops[5]!.name = "West 2900";
  return {
    id: "energy-box-gold",
    title: "Energy box (tight)",
    summary: "Tighter rings. Climb or descend about 400 ft on every leg.",
    hoops,
    loop,
    passFraction: 0.83,
  };
}

export function concatCourses(id: string, title: string, parts: Course[]): Course {
  return {
    id,
    title,
    summary: parts.map((p) => p.summary).join(" "),
    hoops: parts.flatMap((p, i) =>
      p.hoops.map((h) => (i === 0 ? h : { ...h, id: `${p.id}:${h.id}` })),
    ),
    loop: false,
    passFraction: Math.max(...parts.map((p) => p.passFraction)),
  };
}

/**
 * Visual (and scored) course for a catalog lesson id.
 * Teaching lessons get generous bronze rings; PROF uses silver.
 */
export function courseForLesson(lessonId: string): Course | null {
  switch (lessonId) {
    case "M3-A":
    case "M3-L01":
    case "M3-L02": {
      if (lessonId === "M3-L01") return sliceCourse(buildCircuitCourse("bronze"), ["climbout", "upwind"]);
      if (lessonId === "M3-L02") {
        return sliceCourse(buildCircuitCourse("bronze"), [
          "upwind",
          "xwind-aim",
          "xwind-end",
          "dw-aim",
          "dw-establish",
        ]);
      }
      return sliceCourse(buildCircuitCourse("bronze"), [
        "climbout",
        "upwind",
        "xwind-aim",
        "xwind-end",
        "dw-aim",
        "dw-establish",
      ]);
    }
    case "M3-B":
    case "M3-L03": {
      const raw = sliceCourse(buildCircuitCourse("bronze"), [
        "dw-extend",
        "dw-end",
        "base",
        "final-join",
        "mid-final",
      ]);
      const start = hoopFromAlongRight(
        "l03-spawn",
        "spawn",
        0,
        CIRCUIT.downwindIdealRightM,
        1100,
        240,
        1,
      ).position;
      return withPathDescent(raw, start, 1100, 3);
    }
    case "M3-L04":
      return buildLandingFinalCourse();
    case "M3-C":
    case "M3-L05":
      return { ...buildCircuitCourse("bronze"), loop: false };
    case "M3-CH":
    case "M3-PROF":
      return { ...buildCircuitCourse("silver"), loop: false };
    case "M4-A":
    case "M4-L01":
      return buildGoAroundCourse();
    case "M4-L02":
      return sliceCourse(buildCircuitCourse("bronze"), ["short-final"]);
    case "M4-B":
    case "M4-L04":
      return sliceCourse(buildCircuitCourse("bronze"), ["mid-final", "short-final"]);
    case "M4-CH":
    case "M4-PROF": {
      const circuit = buildCircuitCourse("silver");
      // After a go-around you are already climbing — do not send them through
      // the takeoff "Climb-out 550" ring (a dip between 780 and 1100).
      return concatCourses("m4-prof", "Go-around then circuit", [
        buildGoAroundCourse(HOOP_RADIUS_M.silver),
        { ...circuit, hoops: circuit.hoops.filter((h) => h.id !== "climbout") },
      ]);
    }
    case "SB-ypjt-circuits":
      return { ...buildCircuitCourse("bronze"), loop: true };
    case "SB-practice-area":
      return { ...buildPracticeBoxCourse("bronze"), loop: true };
    case "SB-hoops-bronze":
      return { ...buildPracticeBoxCourse("bronze"), loop: false };
    case "SB-hoops-silver":
      return { ...buildReversingCourse("silver"), loop: false };
    case "SB-hoops-gold":
      return { ...buildEnergyBoxCourse(), loop: false };
    default:
      return null;
  }
}

/** Minimum 3D spacing between consecutive rings (for tests / authoring). */
export function minConsecutiveSpacing(course: Course): number {
  let min = Infinity;
  for (let i = 1; i < course.hoops.length; i++) {
    const a = course.hoops[i - 1]!;
    const b = course.hoops[i]!;
    min = Math.min(min, distanceToHoop(a.position, b));
  }
  return min;
}

export interface HoopMapFix {
  x: number;
  z: number;
  name: string;
  kind: "next" | "after";
}

export interface HoopMapModel {
  headingTrueDeg: number;
  ownX: number;
  ownZ: number;
  /** Metres from ownship to the map edge. */
  rangeM: number;
  fixes: HoopMapFix[];
}

/** Track-up GPS picture: ownship plus the next one or two rings. */
export function hoopMapModel(
  own: { x: number; z: number },
  headingTrueDeg: number,
  next?: { x: number; z: number; name: string } | null,
  after?: { x: number; z: number; name: string } | null,
): HoopMapModel {
  const fixes: HoopMapFix[] = [];
  if (next) fixes.push({ x: next.x, z: next.z, name: next.name, kind: "next" });
  if (after) fixes.push({ x: after.x, z: after.z, name: after.name, kind: "after" });
  let rangeM = 1200;
  for (const f of fixes) {
    rangeM = Math.max(rangeM, Math.hypot(f.x - own.x, f.z - own.z) * 1.35);
  }
  if (rangeM < 800) rangeM = 800;
  if (rangeM > 4500) rangeM = 4500;
  return { headingTrueDeg, ownX: own.x, ownZ: own.z, rangeM, fixes };
}

/**
 * Project a world ENU point onto a track-up map.
 * Screen +Y is down; aircraft nose is toward the top of the display.
 */
export function projectTrackUp(
  ownX: number,
  ownZ: number,
  headingTrueDeg: number,
  worldX: number,
  worldZ: number,
  rangeM: number,
  halfPx: number,
): { x: number; y: number } {
  const dx = worldX - ownX;
  const dz = worldZ - ownZ;
  const h = headingTrueDeg * DEG2RAD;
  const along = dx * Math.sin(h) + dz * Math.cos(h);
  const right = dx * Math.cos(h) - dz * Math.sin(h);
  return {
    x: (right / rangeM) * halfPx,
    y: (-along / rangeM) * halfPx,
  };
}

/** Spawn in front of the first ring, on its inbound heading. */
export function spawnBeforeFirstHoop(
  course: Course,
  backM = 900,
): { xM: number; zM: number; altMslFt: number; headingTrueDeg: number } | null {
  const h = course.hoops[0];
  if (!h) return null;
  const n = hoopNormal(h);
  return {
    xM: h.position.x - n.x * backM,
    zM: h.position.z - n.z * backM,
    altMslFt: h.position.y * M_TO_FT,
    headingTrueDeg: h.headingTrueDeg,
  };
}
