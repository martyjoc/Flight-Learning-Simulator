import { describe, expect, it } from "vitest";
import { enuAlongRight } from "./math.js";
import {
  HOOP_RADIUS_M,
  MIN_HOOP_SPACING_M,
  MIN_TURN_SPACING_M,
  buildCircuitCourse,
  buildEnergyBoxCourse,
  buildGoAroundCourse,
  buildPracticeBoxCourse,
  buildReversingCourse,
  hoopMapModel,
  projectTrackUp,
  classifyHoopCrossing,
  courseForLesson,
  coursePassed,
  courseScore,
  createCourseTracker,
  hoopBypassed,
  hoopFromAlongRight,
  hoopNavHint,
  hoopPairLead,
  minConsecutiveSpacing,
  minTurnSpacing,
  spawnBeforeFirstHoop,
  stepCourseTracker,
} from "./hoops.js";

describe("hoop crossing", () => {
  const hoop = hoopFromAlongRight("t", "Test", 0, 0, 1100, 60, 70);

  it("passes when the path goes through the disk from behind", () => {
    const nBack = hoopFromAlongRight("a", "a", -80, 0, 1100, 60, 70).position;
    const nFwd = hoopFromAlongRight("b", "b", 80, 0, 1100, 60, 70).position;
    expect(classifyHoopCrossing(nBack, nFwd, hoop)).toBe("pass");
  });

  it("misses when the path crosses the plane outside the radius", () => {
    const prev = hoopFromAlongRight("a", "a", -80, 200, 1100, 60, 70).position;
    const curr = hoopFromAlongRight("b", "b", 80, 200, 1100, 60, 70).position;
    expect(classifyHoopCrossing(prev, curr, hoop)).toBe("miss");
  });

  it("ignores flying back through the ring", () => {
    const behind = hoopFromAlongRight("a", "a", -80, 0, 1100, 60, 70).position;
    const ahead = hoopFromAlongRight("b", "b", 80, 0, 1100, 60, 70).position;
    expect(classifyHoopCrossing(ahead, behind, hoop)).toBe("none");
  });

  it("detects a bypass well past the disk", () => {
    const past = hoopFromAlongRight("p", "p", 250, 200, 1100, 60, 70).position;
    expect(hoopBypassed(past, hoop)).toBe(true);
    const onAxisPast = hoopFromAlongRight("o", "o", 250, 0, 1100, 60, 70).position;
    expect(hoopBypassed(onAxisPast, hoop)).toBe(true);
    const stillShort = hoopFromAlongRight("s", "s", 40, 20, 1100, 60, 70).position;
    expect(hoopBypassed(stillShort, hoop)).toBe(false);
  });

  it("nav hint is left of the nose when the ring is left", () => {
    const pos = hoopFromAlongRight("p", "p", -400, 0, 1100, 60, 70).position;
    const leftHoop = hoopFromAlongRight("l", "l", 0, -400, 1100, 60, 70);
    const hint = hoopNavHint(leftHoop, pos, 60);
    expect(hint.distM).toBeGreaterThan(400);
    expect(hint.relativeDeg).toBeLessThan(-10);
  });
});

describe("circuit hoop layout", () => {
  it("spaces bronze rings far enough for a medium turn at 90 kt", () => {
    const course = buildCircuitCourse("bronze");
    expect(course.hoops.length).toBeGreaterThanOrEqual(6);
    expect(minConsecutiveSpacing(course)).toBeGreaterThan(MIN_HOOP_SPACING_M);
    expect(minTurnSpacing(course)).toBeGreaterThan(MIN_TURN_SPACING_M);
  });

  it("keeps downwind rings left of 06", () => {
    const dw = buildCircuitCourse("bronze").hoops.find((h) => h.id === "dw-abeam")!;
    const r = enuAlongRight(dw.position.x, dw.position.z, 60);
    expect(r.rightM).toBeLessThan(-700);
  });

  it("silver adds intermediate rings but stays spaced", () => {
    const bronze = buildCircuitCourse("bronze");
    const silver = buildCircuitCourse("silver");
    expect(silver.hoops.length).toBeGreaterThan(bronze.hoops.length);
    expect(minConsecutiveSpacing(silver)).toBeGreaterThan(MIN_HOOP_SPACING_M);
    expect(minTurnSpacing(silver)).toBeGreaterThan(MIN_TURN_SPACING_M);
    expect(silver.hoops[0]!.radiusM).toBe(HOOP_RADIUS_M.silver);
  });

  it("practice box is a 2 km left-hand square", () => {
    const box = buildPracticeBoxCourse("bronze");
    expect(box.hoops).toHaveLength(4);
    expect(minConsecutiveSpacing(box)).toBeGreaterThan(1300);
  });

  it("gold energy box changes height between rings", () => {
    const gold = buildEnergyBoxCourse();
    const alts = gold.hoops.map((h) => Math.round(h.position.y / 0.3048));
    expect(Math.max(...alts) - Math.min(...alts)).toBeGreaterThanOrEqual(700);
    expect(gold.hoops[0]!.radiusM).toBe(HOOP_RADIUS_M.gold);
    expect(HOOP_RADIUS_M.gold).toBeLessThan(28);
    for (let i = 1; i < alts.length; i++) {
      expect(Math.abs(alts[i]! - alts[i - 1]!)).toBeGreaterThanOrEqual(350);
    }
  });

  it("silver reversing course turns both left and right", () => {
    const silver = buildReversingCourse("silver");
    expect(silver.hoops).toHaveLength(6);
    expect(silver.hoops[0]!.radiusM).toBe(HOOP_RADIUS_M.silver);
    expect(minConsecutiveSpacing(silver)).toBeGreaterThan(MIN_HOOP_SPACING_M);
    expect(minTurnSpacing(silver)).toBeGreaterThan(MIN_TURN_SPACING_M);
    const deltas = [];
    for (let i = 1; i < silver.hoops.length; i++) {
      deltas.push(signedHeadingDelta(silver.hoops[i - 1]!.headingTrueDeg, silver.hoops[i]!.headingTrueDeg));
    }
    expect(deltas.filter((d) => d < -40).length).toBeGreaterThanOrEqual(2);
    expect(deltas.filter((d) => d > 40).length).toBeGreaterThanOrEqual(2);
  });

  it("every ring course keeps the next gate ahead of the nose after a turn", () => {
    const courses = [
      buildCircuitCourse("bronze"),
      buildCircuitCourse("silver"),
      buildPracticeBoxCourse("bronze"),
      buildEnergyBoxCourse(),
      buildGoAroundCourse(),
      courseForLesson("M3-L01")!,
      courseForLesson("M3-L02")!,
      courseForLesson("M3-L03")!,
      courseForLesson("M3-L04")!,
      courseForLesson("M4-L01")!,
      courseForLesson("SB-hoops-bronze")!,
      courseForLesson("SB-hoops-silver")!,
      courseForLesson("SB-hoops-gold")!,
    ];
    for (const course of courses) {
      for (let i = 1; i < course.hoops.length; i++) {
        const from = course.hoops[i - 1]!;
        const to = course.hoops[i]!;
        const lead = hoopPairLead(from, to);
        expect(lead.aheadM, `${course.id} ${from.id}→${to.id} ahead`).toBeGreaterThan(250);
        if (headingDeltaDegForTest(from.headingTrueDeg, to.headingTrueDeg) >= 40) {
          expect(lead.bearingAbsDeg, `${course.id} ${from.id}→${to.id} bearing`).toBeLessThan(50);
        }
      }
    }
  });
});

function signedHeadingDelta(a: number, b: number): number {
  let d = ((b - a) % 360 + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}

function headingDeltaDegForTest(a: number, b: number): number {
  return Math.abs(signedHeadingDelta(a, b));
}

describe("course tracker", () => {
  it("completes a two-hoop course when both are flown through", () => {
    const a = hoopFromAlongRight("a", "A", 0, 0, 1100, 60, 70);
    const b = hoopFromAlongRight("b", "B", 900, 0, 1100, 60, 70);
    const tracker = createCourseTracker({
      id: "t",
      title: "t",
      summary: "",
      hoops: [a, b],
      loop: false,
      passFraction: 0.5,
    });
    const behindA = hoopFromAlongRight("p", "p", -80, 0, 1100, 60, 70).position;
    const mid = hoopFromAlongRight("m", "m", 80, 0, 1100, 60, 70).position;
    const behindB = hoopFromAlongRight("q", "q", 820, 0, 1100, 60, 70).position;
    const pastB = hoopFromAlongRight("r", "r", 980, 0, 1100, 60, 70).position;
    expect(stepCourseTracker(tracker, behindA)).toBeNull();
    expect(stepCourseTracker(tracker, mid)?.type).toBe("pass");
    expect(stepCourseTracker(tracker, behindB)).toBeNull();
    expect(stepCourseTracker(tracker, pastB)?.type).toBe("pass");
    expect(tracker.status).toBe("complete");
    expect(coursePassed(tracker)).toBe(true);
    expect(courseScore(tracker)).toBe(100);
  });

  it("credits a pass when the sim mutates the same position object", () => {
    const hoop = hoopFromAlongRight("a", "A", 0, 0, 1100, 60, 70);
    const tracker = createCourseTracker({
      id: "t",
      title: "t",
      summary: "",
      hoops: [hoop],
      loop: false,
      passFraction: 1,
    });
    const pos = hoopFromAlongRight("p", "p", -80, 0, 1100, 60, 70).position;
    expect(stepCourseTracker(tracker, pos)).toBeNull();
    const ahead = hoopFromAlongRight("c", "c", 80, 0, 1100, 60, 70).position;
    pos.x = ahead.x;
    pos.y = ahead.y;
    pos.z = ahead.z;
    expect(stepCourseTracker(tracker, pos)?.type).toBe("pass");
    expect(tracker.status).toBe("complete");
  });

  it("a miss still advances and lowers the score", () => {
    const hoop = hoopFromAlongRight("a", "A", 0, 0, 1100, 60, 70);
    const tracker = createCourseTracker({
      id: "t",
      title: "t",
      summary: "",
      hoops: [hoop],
      loop: false,
      passFraction: 1,
    });
    const prev = hoopFromAlongRight("p", "p", -80, 200, 1100, 60, 70).position;
    const curr = hoopFromAlongRight("c", "c", 80, 200, 1100, 60, 70).position;
    stepCourseTracker(tracker, prev);
    expect(stepCourseTracker(tracker, curr)?.type).toBe("miss");
    expect(tracker.status).toBe("complete");
    expect(coursePassed(tracker)).toBe(false);
    expect(courseScore(tracker)).toBe(0);
  });
});

describe("courseForLesson", () => {
  it("puts the first teaching ring ahead of typical circuit spawns", () => {
    const l02 = courseForLesson("M3-L02")!;
    expect(l02.hoops.map((h) => h.id)).toEqual([
      "upwind",
      "xwind-aim",
      "xwind-end",
      "dw-aim",
      "dw-establish",
    ]);
    const spawn = spawnBeforeFirstHoop(l02, 400)!;
    expect(spawn.headingTrueDeg).toBe(60);
    const first = enuAlongRight(l02.hoops[0]!.position.x, l02.hoops[0]!.position.z, 60);
    const aim = enuAlongRight(l02.hoops[1]!.position.x, l02.hoops[1]!.position.z, 60);
    const xwindEnd = enuAlongRight(l02.hoops[2]!.position.x, l02.hoops[2]!.position.z, 60);
    const dwAim = enuAlongRight(l02.hoops[3]!.position.x, l02.hoops[3]!.position.z, 60);
    const dwEst = enuAlongRight(l02.hoops[4]!.position.x, l02.hoops[4]!.position.z, 60);
    expect(first.alongM).toBeGreaterThan(3000);
    expect(Math.abs(first.rightM)).toBeLessThan(40);
    expect(aim.alongM).toBeGreaterThan(first.alongM + 600);
    const leftM = first.rightM - aim.rightM;
    const aheadM = aim.alongM - first.alongM;
    const bearingLeftDeg = (Math.atan2(leftM, aheadM) * 180) / Math.PI;
    expect(bearingLeftDeg).toBeGreaterThan(20);
    expect(bearingLeftDeg).toBeLessThan(40);
    expect(l02.hoops[0]!.position.y / 0.3048).toBeCloseTo(1100, 0);
    // Downwind gates must be further down-track than the crosswind end so a
    // 90° left from 330° still has the next ring ahead, not behind.
    expect(dwAim.alongM).toBeLessThan(xwindEnd.alongM - 400);
    expect(dwEst.alongM).toBeLessThan(dwAim.alongM - 400);
    expect(dwAim.rightM).toBeLessThan(xwindEnd.rightM - 300);

    const l03 = courseForLesson("M3-L03")!;
    expect(l03.hoops.map((h) => h.id)).toEqual([
      "dw-extend",
      "dw-end",
      "base",
      "final-join",
      "mid-final",
    ]);
    const l03Alts = l03.hoops.map((h) => h.position.y / 0.3048);
    expect(l03Alts[0]!).toBeLessThan(1080);
    for (let i = 1; i < l03Alts.length; i++) {
      expect(l03Alts[i]!).toBeLessThan(l03Alts[i - 1]! - 40);
    }
    const l03Turns = [
      [l03.hoops[1]!, l03.hoops[2]!],
      [l03.hoops[2]!, l03.hoops[3]!],
    ];
    for (const pair of l03Turns) {
      const from = pair[0]!;
      const to = pair[1]!;
      const lead = hoopPairLead(from, to);
      expect(lead.bearingAbsDeg, `${from.id}→${to.id}`).toBeGreaterThan(20);
      expect(lead.bearingAbsDeg, `${from.id}→${to.id}`).toBeLessThan(40);
      expect(lead.aheadM).toBeGreaterThan(550);
    }

    const l04 = courseForLesson("M3-L04")!;
    expect(l04.hoops.map((h) => h.id)).toEqual(["final-join", "mid-final", "short-final"]);
    for (const h of l04.hoops) {
      const r = enuAlongRight(h.position.x, h.position.z, 60);
      expect(Math.abs(r.rightM), l04.id + " " + h.id).toBeLessThan(5);
      expect(h.headingTrueDeg).toBe(60);
    }
    expect(hoopPairLead(l04.hoops[0]!, l04.hoops[1]!).bearingAbsDeg).toBeLessThan(8);
  });

  it("M4-PROF climbs from the go-around into pattern without a 550 ft dip", () => {
    const m4p = courseForLesson("M4-PROF")!;
    expect(m4p.hoops.some((h) => h.id.includes("climbout"))).toBe(false);
    const ga2 = m4p.hoops.find((h) => h.id === "ga-2")!;
    const upwind = m4p.hoops.find((h) => h.id.endsWith("upwind"))!;
    expect(upwind.position.y).toBeGreaterThan(ga2.position.y);
  });

  it("maps sandboxes to looping or scored courses", () => {
    expect(courseForLesson("SB-ypjt-circuits")?.loop).toBe(true);
    expect(courseForLesson("SB-hoops-bronze")?.loop).toBe(false);
    expect(courseForLesson("SB-hoops-gold")?.id).toBe("energy-box-gold");
    const silver = courseForLesson("SB-hoops-silver")!;
    expect(silver.id).toBe("reversing-silver");
    expect(silver.hoops.some((h) => h.id === "short-final")).toBe(false);
    expect(courseForLesson("M0-L01")).toBeNull();
  });
});

describe("GPS track-up map", () => {
  it("puts a hoop ahead of the nose at the top of the display", () => {
    const p = projectTrackUp(0, 0, 0, 0, 400, 1000, 100);
    expect(p.x).toBeCloseTo(0, 5);
    expect(p.y).toBeLessThan(0);
  });

  it("puts a hoop to the right on the right of the display", () => {
    const p = projectTrackUp(0, 0, 0, 400, 0, 1000, 100);
    expect(p.x).toBeGreaterThan(0);
    expect(p.y).toBeCloseTo(0, 5);
  });

  it("includes the next two rings and scales range to fit", () => {
    const model = hoopMapModel(
      { x: 0, z: 0 },
      0,
      { x: 0, z: 800, name: "Next" },
      { x: -600, z: 1600, name: "After" },
    );
    expect(model.fixes).toHaveLength(2);
    expect(model.rangeM).toBeGreaterThan(1600);
    expect(model.rangeM).toBeLessThanOrEqual(4500);
  });
});
