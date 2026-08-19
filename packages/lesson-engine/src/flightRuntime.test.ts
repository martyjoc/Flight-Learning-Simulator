import { describe, expect, it } from "vitest";
import {
  CIRCUIT,
  courseForLesson,
  createInitialAircraft,
  createSimWorld,
  hoopNormal,
  positionOnCircuit,
  setControls,
  stepSim,
  type SimSnapshot,
} from "@fls/sim-core";
import { M1_A, M1_L01, M1_PROF, M2_L01, M2_L03, M3_A, M3_C, M3_L01, M3_L02, M3_L04, M3_L05, M4_L01, M4_L02, M4_L04, M4_PROF, SB_HOOPS_BRONZE, SB_HOOPS_SILVER } from "./catalog.js";
import { baseCue, downwindCue, finalCue } from "./circuitCoach.js";
import { createLessonRuntime, restartCurrentStage, updateLesson } from "./flightRuntime.js";

function snapOf(world: ReturnType<typeof createSimWorld>): SimSnapshot {
  return {
    timeS: world.timeS,
    aircraft: world.aircraft,
    controls: world.controls,
    config: world.config,
  };
}

describe("lesson runtime difficulty", () => {
  it("M1-L01 does not pass if you do nothing", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        altMslFt: M1_L01.initial.altMslFt,
        iasKts: M1_L01.initial.iasKts,
        headingTrueDeg: M1_L01.initial.headingTrueDeg,
        bankDeg: M1_L01.initial.bankDeg,
      }),
      stabilityAssist: M1_L01.initial.stabilityAssist,
      groundEnabled: false,
    });
    setControls(world, { throttle: M1_L01.initial.throttle, pitch: 0, roll: 0 });
    let runtime = createLessonRuntime(M1_L01);
    for (let i = 0; i < 50 * 20; i++) {
      stepSim(world);
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).not.toBe("passed");
    expect(runtime.holdAccumS).toBeLessThan(5);
  });

  it("M1-PROF does not pass if you do nothing", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        altMslFt: M1_PROF.initial.altMslFt,
        iasKts: M1_PROF.initial.iasKts,
        headingTrueDeg: M1_PROF.initial.headingTrueDeg,
        bankDeg: M1_PROF.initial.bankDeg,
      }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    setControls(world, { throttle: M1_PROF.initial.throttle, pitch: 0, roll: 0 });
    let runtime = createLessonRuntime(M1_PROF);
    for (let i = 0; i < 50 * 20; i++) {
      stepSim(world);
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).not.toBe("passed");
    expect(runtime.holdAccumS).toBeLessThan(5);
  });

  it("M3-L01 does not fail while still rolling on the runway", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ onGround: true, altMslFt: 99, iasKts: 0, headingTrueDeg: 60 }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    setControls(world, { throttle: 1, pitch: 0 });
    let runtime = createLessonRuntime(M3_L01);
    for (let i = 0; i < 150; i++) {
      stepSim(world);
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("running");
    expect(runtime.def.mode).toBe("circuit");
  });

  it("continuous hold resets when leaving the band", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 95 }),
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.65, pitch: 0 });
    let runtime = createLessonRuntime(M1_PROF);
    runtime = updateLesson(runtime, snapOf(world), 1);
    expect(runtime.holdAccumS).toBeGreaterThan(0);
    world.aircraft.altMslFt = 2580;
    runtime = updateLesson(runtime, snapOf(world), 1);
    expect(runtime.holdAccumS).toBe(0);
  });

  it("energy lesson completes a pitch-up bleed then a pitch-down gain", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2600, iasKts: 98, headingTrueDeg: 60 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    let runtime = createLessonRuntime(M2_L01);
    setControls(world, { throttle: 0.65, pitch: 0.75 });
    for (let i = 0; i < 400 && runtime.phase === 0; i++) {
      stepSim(world);
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.phase).toBeGreaterThanOrEqual(1);
    expect(runtime.objectives.find((o) => o.id === "bleed")?.complete).toBe(true);

    setControls(world, { throttle: 0.65, pitch: -0.7 });
    for (let i = 0; i < 500 && runtime.phase === 1; i++) {
      stepSim(world);
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.objectives.find((o) => o.id === "gain")?.complete).toBe(true);
  });

  it("M2-L03 credits the first horn even if you recover immediately", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 3000, iasKts: 70, headingTrueDeg: 0 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    let runtime = createLessonRuntime(M2_L03);
    setControls(world, { throttle: 0, pitch: 0.95 });
    let heard = false;
    for (let i = 0; i < 400 && !heard; i++) {
      stepSim(world);
      runtime = updateLesson(runtime, snapOf(world), 0.02);
      heard = world.aircraft.stallWarning || runtime.phase >= 1;
    }
    expect(heard).toBe(true);
    setControls(world, { throttle: 0.7, pitch: -0.7 });
    for (let i = 0; i < 20; i++) {
      stepSim(world);
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.objectives.find((o) => o.id === "warn")?.complete).toBe(true);
    expect(runtime.phase).toBeGreaterThanOrEqual(1);
  });

  it("stall-recovery lesson registers a warning then a nose-down recover", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 3000, iasKts: 80, headingTrueDeg: 0 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    let runtime = createLessonRuntime(M2_L03);
    setControls(world, { throttle: 0, pitch: 0.9 });
    for (let i = 0; i < 800 && runtime.phase === 0; i++) {
      stepSim(world);
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.phase).toBeGreaterThanOrEqual(1);
    setControls(world, { throttle: 0.85, pitch: -0.7 });
    for (let i = 0; i < 700 && runtime.phase === 1; i++) {
      stepSim(world);
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.objectives.find((o) => o.id === "recover")?.complete || runtime.phase >= 2).toBe(true);
  });
});

describe("circuit coach language", () => {
  it("downwind on the centreline talks about LAT, not along-track distance", () => {
    const cue = downwindCue({
      rightM: -20,
      alongM: -3000,
      onHdg: true,
      onAlt: true,
      headingTrueDeg: 240,
      downwindHdg: 240,
      patternAlt: 1100,
      altMslFt: 1100,
      turningLeftForOffset: false,
      holdS: 0,
      needsExtend: true,
    });
    expect(cue.message).toMatch(/LAT/);
    expect(cue.message).toMatch(/centreline|LEFT/i);
    expect(cue.message).not.toMatch(/TO 06 3000/);
  });

  it("good offset but not far enough along talks about TO 06", () => {
    const cue = downwindCue({
      rightM: -1100,
      alongM: -200,
      onHdg: true,
      onAlt: true,
      headingTrueDeg: 240,
      downwindHdg: 240,
      patternAlt: 1100,
      altMslFt: 1100,
      turningLeftForOffset: false,
      holdS: 2,
      needsExtend: true,
    });
    expect(cue.message).toMatch(/TO 06/);
    expect(cue.message).not.toMatch(/too close/i);
  });

  it("base with a short along-track remaining names TO 06", () => {
    const cue = baseCue({ on: true, alongM: -800, rightM: -400 });
    expect(cue.message).toMatch(/TO 06/);
    expect(cue.message).not.toMatch(/^Too close/);
  });

  it("final off to the right names LAT, not a short final", () => {
    const cue = finalCue({
      alongM: -2200,
      rightM: 180,
      onHdg: true,
      linedUp: false,
      descending: true,
      iasOk: true,
      iasKts: 75,
      stallWarning: false,
      onApproach: true,
      holdS: 0,
      rwy: 60,
      headingTrueDeg: 60,
    });
    expect(cue.message).toMatch(/LAT/);
    expect(cue.message).toMatch(/right of the centreline/);
  });

  it("M3-L02 does not pass until the last ring", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        altMslFt: 1100,
        iasKts: 80,
        headingTrueDeg: 60,
        xM: M3_L02.initial.xM,
        zM: M3_L02.initial.zM,
      }),
      groundEnabled: false,
    });
    let runtime = createLessonRuntime(M3_L02);
    const course = courseForLesson("M3-L02")!;
    for (const hoop of course.hoops.slice(0, -1)) {
      const n = hoopNormal(hoop);
      world.aircraft.position = {
        x: hoop.position.x - n.x * 50,
        y: hoop.position.y,
        z: hoop.position.z - n.z * 50,
      };
      world.aircraft.altMslFt = hoop.position.y / 0.3048;
      runtime = updateLesson(runtime, snapOf(world), 0.02);
      world.aircraft.position = {
        x: hoop.position.x + n.x * 50,
        y: hoop.position.y,
        z: hoop.position.z + n.z * 50,
      };
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("running");
  });

  it("M3-L02 passes the lesson when you fly through all rings", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        altMslFt: 400,
        iasKts: 80,
        headingTrueDeg: 60,
        xM: M3_L02.initial.xM,
        zM: M3_L02.initial.zM,
      }),
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.88, pitch: 0 });
    let runtime = createLessonRuntime(M3_L02);
    const course = courseForLesson("M3-L02")!;
    for (const hoop of course.hoops) {
      const n = hoopNormal(hoop);
      world.aircraft.position = {
        x: hoop.position.x - n.x * 50,
        y: hoop.position.y,
        z: hoop.position.z - n.z * 50,
      };
      world.aircraft.altMslFt = hoop.position.y / 0.3048;
      runtime = updateLesson(runtime, snapOf(world), 0.02);
      world.aircraft.position = {
        x: hoop.position.x + n.x * 50,
        y: hoop.position.y,
        z: hoop.position.z + n.z * 50,
      };
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("passed");
    expect(runtime.objectives.every((o) => o.complete)).toBe(true);
  });

  it("M3-L02 can complete downwind without flying 2 km outbound", () => {
    const pos = positionOnCircuit(0, -1100);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        altMslFt: 1100,
        iasKts: 90,
        headingTrueDeg: 240,
        xM: pos.x,
        zM: pos.z,
      }),
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.62, pitch: 0 });
    let runtime = createLessonRuntime(M3_L02);
    runtime.phase = 4;
    runtime.phaseData.nextHoop = courseForLesson("M3-L02")!.hoops.length;
    runtime.phaseData.courseDone = 1;
    for (let i = 0; i < 50 * 6; i++) {
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("passed");
  });

  it("M4-L04 does not fail a good on-paint touch that then rolls onto the grass", () => {
    const pos = positionOnCircuit(0, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 50,
        headingTrueDeg: 50,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(M4_L04);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.lastVs = -160;
    runtime.elapsedS = 5;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    const grass = positionOnCircuit(40, -35);
    world.aircraft.position.x = grass.x;
    world.aircraft.position.z = grass.z;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    expect(runtime.cues[0]?.message ?? "").toMatch(/rudder|060|grass/i);
  });

  it("M3-L04 does not pass on first touch — it waits a couple of seconds", () => {
    const pos = positionOnCircuit(0, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 55,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(M3_L04);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.lastVs = -372;
    runtime.elapsedS = 5;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    expect(runtime.cues[0]?.message ?? "").toMatch(/stay|runway|flare/i);
    for (let i = 0; i < 50 * 3; i++) {
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("passed");
  });

  it("M3-L04 a firm arrival on the numbers is recoverable, not an instant fail", () => {
    const pos = positionOnCircuit(-400, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 62,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    world.aircraft.justContacted = true;
    world.aircraft.contactSinkFpm = 641;
    let runtime = createLessonRuntime(M3_L04);
    runtime.phase = 6;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.lastVs = -641;
    runtime.elapsedS = 5;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    expect(runtime.phase).toBe(7);
    expect(runtime.cues[0]?.message ?? "").toMatch(/firm|bounce|go around/i);
  });

  it("a firm arrival near the far end with no runway left still fails", () => {
    const pos = positionOnCircuit(600, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 62,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(M3_L04);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.lastVs = -641;
    runtime.elapsedS = 5;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("failed");
    expect(runtime.cues[0]?.message ?? "").toMatch(/firm|runway left/i);
  });

  it("a go-around after a firm bounce is not scored as a balloon", () => {
    const pos = positionOnCircuit(-400, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: false,
        altMslFt: 160,
        iasKts: 72,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    world.aircraft.vsFpm = 350;
    setControls(world, { throttle: 0.9, pitch: 0.35 });
    let runtime = createLessonRuntime(M4_L04);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.touched = 1;
    runtime.phaseData.firmTouch = 1;
    runtime.phaseData.bounced = 1;
    runtime.elapsedS = 8;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    expect(runtime.cues[0]?.message ?? "").toMatch(/go-around|go around/i);
  });

  it("M4-L04 a firm arrival on the numbers is recoverable, not an instant fail", () => {
    const pos = positionOnCircuit(-400, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 62,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(M4_L04);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.lastVs = -641;
    runtime.elapsedS = 5;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    expect(runtime.cues[0]?.message ?? "").toMatch(/firm|bounce|go around/i);
  });

  it("M4-L04 waits after touchdown like the settle-landing lesson", () => {
    const pos = positionOnCircuit(0, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 55,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(M4_L04);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.lastVs = -180;
    runtime.elapsedS = 5;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    for (let i = 0; i < 50 * 5; i++) {
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("passed");
  });

  it("M4-L02 does not pass on first touch — it waits to see a bounce", () => {
    const pos = positionOnCircuit(0, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 55,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(M4_L02);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.lastVs = -180;
    runtime.elapsedS = 5;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    expect(runtime.phaseData.touched).toBe(1);

    world.aircraft.onGround = false;
    world.aircraft.altMslFt = 108;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    expect(runtime.phaseData.bounced).toBe(1);

    world.aircraft.onGround = true;
    world.aircraft.altMslFt = 99;
    runtime.phaseData.lastVs = -160;
    for (let i = 0; i < 50 * 5; i++) {
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("passed");
    expect(runtime.cues[0]?.message ?? "").toMatch(/bounc/i);
  });

  it("M4-L01 does not pass until the second go-around ring", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        altMslFt: 600,
        iasKts: 80,
        headingTrueDeg: 60,
        xM: M4_L01.initial.xM,
        zM: M4_L01.initial.zM,
      }),
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.9, pitch: 0.2 });
    let runtime = createLessonRuntime(M4_L01);
    for (let i = 0; i < 50 * 5; i++) {
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("running");

    const course = courseForLesson("M4-L01")!;
    for (const hoop of course.hoops) {
      const n = hoopNormal(hoop);
      world.aircraft.position = {
        x: hoop.position.x - n.x * 40,
        y: hoop.position.y,
        z: hoop.position.z - n.z * 40,
      };
      world.aircraft.altMslFt = hoop.position.y / 0.3048;
      runtime = updateLesson(runtime, snapOf(world), 0.02);
      world.aircraft.position = {
        x: hoop.position.x + n.x * 40,
        y: hoop.position.y,
        z: hoop.position.z + n.z * 40,
      };
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("passed");
  });

  it("M4-PROF does not score a go-around climb as a fast landing approach", () => {
    const pos = positionOnCircuit(-200, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 61,
        headingTrueDeg: 60,
        pitchDeg: 4,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(M4_PROF);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.gaDone = 1;
    runtime.phaseData.lastVs = -239;
    runtime.phaseData.finalPeakIas = 78;
    runtime.phaseData.shortFinalPeakIas = 74;
    runtime.elapsedS = 8;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    for (let i = 0; i < 50 * 5; i++) {
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("passed");
    expect(runtime.cues[0]?.message ?? "").not.toMatch(/fast/i);
    expect(runtime.cues[0]?.message ?? "").toMatch(/239|flare/i);
    expect(runtime.score).toBeGreaterThan(88);
  });

  it("M4-PROF go-around speed is discarded when the circuit starts", () => {
    const pos = positionOnCircuit(-800, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        altMslFt: 620,
        iasKts: 101,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundEnabled: false,
    });
    world.aircraft.vsFpm = 400;
    setControls(world, { throttle: 1, pitch: 0.3 });
    let runtime = createLessonRuntime(M4_PROF);
    runtime.phase = 6;
    runtime.holdAccumS = 4;
    runtime.elapsedS = 6;
    runtime.phaseData.nextHoop = 99;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.phaseData.gaDone).toBe(1);
    expect(runtime.phase).toBe(2);
    expect(runtime.phaseData.finalPeakIas ?? 0).toBe(0);
    expect(runtime.phaseData.shortFinalPeakIas ?? 0).toBe(0);
  });

  it("a fast landing still passes but coaches power reduction", () => {
    const pos = positionOnCircuit(0, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 102,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(M3_L05);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.lastVs = -180;
    runtime.phaseData.shortFinalPeakIas = 108;
    runtime.elapsedS = 5;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    for (let i = 0; i < 50 * 3; i++) {
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("passed");
    expect(runtime.cues[0]?.message ?? "").toMatch(/fast|1100|power/i);
  });

  it("M3-C does not pass a clean landing with flaps up", () => {
    const pos = positionOnCircuit(0, 0);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 55,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    setControls(world, { flaps: 0, throttle: 0.1 });
    let runtime = createLessonRuntime(M3_C);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.lastVs = -180;
    runtime.elapsedS = 5;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("running");
    for (let i = 0; i < 50 * 3; i++) {
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("failed");
    expect(runtime.cues[0]?.message ?? "").toMatch(/flap/i);
  });

  it("M3-L05 landing on the grass (30 m right) fails", () => {
    const pos = positionOnCircuit(0, 30);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 50,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(M3_L05);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.lastVs = -200;
    runtime.elapsedS = 5;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("failed");
    expect(runtime.cues[0]?.message ?? "").toMatch(/LAT|grey runway/);
  });
});

describe("hoop course lesson", () => {
  it("passes bronze when the aircraft flies through every ring", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        altMslFt: SB_HOOPS_BRONZE.initial.altMslFt,
        iasKts: 95,
        headingTrueDeg: 0,
        xM: SB_HOOPS_BRONZE.initial.xM,
        zM: SB_HOOPS_BRONZE.initial.zM,
      }),
      groundEnabled: false,
    });
    let runtime = createLessonRuntime(SB_HOOPS_BRONZE);
    const course = courseForLesson("SB-hoops-bronze")!;
    for (const hoop of course.hoops) {
      const n = hoopNormal(hoop);
      world.aircraft.position = {
        x: hoop.position.x - n.x * 40,
        y: hoop.position.y,
        z: hoop.position.z - n.z * 40,
      };
      runtime = updateLesson(runtime, snapOf(world), 0.02);
      world.aircraft.position = {
        x: hoop.position.x + n.x * 40,
        y: hoop.position.y,
        z: hoop.position.z + n.z * 40,
      };
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("passed");
    expect(runtime.score).toBeGreaterThanOrEqual(85);
  });

  it("SB-hoops-silver still fails if you land — it is a height course, not a circuit", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 40,
        headingTrueDeg: 0,
        xM: 3200,
        zM: 1500,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(SB_HOOPS_SILVER);
    runtime.phaseData.airborne = 1;
    runtime.elapsedS = 20;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("failed");
    expect(runtime.cues[0]?.message ?? "").toMatch(/hit the ground|stay at height/i);
  });

  it("SB-hoops-bronze still fails if you land in the practice area", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 40,
        headingTrueDeg: 0,
        xM: 2200,
        zM: 1800,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(SB_HOOPS_BRONZE);
    runtime.phaseData.airborne = 1;
    runtime.elapsedS = 20;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("failed");
    expect(runtime.cues[0]?.message ?? "").toMatch(/hit the ground|stay at height/i);
  });
});

describe("compound rounds and corrections", () => {
  it("M3-A part 2 restarts on the runway with a crosswind after downwind hoops", () => {
    const part2 = M3_A.stages?.[1];
    expect(part2?.respawn).toBe(true);
    expect(part2?.initial?.onGround).toBe(true);
    expect(part2?.initial?.windSpeedKts).toBeGreaterThan(0);
    expect(part2?.params.circuitStart ?? "ground").toBe("ground");
    expect(part2?.params.circuitEnd).toBe("downwind");

    const pos = positionOnCircuit(-1600, CIRCUIT.downwindIdealRightM);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        altMslFt: 1100,
        iasKts: 90,
        headingTrueDeg: 240,
        xM: pos.x,
        zM: pos.z,
      }),
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.62, pitch: 0 });
    let runtime = createLessonRuntime(M3_A);
    runtime.phase = 4;
    runtime.phaseData.nextHoop = courseForLesson("M3-A")!.hoops.length;
    runtime.phaseData.courseDone = 1;
    for (let i = 0; i < 50 * 6; i++) {
      runtime = updateLesson(runtime, snapOf(world), 0.02);
      if (runtime.stageIntro) break;
    }
    expect(runtime.status).toBe("running");
    expect(runtime.stageIndex).toBe(1);
    expect(runtime.stageIntro?.completedPart).toBe(1);
    expect(runtime.stageIntro?.nextLabel ?? "").toMatch(/crosswind/i);
    expect(runtime.stageSpawnSeq).toBeGreaterThan(0);
  });

  it("M1-A lists both stage objectives and does not pass on the first hold alone", () => {
    const runtime = createLessonRuntime(M1_A);
    expect(runtime.objectives.some((o) => o.id.startsWith("sl:"))).toBe(true);
    expect(runtime.objectives.some((o) => o.id.startsWith("pwr:"))).toBe(true);
    runtime.holdAccumS = 40;
    runtime.phase = 0;
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2000, iasKts: 95, headingTrueDeg: 60 }),
      groundEnabled: false,
    });
    world.aircraft.bankDeg = 0;
    setControls(world, { throttle: 0.62, pitch: 0 });
    let next = runtime;
    for (let i = 0; i < 50 * 45; i++) {
      next = updateLesson(next, snapOf(world), 0.02);
      if (next.stageIndex > 0) break;
    }
    expect(next.status).toBe("running");
    expect(next.stageIndex).toBeGreaterThanOrEqual(0);
  });

  it("a grass landing writes a correction card and allows a stage retry", () => {
    const pos = positionOnCircuit(0, 30);
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 50,
        headingTrueDeg: 60,
        xM: pos.x,
        zM: pos.z,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    let runtime = createLessonRuntime(M3_L05);
    runtime.phase = 7;
    runtime.phaseData.airborne = 1;
    runtime.phaseData.lastVs = -200;
    runtime.elapsedS = 5;
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    expect(runtime.status).toBe("failed");
    expect(runtime.correction?.outcome).toBe("failed");
    expect(runtime.correction?.whatHappened ?? "").toMatch(/LAT|grey runway/);
    expect(runtime.correction?.whatToChange ?? "").toMatch(/paint|LAT/i);
    runtime.def = { ...runtime.def, allowStageRetry: true };
    runtime = updateLesson(runtime, snapOf(world), 0.02);
    const retried = restartCurrentStage(runtime);
    expect(retried.status).toBe("running");
    expect(retried.stageSpawnSeq).toBeGreaterThan(0);
  });
});

