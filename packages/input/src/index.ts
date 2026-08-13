import type { ControlInput } from "@fls/sim-core";
import { zeroControls } from "@fls/sim-core";

/** Hold-rate: 0 → full in about one second. */
const THROTTLE_HOLD_PER_SEC = 1.15;
/** First tap of Shift/Ctrl jumps this much so idle is never "stuck". */
const THROTTLE_NUDGE = 0.12;

function digitThrottle(code: string): number | null {
  if (code === "Digit0" || code === "Numpad0") return 0;
  const m = /^Digit([1-9])$/.exec(code) ?? /^Numpad([1-9])$/.exec(code);
  return m ? Number(m[1]) / 10 : null;
}

/**
 * Keyboard + mouse flight input.
 * W/S pitch, A/D roll, Q/E rudder, Shift/Ctrl throttle, 0–9 set power, F flaps, B brakes.
 */
export class KeyboardMouseInput {
  private keys = new Set<string>();
  private throttle = 0.65;
  private flaps = 0;
  private disposed = false;
  private lastSampleAt = 0;

  private onKeyDown = (e: KeyboardEvent) => {
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }

    if (e.repeat) {
      this.keys.add(e.code);
      return;
    }

    if ((e.code === "ShiftLeft" || e.code === "ShiftRight") && !this.keys.has(e.code)) {
      this.throttle = Math.min(1, this.throttle + THROTTLE_NUDGE);
    }
    if ((e.code === "ControlLeft" || e.code === "ControlRight") && !this.keys.has(e.code)) {
      this.throttle = Math.max(0, this.throttle - THROTTLE_NUDGE);
    }

    const stepped = digitThrottle(e.code);
    if (stepped !== null) this.throttle = stepped;
    if (e.code === "Equal" || e.code === "NumpadAdd") {
      this.throttle = Math.min(1, this.throttle + 0.1);
    }
    if (e.code === "Minus" || e.code === "NumpadSubtract") {
      this.throttle = Math.max(0, this.throttle - 0.1);
    }
    if (e.code === "KeyF") {
      this.flaps = this.flaps >= 0.99 ? 0 : Math.min(1, this.flaps + 1 / 3);
    }

    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  attach(target: Window = window): void {
    target.addEventListener("keydown", this.onKeyDown);
    target.addEventListener("keyup", this.onKeyUp);
  }

  detach(target: Window = window): void {
    if (this.disposed) return;
    target.removeEventListener("keydown", this.onKeyDown);
    target.removeEventListener("keyup", this.onKeyUp);
    this.disposed = true;
  }

  setThrottle(t: number): void {
    this.throttle = Math.max(0, Math.min(1, t));
  }

  sample(): ControlInput {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const dt = this.lastSampleAt === 0 ? 0 : Math.min(0.05, (now - this.lastSampleAt) / 1000);
    this.lastSampleAt = now;

    const pitchUp = this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0;
    const pitchDown = this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0;
    const rollRight = this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0;
    const rollLeft = this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0;
    const yawRight = this.keys.has("KeyE") ? 1 : 0;
    const yawLeft = this.keys.has("KeyQ") ? 1 : 0;

    if (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight")) {
      this.throttle = Math.min(1, this.throttle + THROTTLE_HOLD_PER_SEC * dt);
    }
    if (this.keys.has("ControlLeft") || this.keys.has("ControlRight")) {
      this.throttle = Math.max(0, this.throttle - THROTTLE_HOLD_PER_SEC * dt);
    }

    const brakes = this.keys.has("KeyB") ? 1 : 0;

    return {
      pitch: pitchUp - pitchDown,
      roll: rollRight - rollLeft,
      yaw: yawRight - yawLeft,
      throttle: this.throttle,
      flaps: this.flaps,
      brakes,
    };
  }

  reset(): ControlInput {
    this.keys.clear();
    this.throttle = 0.65;
    this.flaps = 0;
    this.lastSampleAt = 0;
    return zeroControls();
  }
}

export const CONTROL_HELP = [
  "W/S or ↑/↓ — pitch (W nose down, S nose up)",
  "A/D or ←/→ — roll",
  "Q/E — rudder (yaw)",
  "Shift / Ctrl — throttle up / down (a tap jumps ~12%, hold to keep moving)",
  "1–9 set 10–90% power · 0 = idle · + / − nudge 10%",
  "F — cycle flaps",
  "B — brakes (on ground)",
  "Esc — pause",
] as const;
