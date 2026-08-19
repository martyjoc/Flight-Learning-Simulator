import { describe, expect, it } from "vitest";
import { createInitialAircraft, createSimWorld, runSeconds, setControls, stepSim } from "./flightModel.js";
import { enuAlongRight, wrapDeg180 } from "./math.js";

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

  it("a firm arrival at flying speed hops back into the air", () => {
    const ac = createInitialAircraft({
      altMslFt: 100.2,
      iasKts: 68,
      headingTrueDeg: 60,
      pitchDeg: 2,
    });
    ac.flightPathDeg = -8;
    const world = createSimWorld({
      aircraft: ac,
      groundElevMslM: 30,
      groundEnabled: true,
    });
    setControls(world, { throttle: 0.12, pitch: 0.15 });
    let leftGround = false;
    let sawGround = false;
    let bouncePeakFt = 0;
    for (let i = 0; i < 40; i++) {
      stepSim(world, 0.02);
      if (world.aircraft.onGround) sawGround = true;
      if (sawGround && !world.aircraft.onGround) {
        leftGround = true;
        bouncePeakFt = Math.max(bouncePeakFt, world.aircraft.altMslFt);
      }
    }
    expect(sawGround).toBe(true);
    expect(leftGround).toBe(true);
    expect(bouncePeakFt).toBeGreaterThan(104);
  });

  it("a flare at landing speed stays on the runway instead of bouncing off", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 68,
        headingTrueDeg: 60,
        pitchDeg: 6,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    setControls(world, { throttle: 0.18, pitch: 0.55 });
    runSeconds(world, 2);
    expect(world.aircraft.onGround).toBe(true);
    expect(world.aircraft.altMslFt).toBeLessThan(105);
  });

  it("a crabbed touchdown yaws toward the ground track instead of running off sideways", () => {
    const ac = createInitialAircraft({
      altMslFt: 99.4,
      iasKts: 70,
      headingTrueDeg: 48,
      xM: 0,
      zM: 0,
    });
    const tas = 70 * 0.514444;
    const track = (60 * Math.PI) / 180;
    ac.velocity = { x: Math.sin(track) * tas, y: -1, z: Math.cos(track) * tas };
    const world = createSimWorld({
      aircraft: ac,
      groundElevMslM: 30,
      groundEnabled: true,
      wind: { fromDegTrue: 330, speedKts: 12, gustKts: 0 },
    });
    setControls(world, { throttle: 0.15, pitch: 0.2 });
    const hdg0 = world.aircraft.headingTrueDeg;
    for (let i = 0; i < 8; i++) stepSim(world, 0.02);
    expect(world.aircraft.onGround).toBe(true);
    // No one-frame snap — heading only eases a few degrees.
    expect(Math.abs(world.aircraft.headingTrueDeg - hdg0)).toBeLessThan(4);
    runSeconds(world, 2);
    expect(world.aircraft.headingTrueDeg).toBeGreaterThan(hdg0 + 2);
    expect(world.aircraft.headingTrueDeg).toBeLessThan(66);
    const lat = enuAlongRight(world.aircraft.position.x, world.aircraft.position.z, 60).rightM;
    expect(Math.abs(lat)).toBeLessThan(18);
  });

  it("airborne rudder yaws with inertia instead of snapping heading", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 95, headingTrueDeg: 0 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.65, yaw: 1 });
    for (let i = 0; i < 8; i++) stepSim(world, 0.02);
    const early = world.aircraft.headingTrueDeg;
    expect(early).toBeGreaterThan(0.05);
    expect(early).toBeLessThan(3);
    expect(world.aircraft.sideslipDeg).toBeLessThan(-0.25);
    expect(world.aircraft.headingTrueDeg).toBeGreaterThan(world.aircraft.trackDeg + 0.15);
    runSeconds(world, 1.5);
    const held = world.aircraft.headingTrueDeg;
    expect(held).toBeGreaterThan(early + 2);
    expect(held).toBeLessThan(25);
    const trackHeld = world.aircraft.trackDeg;
    expect(Math.abs(wrapDeg180(trackHeld))).toBeLessThan(6);
    setControls(world, { throttle: 0.65, yaw: 0 });
    runSeconds(world, 1.2);
    expect(Math.abs(world.aircraft.sideslipDeg)).toBeLessThan(8);
  });

  it("a right bank without rudder puts the ball right; E brings it back", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 95, headingTrueDeg: 0, bankDeg: 30 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.7, roll: 0, yaw: 0 });
    runSeconds(world, 1.2);
    expect(world.aircraft.bankDeg).toBeGreaterThan(18);
    expect(world.aircraft.sideslipDeg).toBeGreaterThan(3);
    const ballOut = world.aircraft.sideslipDeg;
    setControls(world, { throttle: 0.7, yaw: 0.85 });
    runSeconds(world, 1.2);
    expect(world.aircraft.sideslipDeg).toBeLessThan(ballOut - 0.4);
  });

  it("an uncoordinated bank sinks more than a coordinated one", () => {
    const slip = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 95, headingTrueDeg: 0, bankDeg: 30 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    const coord = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 95, headingTrueDeg: 0, bankDeg: 30 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    setControls(slip, { throttle: 0.72, yaw: 0 });
    setControls(coord, { throttle: 0.72, yaw: 30 / 28 });
    runSeconds(slip, 6);
    runSeconds(coord, 6);
    expect(Math.abs(slip.aircraft.sideslipDeg)).toBeGreaterThan(Math.abs(coord.aircraft.sideslipDeg) + 1.5);
  });

  it("rudder on the rollout changes heading at landing speed", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({
        onGround: true,
        altMslFt: 99,
        iasKts: 50,
        headingTrueDeg: 60,
      }),
      groundElevMslM: 30,
      groundEnabled: true,
    });
    world.aircraft.groundTrackDeg = 60;
    setControls(world, { throttle: 0.12, yaw: 1 });
    runSeconds(world, 1);
    expect(world.aircraft.headingTrueDeg).toBeGreaterThan(68);
    expect(world.aircraft.groundTrackDeg ?? 0).toBeGreaterThan(68);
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
    setControls(world, { throttle: 0, pitch: -0.4 });
    runSeconds(world, 2.5);
    setControls(world, { throttle: 0, pitch: 0 });
    runSeconds(world, 8);
    expect(world.aircraft.vsFpm).toBeLessThan(-400);
    expect(world.aircraft.vsFpm).toBeGreaterThan(-1800);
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

  it("bank attitude holds after the stick is released", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 95, headingTrueDeg: 0 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.65, roll: 0.8 });
    runSeconds(world, 2);
    const held = world.aircraft.bankDeg;
    expect(held).toBeGreaterThan(12);
    setControls(world, { throttle: 0.65, roll: 0 });
    runSeconds(world, 3);
    expect(world.aircraft.bankDeg).toBeGreaterThan(held - 4);
    expect(world.aircraft.bankDeg).toBeLessThan(held + 4);
  });

  it("pitch attitude holds after the stick is released", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 95, headingTrueDeg: 0 }),
      stabilityAssist: 0,
      groundEnabled: false,
    });
    setControls(world, { throttle: 0.65, pitch: 0.8 });
    runSeconds(world, 2);
    const held = world.aircraft.pitchDeg;
    expect(held).toBeGreaterThan(8);
    setControls(world, { throttle: 0.65, pitch: 0 });
    runSeconds(world, 3);
    expect(world.aircraft.pitchDeg).toBeGreaterThan(held - 3);
    expect(world.aircraft.pitchDeg).toBeLessThan(held + 3);
  });

  it("on the ground, wind does not slide the aircraft sideways", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ onGround: true, altMslFt: 99, iasKts: 0, headingTrueDeg: 60 }),
      groundElevMslM: 30,
      groundEnabled: true,
      wind: { fromDegTrue: 330, speedKts: 20, gustKts: 0 },
    });
    setControls(world, { throttle: 0, brakes: 1 });
    const x0 = world.aircraft.position.x;
    const z0 = world.aircraft.position.z;
    runSeconds(world, 4);
    expect(world.aircraft.onGround).toBe(true);
    expect(world.aircraft.iasKts).toBeLessThan(1);
    expect(Math.hypot(world.aircraft.position.x - x0, world.aircraft.position.z - z0)).toBeLessThan(2);
  });

  it("easy practice auto-coordinates so a bank without rudder keeps the ball in", () => {
    const world = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2500, iasKts: 95, headingTrueDeg: 0, bankDeg: 30 }),
      stabilityAssist: 0,
      groundEnabled: false,
      practiceLevel: "easy",
    });
    setControls(world, { throttle: 0.7, yaw: 0 });
    runSeconds(world, 1.5);
    expect(Math.abs(world.aircraft.sideslipDeg)).toBeLessThan(1);
    expect(Math.abs(world.aircraft.headingTrueDeg - world.aircraft.trackDeg)).toBeLessThan(1);
  });

  it("landing flaps add drag so the same nose-down attitude is slower", () => {
    const clean = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2000, iasKts: 80, headingTrueDeg: 0, pitchDeg: -4 }),
      groundEnabled: false,
    });
    const flapped = createSimWorld({
      aircraft: createInitialAircraft({ altMslFt: 2000, iasKts: 80, headingTrueDeg: 0, pitchDeg: -4 }),
      groundEnabled: false,
    });
    setControls(clean, { throttle: 0.15, flaps: 0 });
    setControls(flapped, { throttle: 0.15, flaps: 2 / 3 });
    runSeconds(clean, 8);
    runSeconds(flapped, 8);
    expect(flapped.aircraft.iasKts).toBeLessThan(clean.aircraft.iasKts - 3);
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
