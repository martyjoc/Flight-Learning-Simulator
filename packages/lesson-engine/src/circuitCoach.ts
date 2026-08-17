import {
  CIRCUIT,
  describeLateral,
  describeTo06,
  enoughFinal,
  farEnoughForBase,
  lateralBand,
  type LateralBand,
} from "@fls/sim-core";
import type { CoachCue } from "./types.js";

export function latHint(rightM: number): string {
  return describeLateral(rightM);
}

export function downwindCue(args: {
  rightM: number;
  alongM: number;
  onHdg: boolean;
  onAlt: boolean;
  headingTrueDeg: number;
  downwindHdg: number;
  patternAlt: number;
  altMslFt: number;
  turningLeftForOffset: boolean;
  holdS: number;
  needsExtend: boolean;
}): CoachCue {
  const band: LateralBand = lateralBand(args.rightM);
  const spacingOk = band === "good-left";

  if (band === "too-close" || band === "centreline" || band === "right") {
    const now = describeLateral(args.rightM);
    return {
      id: "dw",
      severity: "hint",
      message: args.turningLeftForOffset
        ? `Good — keep this left turn until LAT is about 1100L (now ${now}), then roll out on 240. LAT is left of the strip, not how far along it you are.`
        : `You are on the extended centreline (${now}), not a left downwind. Turn LEFT (A) until LAT is ~800L–1400L. Do not keep 240 — that only takes you further away along the runway.`,
    };
  }
  if (band === "too-wide") {
    return {
      id: "dw",
      severity: "hint",
      message: `${describeLateral(args.rightM)} — too far LEFT of the strip. Shallow right toward the field, then 240. This is abeam offset, not TO 06.`,
    };
  }
  if (!args.onHdg) {
    return {
      id: "dw",
      severity: "info",
      message: `Offset is good (${describeLateral(args.rightM)}). Roll out on downwind ${args.downwindHdg}° (now ${Math.round(args.headingTrueDeg)}°).`,
    };
  }
  if (!args.onAlt) {
    return {
      id: "dw",
      severity: "info",
      message: `Downwind offset is good. Capture ${args.patternAlt} ft (now ${Math.round(args.altMslFt)}).`,
    };
  }
  if (args.needsExtend && !farEnoughForBase(args.alongM)) {
    return {
      id: "dw",
      severity: "info",
      message: `Good left downwind (${describeLateral(args.rightM)}). Stay on 240 until ${describeTo06(CIRCUIT.baseGateAlongM)} — now ${describeTo06(args.alongM)}.`,
    };
  }
  return {
    id: "dw",
    severity: spacingOk ? "info" : "hint",
    message: args.needsExtend
      ? `Past the numbers with good spacing — ${Math.floor(args.holdS)}/5s. Then left onto base.`
      : `Good left downwind — hold ${Math.floor(args.holdS)}/5s.`,
  };
}

export function crosswindCue(args: { onHdg: boolean; offsetOk: boolean; rightM: number }): CoachCue {
  if (!args.onHdg) {
    return {
      id: "xw",
      severity: "info",
      message: "Left turn (A) onto crosswind — heading about 330°. This must take you LEFT of the runway (LAT growing L).",
    };
  }
  if (!args.offsetOk) {
    return {
      id: "xw",
      severity: "info",
      message: `On 330 but still ${describeLateral(args.rightM)}. Keep 330 until LAT is about 800L–1400L, then left to 240.`,
    };
  }
  return {
    id: "xw",
    severity: "info",
    message: `Good offset (${describeLateral(args.rightM)}). Now left to 240 for downwind.`,
  };
}

export function baseCue(args: { on: boolean; alongM: number; rightM: number }): CoachCue {
  if (!args.on) {
    return {
      id: "ba",
      severity: "info",
      message: "Left turn onto base (~150°). Reduce power. Keep the runway in sight to your left.",
    };
  }
  if (!enoughFinal(args.alongM)) {
    return {
      id: "ba",
      severity: "hint",
      message: `Not enough final yet — ${describeTo06(args.alongM)}. Keep ~150° until TO 06 is about ${Math.round(-CIRCUIT.finalGateAlongM)} m, then left to 060.`,
    };
  }
  return {
    id: "ba",
    severity: "info",
    message: `On base — ${describeLateral(args.rightM)}. Room for a ~2 km final. Left to 060 toward the yellow lead-in.`,
  };
}

export function finalCue(args: {
  alongM: number;
  rightM: number;
  onHdg: boolean;
  linedUp: boolean;
  descending: boolean;
  iasOk: boolean;
  iasKts: number;
  stallWarning: boolean;
  onApproach: boolean;
  holdS: number;
  rwy: number;
  headingTrueDeg: number;
}): CoachCue {
  const shortFinal = args.alongM > CIRCUIT.finalGateAlongM + 200;
  if (shortFinal) {
    return {
      id: "fn",
      severity: "hint",
      message: `Final is short — ${describeTo06(args.alongM)}. Turn inbound only when TO 06 is about 2 km. LAT is left/right; this number is along the runway.`,
    };
  }
  if (!args.onHdg) {
    return {
      id: "fn",
      severity: "info",
      message: `Turn final — roll out on ${args.rwy.toString().padStart(3, "0")}° (now ${Math.round(args.headingTrueDeg)}°).`,
    };
  }
  if (!args.linedUp) {
    return {
      id: "fn",
      severity: "warn",
      message:
        args.rightM > 40
          ? `${describeLateral(args.rightM)} — right of the centreline, not short of the runway. Point left of 060 (about 048–055) until LAT falls.`
          : `${describeLateral(args.rightM)} — left of the centreline. Point a little right of 060 until LAT is CL.`,
    };
  }
  if (args.stallWarning) {
    return { id: "fn", severity: "warn", message: "Too slow / nose high on final — lower the nose." };
  }
  if (!args.descending) {
    return { id: "fn", severity: "info", message: "Lined up — reduce power and start a gentle descent." };
  }
  if (!args.iasOk || args.iasKts > 90) {
    return {
      id: "fn",
      severity: args.iasKts > 100 ? "warn" : "hint",
      message: `Approach speed ${Math.round(args.iasKts)} kt — ease power (Ctrl). Hold the descent attitude; do not dive. Aim about 65–85 kt.`,
    };
  }
  if (!args.onApproach) {
    return {
      id: "fn",
      severity: "hint",
      message: args.alongM > 0
        ? `You are past the numbers (${describeTo06(args.alongM)}). Aim at the near end of the grey runway.`
        : `Still ${describeTo06(args.alongM)} — continue inbound toward the grey runway.`,
    };
  }
  return {
    id: "fn",
    severity: "info",
    message: `Stable final — ${describeLateral(args.rightM)}, ${describeTo06(args.alongM)}. ${Math.floor(args.holdS)}/5s.`,
  };
}

export function landingCue(args: { rightM: number; altMslFt: number; stallWarning: boolean }): CoachCue {
  if (Math.abs(args.rightM) > CIRCUIT.stripHalfWidthM + 8) {
    return {
      id: "ld",
      severity: "warn",
      message: `Not on the strip — ${describeLateral(args.rightM)}. Roll toward the grey runway before you flare. LAT is left/right of the paint.`,
    };
  }
  if (args.stallWarning) {
    return { id: "ld", severity: "warn", message: "Stall warning in the flare — hold the attitude, do not yank." };
  }
  if (args.altMslFt < 200) {
    return {
      id: "ld",
      severity: "info",
      message: `Flare is hold-off (S), not a takeoff rotate. ${describeLateral(args.rightM)}. Keep power low so you stay down.`,
    };
  }
  return {
    id: "ld",
    severity: "info",
    message: `Aim at the grey runway (${describeLateral(args.rightM)}). When low, ease S to hold off.`,
  };
}
