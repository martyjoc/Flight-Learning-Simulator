import { describe, expect, it } from "vitest";
import { createInitialAircraft, createSimWorld, setControls } from "@fls/sim-core";
import { M1_L03, M1_L04 } from "./catalog.js";
import { createLessonRuntime, updateLesson } from "./flightRuntime.js";
import { applyPowerDebrief, holdRegime, powerTipsFrom, tickPowerPicture } from "./powerPicture.js";

function snap(thr: number, pitch: number, extras?: { vsFpm?: number; iasKts?: number; bankDeg?: number }) {
  const world = createSimWorld({
    aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: extras?.iasKts ?? 95, pitchDeg: pitch }),
    groundEnabled: false,
  });
  world.aircraft.pitchDeg = pitch;
  world.aircraft.vsFpm = extras?.vsFpm ?? 0;
  world.aircraft.bankDeg = extras?.bankDeg ?? 0;
  setControls(world, { throttle: thr, pitch: 0 });
  return {
    timeS: 0,
    aircraft: world.aircraft,
    controls: world.controls,
    config: world.config,
  };
}

describe("power pictures", () => {
  it("holdRegime picks climb / level / descent from height and VS", () => {
    expect(holdRegime(1800, 2000, 0)).toBe("climb");
    expect(holdRegime(2000, 2000, 50)).toBe("level");
    expect(holdRegime(2300, 2000, -100)).toBe("descent");
  });

  it("coaches near-full power and 5–10° on the climb", () => {
    const runtime = createLessonRuntime(M1_L03);
    const low = tickPowerPicture(runtime, snap(0.4, 8), 1, "climb");
    expect(low?.message ?? "").toMatch(/near full|8 or 9/i);
    const steep = tickPowerPicture(runtime, snap(0.95, 14), 1, "climb");
    expect(steep?.message ?? "").toMatch(/10/);
  });

  it("coaches 20% or less on the descent", () => {
    const runtime = createLessonRuntime(M1_L04);
    const hot = tickPowerPicture(runtime, snap(0.55, -4), 1, "descent");
    expect(hot?.message ?? "").toMatch(/20%/);
  });

  it("lists the missed picture on the debrief after a few seconds", () => {
    const runtime = createLessonRuntime(M1_L03);
    for (let i = 0; i < 3; i++) tickPowerPicture(runtime, snap(0.35, 8), 1, "climb");
    for (let i = 0; i < 3; i++) tickPowerPicture(runtime, snap(0.95, 14), 1, "climb");
    const tips = powerTipsFrom(runtime);
    expect(tips.some((t) => /near full/i.test(t))).toBe(true);
    expect(tips.some((t) => /5–10|5-10/.test(t))).toBe(true);
    const card = applyPowerDebrief(runtime, {
      outcome: "passed",
      whatHappened: "Passed.",
      whatToChange: "Nice.",
    });
    expect(card.tips?.length).toBeGreaterThan(0);
    expect(card.whatToChange).toMatch(/Climb/);
  });

  it("climb lesson speaks the picture when power is low", () => {
    const runtime = createLessonRuntime(M1_L03);
    const s = snap(0.3, 8, { vsFpm: 200, iasKts: 80 });
    s.aircraft.altMslFt = 2100;
    const next = updateLesson(runtime, s, 0.5);
    expect(next.cues.some((c) => /near full|8 or 9|Climb picture/i.test(c.message))).toBe(true);
  });
});
