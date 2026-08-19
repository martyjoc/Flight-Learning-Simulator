export type Vec3 = { x: number; y: number; z: number };

/** Quaternion w,x,y,z */
export type Quat = { w: number; x: number; y: number; z: number };

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
export const KTS_TO_MPS = 0.514444;
export const MPS_TO_KTS = 1 / KTS_TO_MPS;
export const FT_TO_M = 0.3048;
export const M_TO_FT = 1 / FT_TO_M;

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function vec3(x = 0, y = 0, z = 0): Vec3 {
  return { x, y, z };
}

export function vec3Add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function vec3Sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function vec3Scale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

export function vec3Dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function vec3Length(a: Vec3): number {
  return Math.hypot(a.x, a.y, a.z);
}

export function quatIdentity(): Quat {
  return { w: 1, x: 0, y: 0, z: 0 };
}

/** Build quaternion from yaw (heading true, rad), pitch, roll (rad). ENU: yaw about +Y up. */
export function quatFromYawPitchRoll(yaw: number, pitch: number, roll: number): Quat {
  const cy = Math.cos(yaw * 0.5);
  const sy = Math.sin(yaw * 0.5);
  const cp = Math.cos(pitch * 0.5);
  const sp = Math.sin(pitch * 0.5);
  const cr = Math.cos(roll * 0.5);
  const sr = Math.sin(roll * 0.5);
  return {
    w: cr * cp * cy + sr * sp * sy,
    x: sr * cp * cy - cr * sp * sy,
    y: cr * sp * cy + sr * cp * sy,
    z: cr * cp * sy - sr * sp * cy,
  };
}

export function yawPitchRollFromQuat(q: Quat): { yaw: number; pitch: number; roll: number } {
  const sinp = 2 * (q.w * q.y - q.z * q.x);
  const pitch = Math.abs(sinp) >= 1 ? (Math.sign(sinp) * Math.PI) / 2 : Math.asin(sinp);
  const siny_cosp = 2 * (q.w * q.z + q.x * q.y);
  const cosy_cosp = 1 - 2 * (q.y * q.y + q.z * q.z);
  const yaw = Math.atan2(siny_cosp, cosy_cosp);
  const sinr_cosp = 2 * (q.w * q.x + q.y * q.z);
  const cosr_cosp = 1 - 2 * (q.x * q.x + q.y * q.y);
  const roll = Math.atan2(sinr_cosp, cosr_cosp);
  return { yaw, pitch, roll };
}

/** Forward vector in world ENU from body orientation (body +Z forward). */
export function forwardFromQuat(q: Quat): Vec3 {
  return {
    x: 2 * (q.x * q.z + q.w * q.y),
    y: 2 * (q.y * q.z - q.w * q.x),
    z: 1 - 2 * (q.x * q.x + q.y * q.y),
  };
}

export function wrapDeg360(deg: number): number {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

/** Smallest signed angle, −180..180. */
export function wrapDeg180(deg: number): number {
  let d = wrapDeg360(deg);
  if (d > 180) d -= 360;
  return d;
}

/** Along-track and right-of-track (m) for a runway heading in ENU. */
export function enuAlongRight(
  xM: number,
  zM: number,
  headingTrueDeg: number,
): { alongM: number; rightM: number } {
  const th = (headingTrueDeg * Math.PI) / 180;
  return {
    alongM: xM * Math.sin(th) + zM * Math.cos(th),
    rightM: xM * Math.cos(th) - zM * Math.sin(th),
  };
}

/** Inverse of `enuAlongRight` — place a point by runway along / right metres. */
export function enuFromAlongRight(
  alongM: number,
  rightM: number,
  headingTrueDeg: number,
): { x: number; z: number } {
  const th = (headingTrueDeg * Math.PI) / 180;
  return {
    x: alongM * Math.sin(th) + rightM * Math.cos(th),
    z: alongM * Math.cos(th) - rightM * Math.sin(th),
  };
}
