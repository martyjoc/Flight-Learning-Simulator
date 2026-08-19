import type { ControlInput } from "@fls/sim-core";
import { zeroControls } from "@fls/sim-core";

/** Smooth lever: about 3% per tenth of a second. Hold ~3 s for 0 → full. */
const THROTTLE_HOLD_PER_SEC = 0.32;
/** Tiny discrete step for + / − keys. */
const THROTTLE_STEP = 0.03;
/** Only used from true idle so Shift is not a dead key at 0%. */
const IDLE_WAKE = 0.04;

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
  private pitchHeldS = 0;
  private rollHeldS = 0;
  private yawHeldS = 0;
  private target: Window | null = null;
  /** +1 adding power, -1 reducing; last throttle key wins so Shift/Ctrl cannot cancel. */
  private throttleIntent = 0;

  private syncModifiers(e: KeyboardEvent): void {
    if (!e.getModifierState("Control")) {
      this.keys.delete("ControlLeft");
      this.keys.delete("ControlRight");
      if (this.throttleIntent < 0 && !this.shiftDown()) this.throttleIntent = 0;
    }
    if (!e.getModifierState("Shift")) {
      this.keys.delete("ShiftLeft");
      this.keys.delete("ShiftRight");
      if (this.throttleIntent > 0 && !this.ctrlDown()) this.throttleIntent = 0;
    }
  }

  private shiftDown(): boolean {
    return this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
  }

  private ctrlDown(): boolean {
    return this.keys.has("ControlLeft") || this.keys.has("ControlRight");
  }

  private clearThrottleKeys(): void {
    this.keys.delete("ShiftLeft");
    this.keys.delete("ShiftRight");
    this.keys.delete("ControlLeft");
    this.keys.delete("ControlRight");
    this.keys.delete("BracketRight");
    this.keys.delete("BracketLeft");
    this.keys.delete("PageUp");
    this.keys.delete("PageDown");
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }

    this.syncModifiers(e);

    if (e.repeat) {
      this.keys.add(e.code);
      return;
    }

    const addPower =
      e.code === "ShiftLeft" ||
      e.code === "ShiftRight" ||
      e.code === "BracketRight" ||
      e.code === "PageUp";
    const cutPower =
      e.code === "ControlLeft" ||
      e.code === "ControlRight" ||
      e.code === "BracketLeft" ||
      e.code === "PageDown";

    if (addPower) {
      this.keys.delete("ControlLeft");
      this.keys.delete("ControlRight");
      this.keys.delete("BracketLeft");
      this.keys.delete("PageDown");
      this.throttleIntent = 1;
      if (this.throttle < 0.02) this.throttle = IDLE_WAKE;
    }
    if (cutPower) {
      this.keys.delete("ShiftLeft");
      this.keys.delete("ShiftRight");
      this.keys.delete("BracketRight");
      this.keys.delete("PageUp");
      this.throttleIntent = -1;
    }

    const stepped = digitThrottle(e.code);
    if (stepped !== null) {
      this.throttle = stepped;
      this.throttleIntent = 0;
      this.clearThrottleKeys();
    }
    if (e.code === "Equal" || e.code === "NumpadAdd") {
      this.throttle = Math.min(1, this.throttle + THROTTLE_STEP);
      this.throttleIntent = 0;
    }
    if (e.code === "Minus" || e.code === "NumpadSubtract") {
      this.throttle = Math.max(0, this.throttle - THROTTLE_STEP);
      this.throttleIntent = 0;
    }
    if (e.code === "KeyF") {
      this.flaps = this.flaps >= 0.99 ? 0 : Math.min(1, this.flaps + 1 / 3);
    }

    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.syncModifiers(e);
    this.keys.delete(e.code);
    const stillAdding =
      this.shiftDown() || this.keys.has("BracketRight") || this.keys.has("PageUp");
    const stillCutting =
      this.ctrlDown() || this.keys.has("BracketLeft") || this.keys.has("PageDown");
    if (!stillAdding && this.throttleIntent > 0) this.throttleIntent = stillCutting ? -1 : 0;
    if (!stillCutting && this.throttleIntent < 0) this.throttleIntent = stillAdding ? 1 : 0;
  };

  private onBlur = () => {
    this.keys.clear();
    this.throttleIntent = 0;
  };

  attach(target: Window = window): void {
    this.target = target;
    target.addEventListener("keydown", this.onKeyDown);
    target.addEventListener("keyup", this.onKeyUp);
    target.addEventListener("blur", this.onBlur);
    target.document.addEventListener("visibilitychange", this.onBlur);
  }

  detach(target: Window = window): void {
    if (this.disposed) return;
    const t = this.target ?? target;
    t.removeEventListener("keydown", this.onKeyDown);
    t.removeEventListener("keyup", this.onKeyUp);
    t.removeEventListener("blur", this.onBlur);
    t.document.removeEventListener("visibilitychange", this.onBlur);
    this.disposed = true;
  }

  setThrottle(t: number): void {
    this.throttle = Math.max(0, Math.min(1, t));
  }

  sample(): ControlInput {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const dt = this.lastSampleAt === 0 ? 0 : Math.min(0.05, (now - this.lastSampleAt) / 1000);
    this.lastSampleAt = now;

    const pitchUpRaw = this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0;
    const pitchDownRaw = this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0;
    if (pitchUpRaw || pitchDownRaw) this.pitchHeldS += dt;
    else this.pitchHeldS = 0;
    const pitchMag =
      this.pitchHeldS <= 0 ? 0 : this.pitchHeldS < 0.2 ? 0.4 : Math.min(1, 0.4 + (this.pitchHeldS - 0.2) * 1.5);
    const rollRightRaw = this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0;
    const rollLeftRaw = this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0;
    if (rollRightRaw || rollLeftRaw) this.rollHeldS += dt;
    else this.rollHeldS = 0;
    const rollMag =
      this.rollHeldS <= 0 ? 0 : this.rollHeldS < 0.2 ? 0.4 : Math.min(1, 0.4 + (this.rollHeldS - 0.2) * 1.5);
    const yawRightRaw = this.keys.has("KeyE") ? 1 : 0;
    const yawLeftRaw = this.keys.has("KeyQ") ? 1 : 0;
    if (yawRightRaw || yawLeftRaw) this.yawHeldS += dt;
    else this.yawHeldS = 0;
    const yawMag =
      this.yawHeldS <= 0 ? 0 : this.yawHeldS < 0.28 ? 0.2 : Math.min(1, 0.2 + (this.yawHeldS - 0.28) * 0.95);

    if (this.throttleIntent > 0) {
      this.throttle = Math.min(1, this.throttle + THROTTLE_HOLD_PER_SEC * dt);
    } else if (this.throttleIntent < 0) {
      this.throttle = Math.max(0, this.throttle - THROTTLE_HOLD_PER_SEC * dt);
    }

    const brakes = this.keys.has("KeyB") ? 1 : 0;

    return {
      pitch: (pitchUpRaw - pitchDownRaw) * pitchMag,
      roll: (rollRightRaw - rollLeftRaw) * rollMag,
      yaw: (yawRightRaw - yawLeftRaw) * yawMag,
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
    this.pitchHeldS = 0;
    this.rollHeldS = 0;
    this.yawHeldS = 0;
    this.throttleIntent = 0;
    return zeroControls();
  }
}

export const CONTROL_HELP = [
  "W/S or ↑/↓ — pitch (tap to set, release to hold; hold longer to keep moving)",
  "A/D or ←/→ — roll (tap to set bank, release to hold; opposite tap to roll out)",
  "Q — left rudder (nose left) · E — right rudder (nose right)",
  "Shift or ] — smooth throttle up · Ctrl or [ — smooth throttle down (hold for a slow ramp)",
  "1–9 set 10–90% power · 0 = idle · + / − nudge 3%",
  "F — flaps 0 / 10 / 20 / 30 (two notches on final)",
  "B — brakes (on ground)",
  "Esc — pause",
] as const;
