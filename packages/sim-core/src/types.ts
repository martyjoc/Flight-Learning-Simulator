import type { Quat, Vec3 } from "./math.js";

/** Pilot / lesson control inputs, each typically in [-1, 1] or [0, 1]. */
export interface ControlInput {
  /** Pitch: positive = nose up (aft stick). */
  pitch: number;
  /** Roll: positive = right wing down. */
  roll: number;
  /** Yaw: positive = right rudder. */
  yaw: number;
  /** Throttle 0..1 */
  throttle: number;
  /** Flaps 0..1 (0 = up, 1 = full) */
  flaps: number;
  /** Brakes 0..1 */
  brakes: number;
}

export const zeroControls = (): ControlInput => ({
  pitch: 0,
  roll: 0,
  yaw: 0,
  throttle: 0,
  flaps: 0,
  brakes: 0,
});

export interface WindState {
  /** From-direction true degrees (meteorological). */
  fromDegTrue: number;
  speedKts: number;
  gustKts: number;
}

export type PracticeLevel = "easy" | "medium" | "advanced";

export interface SimConfig {
  /** Rate damping assist 0..1 (teaching aid). */
  stabilityAssist: number;
  wind: WindState;
  /** Ground elevation MSL meters under aircraft (flat world for Phase 0). */
  groundElevMslM: number;
  /** Enable simple ground contact. */
  groundEnabled: boolean;
  /** easy = auto-coordinate, no flap/yaw requirements. Tests default advanced. */
  practiceLevel: PracticeLevel;
}

export const defaultSimConfig = (): SimConfig => ({
  stabilityAssist: 0.25,
  wind: { fromDegTrue: 0, speedKts: 0, gustKts: 0 },
  groundElevMslM: 30, // ~99 ft
  groundEnabled: true,
  practiceLevel: "advanced",
});

export interface AircraftState {
  /** Position ENU meters relative to YPJT ARP. y = up. */
  position: Vec3;
  /** Orientation quaternion. */
  orientation: Quat;
  /** World-frame velocity m/s. */
  velocity: Vec3;
  /** Body angular rates rad/s (p, q, r approx mapped to body axes). */
  angularRate: Vec3;
  /** Engine RPM */
  rpm: number;
  /** Fuel quantity fraction 0..1 */
  fuelFraction: number;
  onGround: boolean;
  /** True for the step the wheels first meet the ground (even if a bounce is queued). */
  justContacted?: boolean;
  /** Sink at the last arrival, fpm, positive down. */
  contactSinkFpm?: number;
  /** Bounce height (ft AGL) to apply on the next ground step after a firm arrival. */
  pendingHopFt?: number;
  /** Rollout path (deg true). Set on touchdown from the airborne track; not a snap of heading. */
  groundTrackDeg?: number;
  stallWarning: boolean;
  /** Angle of attack rad */
  alphaRad: number;
  /** Indicated airspeed kts (approx = TAS at SL for Phase 0) */
  iasKts: number;
  /** Altitude MSL feet */
  altMslFt: number;
  /** Heading true degrees — where the nose points. */
  headingTrueDeg: number;
  /** Track true degrees — where the aeroplane is going. Bank turns this. */
  trackDeg: number;
  /** Vertical speed fpm */
  vsFpm: number;
  /** Bank degrees (positive right) */
  bankDeg: number;
  /** Hands-off bank (deg). Aileron sets bank; release holds this. */
  bankTrimDeg: number;
  /** Pitch degrees (positive nose up) */
  pitchDeg: number;
  /** Hands-off pitch (deg). Stick sets attitude; release holds this. */
  pitchTrimDeg: number;
  /** Flight-path angle degrees (positive climbing). Used for energy exchange. */
  flightPathDeg: number;
  /** Inclinometer: positive = ball to the right = press E (right rudder). */
  sideslipDeg: number;
}

export interface SimSnapshot {
  timeS: number;
  aircraft: AircraftState;
  controls: ControlInput;
  config: SimConfig;
}

export interface SimWorld {
  timeS: number;
  aircraft: AircraftState;
  controls: ControlInput;
  config: SimConfig;
}
