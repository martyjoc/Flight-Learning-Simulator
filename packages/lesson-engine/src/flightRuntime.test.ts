import { describe, expect, it } from "vitest";
import { createInitialAircraft, createSimWorld, setControls, stepSim, type SimSnapshot } from "@fls/sim-core";
import { M1_PROF, M2_L01, M2_L03 } from "./catalog.js";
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

  it("stall-recovery lesson registers a warning then a nose-down recover", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 3000, iasKts: 80, headingTrueDeg: 0 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    let runtime = createLessonRuntime(M2_L03);
    setControls(world, { throttle: 0, pitch: 0.9 });
    for (let i = 0; i < 500 && runtime.phase === 0; i++) {
      stepSim(world);
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.phase).toBeGreaterThanOrEqual(1);
    setControls(world, { throttle: 0.85, pitch: -0.6 });
    for (let i = 0; i < 400 && runtime.phase === 1; i++) {
      stepSim(world);
      runtime = updateLesson(runtime, snapOf(world), 0.02);
    }
    expect(runtime.objectives.find((o) => o.id === "recover")?.complete || runtime.phase >= 2).toBe(true);
  });
});
