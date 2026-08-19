import type { SimSnapshot } from "@fls/sim-core";
import type { CoachCue, CorrectionCard, LessonRuntime } from "./types.js";

/** Teaching pictures for this energy model — not real-world POH numbers. */
export type PowerRegime = "takeoff" | "climb" | "level" | "descent";

const NOTE: Record<string, string> = {
  "to-thr": "Takeoff: full power (hold Shift or tap 9).",
  "cl-thr": "Climb: keep power near full (8 or 9) so speed does not bleed.",
  "cl-p-hi": "Climb: pitch 5–10°. More than 10° costs speed.",
  "cl-p-lo": "Climb: at least about 5° nose-up with near-full power.",
  "lv-thr-hi": "Level: about 50% power — extra power climbs or speeds up.",
  "lv-thr-lo": "Level: about 50% power — too little and you sink.",
  "lv-bank": "Level: keep the wings roughly level.",
  "lv-p": "Level: pitch near 0° with about 50% power.",
  "ds-thr": "Descent: 20% or less (idle is fine). Extra power makes speed run away.",
  "ds-p-lo": "Descent: about −4°. Steeper plus power overspeeds.",
  "ds-p-hi": "Descent: after cutting power, pitch about −4°.",
  "turn-slip": "Turns: if the ball sits right press E, if left press Q. Feet on the floor lets it slip and you sink.",
  "flaps-up": "Landing: F twice for 20° flap. They add drag so you can descend at ~70 kt without a steep nose.",
};

const SETUP: Record<PowerRegime, CoachCue> = {
  takeoff: { id: "pp-setup", severity: "info", message: "Takeoff picture: full power." },
  climb: {
    id: "pp-setup",
    severity: "info",
    message: "Climb picture: near-full power, pitch 5–10°.",
  },
  level: {
    id: "pp-setup",
    severity: "info",
    message: "Level picture: about 50% power, pitch and wings level.",
  },
  descent: {
    id: "pp-setup",
    severity: "info",
    message: "Descent picture: 20% or less, pitch about −4°.",
  },
};

const MISS_NEED_S = 2.2;

export function tickPowerPicture(
  runtime: LessonRuntime,
  snap: SimSnapshot,
  dt: number,
  regime: PowerRegime,
  opts?: { ignoreBank?: boolean },
): CoachCue | null {
  if (!runtime.powerMissSec) runtime.powerMissSec = {};
  const thr = snap.controls.throttle;
  const pitch = snap.aircraft.pitchDeg;
  const bank = snap.aircraft.bankDeg;

  const miss = (key: string, message: string, severity: CoachCue["severity"] = "hint"): CoachCue => {
    runtime.powerMissSec![key] = (runtime.powerMissSec![key] ?? 0) + dt;
    return { id: `pp-${key}`, severity, message };
  };

  if (regime === "takeoff" && thr < 0.85) {
    return miss("to-thr", "Takeoff wants full power — hold Shift or tap 9.", "warn");
  }

  if (regime === "climb") {
    if (thr < 0.8) {
      return miss("cl-thr", "Climb: keep power near full (8 or 9). Pitch 5–10° so speed stays.");
    }
    if (pitch > 10.5) {
      return miss("cl-p-hi", "Nose too high — ease toward 8°. More than 10° bleeds speed.");
    }
    if (pitch < 4.5 && snap.aircraft.vsFpm < 420) {
      return miss("cl-p-lo", "A bit more nose-up — about 5–10° for the climb.");
    }
  }

  if (regime === "level") {
    if (thr > 0.68) {
      return miss("lv-thr-hi", "Level: ease power toward 50%. Extra power here will climb or speed up.");
    }
    if (thr < 0.38 && snap.aircraft.iasKts < 105) {
      return miss("lv-thr-lo", "Level: bring power back toward 50% or you will sink.");
    }
    if (!opts?.ignoreBank && Math.abs(bank) > 12) {
      return miss(
        "lv-bank",
        bank > 0 ? "Wings: roll left (A) — keep them roughly level." : "Wings: roll right (D) — keep them roughly level.",
      );
    }
    if (pitch > 4) {
      return miss("lv-p", "Level: lower the nose toward 0°. About 50% power holds height.");
    }
    if (pitch < -4) {
      return miss("lv-p", "Level: raise the nose toward 0°. About 50% power holds height.");
    }
  }

  if (regime === "descent") {
    if (thr > 0.25) {
      return miss(
        "ds-thr",
        "Descent: 20% power or less (idle is fine). More than that and speed runs away.",
        thr > 0.4 ? "warn" : "hint",
      );
    }
    if (pitch < -7) {
      return miss("ds-p-lo", "Shallower — about −4°. A steep nose plus power will overspeed.");
    }
    if (pitch > -1.2 && snap.aircraft.vsFpm > -80) {
      return miss("ds-p-hi", "Lower the nose a little — about −4° — after you have cut power.");
    }
  }

  const seenKey = `ppSeen_${regime}`;
  runtime.phaseData[seenKey] = (runtime.phaseData[seenKey] ?? 0) + dt;
  if (runtime.phaseData[seenKey]! < 4.5) return SETUP[regime];
  return null;
}

export function powerTipsFrom(runtime: LessonRuntime): string[] {
  const sec = runtime.powerMissSec ?? {};
  const tips: string[] = [];
  for (const [key, label] of Object.entries(NOTE)) {
    if ((sec[key] ?? 0) >= MISS_NEED_S) tips.push(label);
  }
  return tips;
}

export function applyPowerDebrief(runtime: LessonRuntime, correction: CorrectionCard): CorrectionCard {
  const tips = powerTipsFrom(runtime);
  if (!tips.length) return correction;
  return {
    ...correction,
    tips,
    whatToChange: `${correction.whatToChange} ${tips[0]}`,
  };
}

/** Hold / airspeed: climb if still below, descend if high, else the level picture. */
export function holdRegime(altFt: number, targetFt: number, vsFpm: number): PowerRegime {
  if (altFt < targetFt - 140 || vsFpm > 280) return "climb";
  if (altFt > targetFt + 140 || vsFpm < -280) return "descent";
  return "level";
}
