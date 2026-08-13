import { describe, expect, it } from "vitest";
import { createInitialAircraft, createSimWorld, runSeconds, setControls } from "./flightModel.js";

describe("flight model acceptance (Phase 0 subset)", () => {
  it("A1: can sustain roughly level flight with partial power", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2000, iasKts: 95, headingTrueDeg: 60 }),
      stabilityAssist: 0.35,
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.65, pitch: 0.02 });
    const startAlt = world.aircraft.altMslFt;
    runSeconds(world, 20);
    const dAlt = Math.abs(world.aircraft.altMslFt - startAlt);
    expect(dAlt).toBeLessThan(400);
    expect(world.aircraft.iasKts).toBeGreaterThan(60);
    expect(world.aircraft.iasKts).toBeLessThan(140);
  });

  it("A2: high pitch + idle produces stall warning", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 3000, iasKts: 70, headingTrueDeg: 0 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    setControls(world, { throttle: 0, pitch: 0.85 });
    runSeconds(world, 8);
    expect(world.aircraft.stallWarning || world.aircraft.alphaRad > 0.2).toBe(true);
    expect(world.aircraft.iasKts).toBeLessThan(75);
  });

  it("A3: stick forward from high alpha reduces alpha", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 3000, iasKts: 55, headingTrueDeg: 0 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    setControls(world, { throttle: 0, pitch: 0.9 });
    runSeconds(world, 4);
    const alphaHigh = world.aircraft.alphaRad;
    setControls(world, { throttle: 0.8, pitch: -0.5 });
    runSeconds(world, 3);
    expect(world.aircraft.alphaRad).toBeLessThan(alphaHigh);
  });

  it("ground contact keeps aircraft at ground elevation", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ onGround: true, altMslFt: 99, iasKts: 0 }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    setControls(world, { throttle: 0 });
    runSeconds(world, 2);
    expect(world.aircraft.onGround).toBe(true);
    expect(world.aircraft.position.y).toBeLessThanOrEqual(31);
  });
});

describe("energy exchange (pitch trades speed and height)", () => {
  it("pitching up at constant cruise power bleeds airspeed and starts a climb", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 95, headingTrueDeg: 0 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.65, pitch: 0.7 });
    runSeconds(world, 6);
    expect(world.aircraft.iasKts).toBeLessThan(82);
    expect(world.aircraft.altMslFt).toBeGreaterThan(2550);
    expect(world.aircraft.vsFpm).toBeGreaterThan(200);
  });

  it("pitching down at constant cruise power increases airspeed and starts a descent", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 95, headingTrueDeg: 0 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.65, pitch: -0.65 });
    runSeconds(world, 6);
    expect(world.aircraft.iasKts).toBeGreaterThan(108);
    expect(world.aircraft.altMslFt).toBeLessThan(2450);
    expect(world.aircraft.vsFpm).toBeLessThan(-200);
  });

  it("A3 idle descent is in a trainer-like sink band", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 3500, iasKts: 80, headingTrueDeg: 0 }),
      stabilityAssist: 0.1,
      groundEnabled: false,
    });
    setControls(world, { throttle: 0, pitch: -0.12 });
    runSeconds(world, 12);
    expect(world.aircraft.vsFpm).toBeLessThan(-400);
    expect(world.aircraft.vsFpm).toBeGreaterThan(-1400);
    expect(world.aircraft.iasKts).toBeGreaterThan(70);
  });

  it("full-power climb produces a positive trainer-like rate of climb", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 1500, iasKts: 80, headingTrueDeg: 0 }),
      stabilityAssist: 0.1,
      groundEnabled: false,
    });
    setControls(world, { throttle: 1, pitch: 0.45 });
    runSeconds(world, 8);
    expect(world.aircraft.vsFpm).toBeGreaterThan(400);
    expect(world.aircraft.iasKts).toBeGreaterThan(55);
    expect(world.aircraft.iasKts).toBeLessThan(100);
  });

  it("throttle still changes speed in level-ish flight", () => {
    const high = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2000, iasKts: 90, headingTrueDeg: 0 }),
      stabilityAssist: 0.2,
      groundEnabled: false,
    });
    const low = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2000, iasKts: 90, headingTrueDeg: 0 }),
      stabilityAssist: 0.2,
      groundEnabled: false,
    });
    setControls(high, { throttle: 1, pitch: 0 });
    setControls(low, { throttle: 0.25, pitch: 0 });
    runSeconds(high, 10);
    runSeconds(low, 10);
    expect(high.aircraft.iasKts).toBeGreaterThan(low.aircraft.iasKts + 8);
  });

  it("airborne idle still makes residual thrust, but much less than part power", () => {
    const idle = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 90, headingTrueDeg: 0 }),
      stabilityAssist: 0.15,
      groundEnabled: false,
    });
    const part = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 90, headingTrueDeg: 0 }),
      stabilityAssist: 0.15,
      groundEnabled: false,
    });
    setControls(idle, { throttle: 0, pitch: 0 });
    setControls(part, { throttle: 0.45, pitch: 0 });
    runSeconds(idle, 8);
    runSeconds(part, 8);
    expect(idle.aircraft.iasKts).toBeGreaterThan(40);
    expect(part.aircraft.iasKts).toBeGreaterThan(idle.aircraft.iasKts + 6);
  });

  it("full throttle from a standstill accelerates on the runway", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ onGround: true, altMslFt: 99, iasKts: 0 }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    setControls(world, { throttle: 1, pitch: 0 });
    runSeconds(world, 12);
    expect(world.aircraft.iasKts).toBeGreaterThan(40);
  });
});
