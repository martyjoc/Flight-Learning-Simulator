import { describe, expect, it } from "vitest";
import {
  createInitialAircraft,
  createSimWorld,
  positionOnCircuit,
  setControls,
  stepSim,
  type SimSnapshot,
} from "@fls/sim-core";
import { M1_L01, M1_PROF, M2_L01, M2_L03, M3_L01, M3_L02, M3_L05 } from "./catalog.js";
import { baseCue, downwindCue, finalCue } from "./circuitCoach.js";
import { createLessonRuntime, updateLesson } from "./flightRuntime.js";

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
    expect(runtime.status).toBe("running");
    expect(runtime.holdAccumS).toBeLessThan(5);
    expect(Math.abs(world.aircraft.altMslFt - 2000)).toBeGreaterThan(M1_L01.params.altToleranceFt ?? 90);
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
    expect(runtime.status).toBe("running");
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
    for (let i = 0; i < 50 * 6; i++) {
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.status).toBe("passed");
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
