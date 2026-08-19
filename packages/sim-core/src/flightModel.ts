/**
 * Mid-fidelity teaching flight model for a 172-class trainer.
 * Point-mass energy model: pitch sets attitude / angle of attack, gravity
 * exchanges speed for height, thrust vs drag sets whether you can sustain it.
 * Not certification physics — tuned so control → attitude → performance is correct.
 */
import { AIRCRAFT, SIM_DT } from "@fls/config";
import { densityAtAltitudeFt } from "./atmosphere.js";
import {
  DEG2RAD,
  FT_TO_M,
  KTS_TO_MPS,
  M_TO_FT,
  MPS_TO_KTS,
  RAD2DEG,
  clamp,
  quatFromYawPitchRoll,
  vec3,
  wrapDeg180,
  wrapDeg360,
} from "./math.js";
import type { AircraftState, ControlInput, SimConfig, SimWorld } from "./types.js";
import { defaultSimConfig, zeroControls } from "./types.js";

const VS1 = AIRCRAFT.vs1Kias;
const MASS_KG = 1020;
const WING_AREA_M2 = AIRCRAFT.wingAreaM2;
const G = 9.80665;
const RHO_SL = 1.225;
/** Lift coefficient at zero alpha (wing incidence / level-cruise trim). */
const CL0 = 0.422;
const CLA_PER_DEG = 0.065;
const CL_MAX_CLEAN = 1.5;
const CL_MAX_FLAP = 0.48;
const CD0 = 0.036;
const K_INDUCED = 0.055;
const FLAP_CD = 0.07;
const THRUST_STATIC_N = 3100;
const THRUST_PER_MPS = 29;
/** Airborne idle is not engine-off — a 172 still makes residual thrust at idle. */
const IDLE_THRUST_FRAC = 0.1;
const PITCH_CMD_RATE = 8;
const BANK_CMD_RATE = 16;
const PITCH_STICK_DEADBAND = 0.08;
const ROLL_STICK_DEADBAND = 0.08;
const PITCH_LIMIT = 40;
const BANK_LIMIT = 75;

export function createInitialAircraft(options?: {
  altMslFt?: number;
  headingTrueDeg?: number;
  iasKts?: number;
  onGround?: boolean;
  xM?: number;
  zM?: number;
  bankDeg?: number;
  pitchDeg?: number;
}): AircraftState {
  const onGround = options?.onGround ?? false;
  const altMslFt = options?.altMslFt ?? (onGround ? 99 : 2000);
  const headingTrueDeg = options?.headingTrueDeg ?? 60;
  const iasKts = options?.iasKts ?? (onGround ? 0 : 90);
  const bankDeg = options?.bankDeg ?? 0;
  const pitchDeg = options?.pitchDeg ?? 0;
  const headingRad = headingTrueDeg * DEG2RAD;
  const y = altMslFt * FT_TO_M;
  const sigma = Math.max(densityAtAltitudeFt(altMslFt) / RHO_SL, 0.35);
  const tasMps = (iasKts * KTS_TO_MPS) / Math.sqrt(sigma);
  const orientation = quatFromYawPitchRoll(headingRad, pitchDeg * DEG2RAD, bankDeg * DEG2RAD);

  return {
    position: vec3(options?.xM ?? 0, y, options?.zM ?? 0),
    orientation,
    velocity: {
      x: Math.sin(headingRad) * tasMps,
      y: 0,
      z: Math.cos(headingRad) * tasMps,
    },
    angularRate: vec3(),
    rpm: onGround ? 0 : 2200,
    fuelFraction: 0.75,
    onGround,
    justContacted: false,
    contactSinkFpm: undefined,
    pendingHopFt: undefined,
    groundTrackDeg: undefined,
    stallWarning: false,
    alphaRad: 0.04,
    iasKts,
    altMslFt,
    headingTrueDeg,
    trackDeg: headingTrueDeg,
    vsFpm: 0,
    bankDeg,
    bankTrimDeg: bankDeg,
    pitchDeg,
    pitchTrimDeg: pitchDeg,
    flightPathDeg: 0,
    sideslipDeg: 0,
  };
}

export function createSimWorld(overrides?: Partial<SimConfig> & { aircraft?: AircraftState }): SimWorld {
  const base = defaultSimConfig();
  return {
    timeS: 0,
    aircraft: overrides?.aircraft ?? createInitialAircraft({ altMslFt: 2000, iasKts: 90, headingTrueDeg: 60 }),
    controls: zeroControls(),
    config: {
      stabilityAssist: overrides?.stabilityAssist ?? base.stabilityAssist,
      wind: overrides?.wind ?? base.wind,
      groundElevMslM: overrides?.groundElevMslM ?? base.groundElevMslM,
      groundEnabled: overrides?.groundEnabled ?? base.groundEnabled,
      practiceLevel: overrides?.practiceLevel ?? base.practiceLevel,
    },
  };
}

export function setControls(world: SimWorld, controls: Partial<ControlInput>): void {
  world.controls = {
    ...world.controls,
    ...controls,
    pitch: clamp(controls.pitch ?? world.controls.pitch, -1, 1),
    roll: clamp(controls.roll ?? world.controls.roll, -1, 1),
    yaw: clamp(controls.yaw ?? world.controls.yaw, -1, 1),
    throttle: clamp(controls.throttle ?? world.controls.throttle, 0, 1),
    flaps: clamp(controls.flaps ?? world.controls.flaps, 0, 1),
    brakes: clamp(controls.brakes ?? world.controls.brakes, 0, 1),
  };
}

/**
 * Teaching dynamics:
 * - Stick commands pitch/bank rates (speed-dependent feel + assist damping)
 * - Alpha = pitch − flight-path angle; lift from a simple polar
 * - Along-track accel: (thrust − drag)/m − g sin(γ)  → pitch up bleeds speed
 * - Flight path follows excess lift; VS = TAS · sin(γ)
 * - Coordinated turn from bank; flaps add lift and drag
 */
export function stepSim(world: SimWorld, dt = SIM_DT): void {
  const ac = world.aircraft;
  const c = world.controls;
  const assist = clamp(world.config.stabilityAssist, 0, 1);
  const dtClamped = clamp(dt, 0, 0.05);

  let pitchDeg = ac.pitchDeg;
  let bankDeg = ac.bankDeg;
  let heading = ac.headingTrueDeg;
  let alt = ac.altMslFt;
  let gammaDeg = ac.flightPathDeg;
  let onGround = ac.onGround;

  const rho = densityAtAltitudeFt(alt);
  const sigma = clamp(rho / RHO_SL, 0.35, 1.15);
  let tasMps = Math.max(0, (ac.iasKts * KTS_TO_MPS) / Math.sqrt(sigma));

  const qFeel = clamp(ac.iasKts / 72, onGround ? 0.55 : 0.32, 1.12);
  let pitchTrim = ac.pitchTrimDeg;
  let pitchRate = 0;
  if (Math.abs(c.pitch) > PITCH_STICK_DEADBAND) {
    pitchRate = c.pitch * PITCH_CMD_RATE * qFeel;
    pitchDeg = clamp(pitchDeg + pitchRate * dtClamped, -PITCH_LIMIT, PITCH_LIMIT);
    const follow = 1 - Math.exp(-5.5 * dtClamped);
    pitchTrim = pitchTrim + (pitchDeg - pitchTrim) * follow;
  } else {
    const hold = 1.4 + assist * 1.6;
    pitchRate = (pitchTrim - pitchDeg) * hold;
    pitchDeg = clamp(pitchDeg + pitchRate * dtClamped, -PITCH_LIMIT, PITCH_LIMIT);
  }
  let bankTrim = ac.bankTrimDeg;
  let bankRate = 0;
  if (Math.abs(c.roll) > ROLL_STICK_DEADBAND) {
    bankRate = c.roll * BANK_CMD_RATE * qFeel;
    bankDeg = clamp(bankDeg + bankRate * dtClamped, -BANK_LIMIT, BANK_LIMIT);
    const follow = 1 - Math.exp(-5.5 * dtClamped);
    bankTrim = bankTrim + (bankDeg - bankTrim) * follow;
  } else {
    const hold = 1.4 + assist * 1.6;
    bankRate = (bankTrim - bankDeg) * hold;
    bankDeg = clamp(bankDeg + bankRate * dtClamped, -BANK_LIMIT, BANK_LIMIT);
  }

  const gust = world.config.wind.gustKts;
  if (gust > 0 && !onGround) {
    pitchDeg = clamp(pitchDeg + Math.sin(world.timeS * 2.15) * gust * 0.35 * dtClamped, -PITCH_LIMIT, PITCH_LIMIT);
    bankDeg = clamp(bankDeg + Math.sin(world.timeS * 1.37 + 0.8) * gust * 0.45 * dtClamped, -BANK_LIMIT, BANK_LIMIT);
  }

  // Bank turns the *path* (track). Rudder yaws the *nose* (heading).
  // Slip ball = track − heading: +right means the nose is left of the path → press E.
  let trackDeg = ac.trackDeg ?? heading;
  const tasForTurn = Math.max(tasMps, 8);
  const coordTurnDeg = (Math.tan(bankDeg * DEG2RAD) * G) / tasForTurn * RAD2DEG;
  if (!onGround) {
    trackDeg = wrapDeg360(trackDeg + coordTurnDeg * dtClamped);
    if (world.config.practiceLevel === "easy") {
      heading = trackDeg;
    } else {
      heading = wrapDeg360(
        heading + (c.yaw * 3.6 + coordTurnDeg * 0.3) * (1 - assist * 0.2) * dtClamped,
      );
      heading = wrapDeg360(heading + wrapDeg180(trackDeg - heading) * 0.52 * dtClamped);
    }
  } else {
    trackDeg = heading;
  }
  const slipDeg = onGround ? 0 : clamp(wrapDeg180(trackDeg - heading), -14, 14);
  const slipPen = 1 - 0.2 * (slipDeg / 10) * (slipDeg / 10);

  const bankRad = bankDeg * DEG2RAD;
  const gammaRad = gammaDeg * DEG2RAD;
  const alphaDeg = pitchDeg - gammaDeg;
  const clMax = CL_MAX_CLEAN + c.flaps * CL_MAX_FLAP;
  let cl = CL0 + CLA_PER_DEG * alphaDeg + c.flaps * 0.55;
  const stalled = !onGround && cl > clMax * 0.98;
  const nearStall = !onGround && (cl > clMax * 0.82 || (ac.iasKts < VS1 * 1.18 && alphaDeg > 9));
  if (cl > clMax) {
    const extra = cl - clMax;
    cl = clMax * (1 - extra * 0.35) - extra * 0.15;
  }
  cl = clamp(cl, -0.8, clMax);

  const qBar = 0.5 * rho * tasMps * tasMps;
  const liftN = qBar * WING_AREA_M2 * cl;
  const cd = CD0 + K_INDUCED * cl * cl + c.flaps * FLAP_CD + (stalled ? 0.06 : 0);
  const dragN = qBar * WING_AREA_M2 * cd + (onGround ? 0 : 40) + (onGround ? 0 : 70 * (1 - slipPen));
  const powerLever = onGround ? c.throttle : IDLE_THRUST_FRAC + c.throttle * (1 - IDLE_THRUST_FRAC);
  const thrustN = Math.max(0, powerLever * (THRUST_STATIC_N - THRUST_PER_MPS * tasMps));

  let vsFpm = tasMps * Math.sin(gammaRad) * M_TO_FT * 60;

  if (!onGround) {
    const accel = (thrustN - dragN) / MASS_KG - G * Math.sin(gammaRad);
    tasMps = clamp(tasMps + accel * dtClamped, 0, 95);

    const vSafe = Math.max(tasMps, 9);
    const liftVert = liftN * Math.cos(bankRad) * slipPen;
    const gammaDot = (liftVert - MASS_KG * G * Math.cos(gammaRad)) / (MASS_KG * vSafe);
    gammaDeg = clamp(gammaDeg + gammaDot * RAD2DEG * dtClamped, -50, 50);

    if (stalled && c.pitch > -0.15) {
      pitchDeg = clamp(pitchDeg - 22 * dtClamped, -PITCH_LIMIT, PITCH_LIMIT);
      pitchTrim = Math.min(pitchTrim, pitchDeg);
    }

    vsFpm = tasMps * Math.sin(gammaDeg * DEG2RAD) * M_TO_FT * 60;
    // Uncoordinated: extra sink you can feel — feet on the floor in a bank costs height.
    if (Math.abs(slipDeg) > 3) {
      const extraFpm = ((slipDeg * slipDeg) - 9) * 4.2;
      vsFpm -= extraFpm;
      alt -= (extraFpm / 60) * dtClamped;
    }
    alt += (vsFpm / 60) * dtClamped;
  }

  const ias = clamp(tasMps * Math.sqrt(sigma) * MPS_TO_KTS, 0, 180);

  const turnRateDeg = coordTurnDeg;

  const groundFt = world.config.groundElevMslM * M_TO_FT;
  const arriving = !ac.onGround && world.config.groundEnabled && alt <= groundFt + 1.5;
  const inboundSinkFpm = arriving ? Math.max(0, -vsFpm) : 0;
  const queuedHopFt = ac.pendingHopFt ?? 0;
  ac.justContacted = false;
  if (world.config.groundEnabled && alt <= groundFt + 1.5) {
    alt = groundFt;
    onGround = true;
    gammaDeg = 0;
    vsFpm = Math.max(0, vsFpm);
    if (ias < 55) {
      pitchDeg *= 0.82;
      pitchTrim *= 0.82;
      if (ias < 32) {
        pitchDeg = 0;
        pitchTrim = 0;
      }
      bankDeg *= 0.88;
      bankTrim *= 0.88;
    }
    const rollResist = 1.5 + ias * 0.02 + c.brakes * 22 + (arriving ? 5 : 0);
    const thrustKtS = c.throttle * 6.2;
    tasMps = Math.max(0, tasMps + (thrustKtS - rollResist) * KTS_TO_MPS * dtClamped);
    if (c.brakes > 0.4) tasMps = Math.max(0, tasMps - 10 * KTS_TO_MPS * dtClamped);
    if (tasMps * MPS_TO_KTS < 8 && (c.throttle < 0.18 || c.brakes > 0.4)) tasMps = 0;
    // Rudder steers the rollout path, not just the nose. Authority stays useful
    // at landing speed (the old 0.22 factor made E feel dead above 25 kt).
    const yawAuth = ias < 25 ? 1 : ias < 55 ? 0.75 : 0.5;
    const yawRate = c.yaw * 44 * yawAuth;
    heading = wrapDeg360(heading + yawRate * dtClamped);
    let trackDeg = ac.groundTrackDeg;
    if (arriving) {
      const trkSpd = Math.hypot(ac.velocity.x, ac.velocity.z);
      trackDeg = trkSpd > 4 ? wrapDeg360(Math.atan2(ac.velocity.x, ac.velocity.z) * RAD2DEG) : heading;
    }
    if (trackDeg != null && ias > 10) {
      trackDeg = wrapDeg360(trackDeg + yawRate * dtClamped);
      if (Math.abs(c.yaw) < 0.18) {
        let align = trackDeg - heading;
        if (align > 180) align -= 360;
        if (align < -180) align += 360;
        heading = wrapDeg360(heading + clamp(align, -6 * dtClamped, 6 * dtClamped));
      }
    } else {
      trackDeg = undefined;
    }
    ac.groundTrackDeg = trackDeg;

    // Firm arrivals at flying speed bounce on the next step so contact is visible
    // and the lesson can score it. Gentle landings and hard crashes stay down.
    const liftOffIas = tasMps * Math.sqrt(sigma) * MPS_TO_KTS;
    if (arriving) {
      ac.justContacted = true;
      ac.contactSinkFpm = inboundSinkFpm;
      if (inboundSinkFpm > 380 && inboundSinkFpm < 1200 && liftOffIas > 50 && c.throttle < 0.7) {
        ac.pendingHopFt = clamp((inboundSinkFpm - 250) / 28, 6, 22);
      } else {
        ac.pendingHopFt = undefined;
      }
    } else if (queuedHopFt > 0) {
      onGround = false;
      ac.pendingHopFt = undefined;
      ac.groundTrackDeg = undefined;
      alt = groundFt + queuedHopFt;
      gammaDeg = clamp(queuedHopFt * 0.35, 3, 9);
      vsFpm = queuedHopFt * 22;
      pitchDeg = Math.max(pitchDeg, 5);
    }
    // High power on the roll yaws left a little — needs a touch of right rudder (E).
    if (
      world.config.practiceLevel !== "easy" &&
      onGround &&
      !arriving &&
      c.throttle > 0.55 &&
      ias > 12 &&
      ias < 58
    ) {
      heading = wrapDeg360(heading - c.throttle * 2.4 * dtClamped);
    }
    const takingOff = onGround && !arriving && liftOffIas > 55 && c.pitch > 0.22 && c.throttle > 0.5;
    if (takingOff) {
      onGround = false;
      ac.pendingHopFt = undefined;
      ac.groundTrackDeg = undefined;
      alt = groundFt + 2;
      gammaDeg = Math.max(1.5, pitchDeg * 0.35);
    }
  } else if (!world.config.groundEnabled || alt > groundFt + 1.5) {
    onGround = false;
    ac.pendingHopFt = undefined;
    ac.groundTrackDeg = undefined;
  }

  const iasOut = onGround
    ? clamp(tasMps * Math.sqrt(sigma) * MPS_TO_KTS, 0, 180)
    : ias;

  const pathHdg = onGround && ac.groundTrackDeg != null ? ac.groundTrackDeg : trackDeg;
  const pathRad = pathHdg * DEG2RAD;
  const hdgRad = heading * DEG2RAD;
  const windKts = world.config.wind.speedKts;
  const windTo = (world.config.wind.fromDegTrue + 180) * DEG2RAD;
  const windX = Math.sin(windTo) * windKts * KTS_TO_MPS;
  const windZ = Math.cos(windTo) * windKts * KTS_TO_MPS;
  const airVx = Math.sin(pathRad) * tasMps;
  const airVz = Math.cos(pathRad) * tasMps;
  const vy = tasMps * Math.sin(gammaDeg * DEG2RAD);
  // Airborne: heading + wind. Rollout: along the captured track, not a snapped heading.
  const vx = airVx + (onGround ? 0 : windX);
  const vz = airVz + (onGround ? 0 : windZ);

  ac.position.x += vx * dtClamped;
  ac.position.y = alt * FT_TO_M;
  ac.position.z += vz * dtClamped;
  ac.velocity = { x: vx, y: vy, z: vz };
  ac.orientation = quatFromYawPitchRoll(hdgRad, pitchDeg * DEG2RAD, bankDeg * DEG2RAD);
  ac.angularRate = {
    x: bankRate * DEG2RAD,
    y: pitchRate * DEG2RAD,
    z: turnRateDeg * DEG2RAD,
  };
  ac.rpm = onGround && iasOut < 1 && c.throttle < 0.05 ? 0 : 700 + c.throttle * (AIRCRAFT.maxRpm - 700);
  ac.fuelFraction = clamp(ac.fuelFraction - c.throttle * 0.000002 * dtClamped, 0, 1);
  ac.onGround = onGround;
  ac.stallWarning = nearStall || stalled;
  ac.alphaRad = alphaDeg * DEG2RAD;
  ac.iasKts = iasOut;
  ac.altMslFt = alt;
  ac.headingTrueDeg = heading;
  ac.trackDeg = onGround ? heading : trackDeg;
  ac.vsFpm = vsFpm;
  ac.bankDeg = bankDeg;
  ac.bankTrimDeg = bankTrim;
  ac.pitchDeg = pitchDeg;
  ac.pitchTrimDeg = pitchTrim;
  ac.flightPathDeg = gammaDeg;
  ac.sideslipDeg = onGround ? 0 : slipDeg;

  world.timeS += dtClamped;
}

export function runSeconds(world: SimWorld, seconds: number, controls?: Partial<ControlInput>): void {
  if (controls) setControls(world, controls);
  const steps = Math.round(seconds / SIM_DT);
  for (let i = 0; i < steps; i++) stepSim(world);
}
