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
const CL_MAX_FLAP = 0.38;
const CD0 = 0.036;
const K_INDUCED = 0.055;
const FLAP_CD = 0.045;
const THRUST_STATIC_N = 3100;
const THRUST_PER_MPS = 29;
/** Airborne idle is not engine-off — a 172 still makes residual thrust at idle. */
const IDLE_THRUST_FRAC = 0.1;
const PITCH_CMD_RATE = 18;
const BANK_CMD_RATE = 46;
const PITCH_LIMIT = 40;
const BANK_LIMIT = 75;

export function createInitialAircraft(options?: {
  altMslFt?: number;
  headingTrueDeg?: number;
  iasKts?: number;
  onGround?: boolean;
  xM?: number;
  zM?: number;
}): AircraftState {
  const onGround = options?.onGround ?? false;
  const altMslFt = options?.altMslFt ?? (onGround ? 99 : 2000);
  const headingTrueDeg = options?.headingTrueDeg ?? 60;
  const iasKts = options?.iasKts ?? (onGround ? 0 : 90);
  const headingRad = headingTrueDeg * DEG2RAD;
  const y = altMslFt * FT_TO_M;
  const sigma = Math.max(densityAtAltitudeFt(altMslFt) / RHO_SL, 0.35);
  const tasMps = (iasKts * KTS_TO_MPS) / Math.sqrt(sigma);
  const orientation = quatFromYawPitchRoll(headingRad, 0, 0);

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
    stallWarning: false,
    alphaRad: 0.04,
    iasKts,
    altMslFt,
    headingTrueDeg,
    vsFpm: 0,
    bankDeg: 0,
    pitchDeg: 0,
    flightPathDeg: 0,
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
  const pitchRate = c.pitch * PITCH_CMD_RATE * qFeel - pitchDeg * (0.42 + assist * 1.15);
  const bankRate = c.roll * BANK_CMD_RATE * qFeel - bankDeg * (0.45 + assist * 1.35);
  pitchDeg = clamp(pitchDeg + pitchRate * dtClamped, -PITCH_LIMIT, PITCH_LIMIT);
  bankDeg = clamp(bankDeg + bankRate * dtClamped, -BANK_LIMIT, BANK_LIMIT);

  const gust = world.config.wind.gustKts;
  if (gust > 0 && !onGround) {
    pitchDeg = clamp(pitchDeg + Math.sin(world.timeS * 2.15) * gust * 0.35 * dtClamped, -PITCH_LIMIT, PITCH_LIMIT);
    bankDeg = clamp(bankDeg + Math.sin(world.timeS * 1.37 + 0.8) * gust * 0.45 * dtClamped, -BANK_LIMIT, BANK_LIMIT);
  }

  const bankRad = bankDeg * DEG2RAD;
  const gammaRad = gammaDeg * DEG2RAD;
  const alphaDeg = pitchDeg - gammaDeg;
  const clMax = CL_MAX_CLEAN + c.flaps * CL_MAX_FLAP;
  let cl = CL0 + CLA_PER_DEG * alphaDeg + c.flaps * 0.42;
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
  const dragN = qBar * WING_AREA_M2 * cd + (onGround ? 0 : 40);
  const powerLever = onGround ? c.throttle : IDLE_THRUST_FRAC + c.throttle * (1 - IDLE_THRUST_FRAC);
  const thrustN = Math.max(0, powerLever * (THRUST_STATIC_N - THRUST_PER_MPS * tasMps));

  let vsFpm = tasMps * Math.sin(gammaRad) * M_TO_FT * 60;

  if (!onGround) {
    const accel = (thrustN - dragN) / MASS_KG - G * Math.sin(gammaRad);
    tasMps = clamp(tasMps + accel * dtClamped, 0, 95);

    const vSafe = Math.max(tasMps, 9);
    const liftVert = liftN * Math.cos(bankRad);
    const gammaDot = (liftVert - MASS_KG * G * Math.cos(gammaRad)) / (MASS_KG * vSafe);
    gammaDeg = clamp(gammaDeg + gammaDot * RAD2DEG * dtClamped, -50, 50);

    if (stalled && c.pitch > -0.15) {
      pitchDeg = clamp(pitchDeg - 22 * dtClamped, -PITCH_LIMIT, PITCH_LIMIT);
    }

    vsFpm = tasMps * Math.sin(gammaDeg * DEG2RAD) * M_TO_FT * 60;
    alt += (vsFpm / 60) * dtClamped;
  }

  const ias = clamp(tasMps * Math.sqrt(sigma) * MPS_TO_KTS, 0, 180);

  const tasForTurn = Math.max(tasMps, 8);
  const turnRateDeg =
    (Math.tan(bankRad) * G) / tasForTurn * RAD2DEG + c.yaw * 11 * (1 - assist * 0.5);
  if (!onGround) {
    heading = wrapDeg360(heading + turnRateDeg * dtClamped);
  }

  const groundFt = world.config.groundElevMslM * M_TO_FT;
  if (world.config.groundEnabled && alt <= groundFt + 1.5) {
    alt = groundFt;
    onGround = true;
    gammaDeg = 0;
    vsFpm = Math.max(0, vsFpm);
    if (ias < 48) {
      pitchDeg *= 0.7;
      if (ias < 30) pitchDeg = 0;
      bankDeg *= 0.88;
    }
    const rollResist = 1.4 + ias * 0.018 + c.brakes * 11;
    const thrustKtS = c.throttle * 6.2;
    tasMps = Math.max(0, tasMps + (thrustKtS - rollResist) * KTS_TO_MPS * dtClamped);
    if (tasMps * MPS_TO_KTS < 4 && c.throttle < 0.18) tasMps = 0;
    heading = wrapDeg360(heading + c.yaw * 38 * dtClamped * (ias < 25 ? 1 : 0.22));

    const liftOffIas = tasMps * Math.sqrt(sigma) * MPS_TO_KTS;
    const rotate = liftOffIas > 52 && (c.pitch > 0.22 || liftN > MASS_KG * G * 0.98);
    if (rotate && liftOffIas > 52) {
      onGround = false;
      alt = groundFt + 2;
      gammaDeg = Math.max(1.5, pitchDeg * 0.35);
    }
  } else if (!world.config.groundEnabled || alt > groundFt + 1.5) {
    onGround = false;
  }

  const iasOut = onGround
    ? clamp(tasMps * Math.sqrt(sigma) * MPS_TO_KTS, 0, 180)
    : ias;

  const hdgRad = heading * DEG2RAD;
  const windKts = world.config.wind.speedKts;
  const windTo = (world.config.wind.fromDegTrue + 180) * DEG2RAD;
  const windX = Math.sin(windTo) * windKts * KTS_TO_MPS;
  const windZ = Math.cos(windTo) * windKts * KTS_TO_MPS;
  const airVx = Math.sin(hdgRad) * tasMps;
  const airVz = Math.cos(hdgRad) * tasMps;
  const vy = tasMps * Math.sin(gammaDeg * DEG2RAD);
  const vx = airVx + windX;
  const vz = airVz + windZ;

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
  ac.vsFpm = vsFpm;
  ac.bankDeg = bankDeg;
  ac.pitchDeg = pitchDeg;
  ac.flightPathDeg = gammaDeg;

  world.timeS += dtClamped;
}

export function runSeconds(world: SimWorld, seconds: number, controls?: Partial<ControlInput>): void {
  if (controls) setControls(world, controls);
  const steps = Math.round(seconds / SIM_DT);
  for (let i = 0; i < steps; i++) stepSim(world);
}
