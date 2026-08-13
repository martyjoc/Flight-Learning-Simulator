import type { SimSnapshot } from "@fls/sim-core";
import type { CoachCue, FlightLessonDef, LessonRuntime, ObjectiveProgress } from "./types.js";

function wrap360(d: number): number {
  let x = d % 360;
  if (x < 0) x += 360;
  return x;
}

function headingDiff(a: number, b: number): number {
  let d = wrap360(b) - wrap360(a);
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

function sample(runtime: LessonRuntime, snap: SimSnapshot): void {
  if (
    runtime.samples.length === 0 ||
    runtime.elapsedS - (runtime.samples[runtime.samples.length - 1]?.t ?? 0) >= 0.5
  ) {
    runtime.samples.push({
      t: runtime.elapsedS,
      altFt: snap.aircraft.altMslFt,
      iasKts: snap.aircraft.iasKts,
      bankDeg: snap.aircraft.bankDeg,
      hdg: snap.aircraft.headingTrueDeg,
    });
  }
}

function setObj(runtime: LessonRuntime, id: string, progress: number, complete: boolean, label?: string): void {
  const o = runtime.objectives.find((x) => x.id === id);
  if (!o) return;
  o.progress = Math.min(1, Math.max(0, progress));
  o.complete = complete;
  if (label) o.label = label;
}

function pass(runtime: LessonRuntime, message: string, minScore = 85): void {
  runtime.status = "passed";
  runtime.score = Math.max(runtime.score, minScore);
  runtime.cues = [{ id: "pass", severity: "info", message }];
  for (const o of runtime.objectives) {
    o.complete = true;
    o.progress = 1;
  }
}

function fail(runtime: LessonRuntime, message: string): void {
  runtime.status = "failed";
  runtime.cues = [{ id: "fail", severity: "warn", message }];
}

function hardFailCheck(runtime: LessonRuntime, snap: SimSnapshot, refAlt: number): boolean {
  const def = runtime.def;
  const altErr = Math.abs(snap.aircraft.altMslFt - refAlt);
  if (altErr > def.hardFailAltFt) {
    fail(runtime, "Too far from the lesson altitude band. Reset and try again.");
    return true;
  }
  if (snap.aircraft.onGround && runtime.elapsedS > 2 && def.mode !== "free") {
    fail(runtime, "Lesson ended — aircraft contacted the ground. Reset and try again.");
    return true;
  }
  return false;
}

function baseObjectives(def: FlightLessonDef): ObjectiveProgress[] {
  switch (def.mode) {
    case "hold":
    case "airspeed":
      return [
        { id: "altitude", label: "Altitude in band", progress: 0, complete: false },
        { id: "secondary", label: def.mode === "airspeed" ? "Airspeed in band" : "Wings level", progress: 0, complete: false },
        {
          id: "hold",
          label: `Accumulate good time (${def.params.holdSeconds ?? 45}s)`,
          progress: 0,
          complete: false,
        },
      ];
    case "climb":
      return [
        { id: "climb", label: `Climb toward ${def.params.captureAltMslFt} ft`, progress: 0, complete: false },
        { id: "capture", label: "Capture target altitude", progress: 0, complete: false },
        { id: "level", label: "Level off and hold", progress: 0, complete: false },
      ];
    case "descent":
      return [
        { id: "descend", label: `Descend toward ${def.params.captureAltMslFt} ft`, progress: 0, complete: false },
        { id: "capture", label: "Capture target altitude", progress: 0, complete: false },
        { id: "level", label: "Level off and hold", progress: 0, complete: false },
      ];
    case "turn":
      return [
        { id: "bank", label: "Establish medium bank (~30°)", progress: 0, complete: false },
        { id: "turn", label: "Turn through ~180°", progress: 0, complete: false },
        { id: "rollout", label: "Roll out wings level on heading", progress: 0, complete: false },
      ];
    case "combined":
      return [
        { id: "p1", label: "Phase 1: climb & level at 2800 ft", progress: 0, complete: false },
        { id: "p2", label: "Phase 2: turn ~90°", progress: 0, complete: false },
        { id: "p3", label: "Phase 3: descend & level at 2200 ft", progress: 0, complete: false },
      ];
    case "axis-demo":
      return [
        { id: "pitch", label: "Pitch up and down", progress: 0, complete: false },
        { id: "roll", label: "Roll left and right", progress: 0, complete: false },
        { id: "yaw", label: "Yaw left and right (rudder)", progress: 0, complete: false },
      ];
    case "energy":
      return [
        { id: "bleed", label: "Pitch up — bleed airspeed", progress: 0, complete: false },
        { id: "gain", label: "Pitch down — regain airspeed", progress: 0, complete: false },
        { id: "recapture", label: "Recapture altitude, wings level", progress: 0, complete: false },
      ];
    case "stall-recovery":
      return [
        { id: "warn", label: "Get the stall warning", progress: 0, complete: false },
        { id: "recover", label: "Lower the nose and add power", progress: 0, complete: false },
        { id: "flyaway", label: "Return to controlled flight", progress: 0, complete: false },
      ];
    case "free":
      return [{ id: "explore", label: "Explore freely — no score", progress: 1, complete: true }];
    default:
      return [];
  }
}

export function createLessonRuntime(def: FlightLessonDef): LessonRuntime {
  const startMsg =
    def.mode === "free"
      ? "Sandbox active. Fly as you like."
      : def.briefing[0] ?? `Lesson ${def.id} started.`;

  return {
    def,
    status: "running",
    elapsedS: 0,
    holdAccumS: 0,
    bestHoldS: 0,
    phase: 0,
    phaseData: {
      startHdg: def.initial.headingTrueDeg,
      turned: 0,
      pitchUp: 0,
      pitchDown: 0,
      rollL: 0,
      rollR: 0,
      yawL: 0,
      yawR: 0,
    },
    cues: [{ id: "start", severity: "info", message: startMsg }],
    objectives: baseObjectives(def),
    score: 0,
    samples: [],
  };
}

export function updateLesson(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  if (runtime.status !== "running") return runtime;
  runtime.elapsedS += dt;
  sample(runtime, snap);

  const mode = runtime.def.mode;
  if (mode === "free") {
    runtime.score = 100;
    runtime.cues = [{ id: "free", severity: "info", message: "Free flight — Esc to pause." }];
    return runtime;
  }

  if (mode === "hold" || mode === "airspeed") return updateHold(runtime, snap, dt);
  if (mode === "climb") return updateClimb(runtime, snap, dt);
  if (mode === "descent") return updateDescent(runtime, snap, dt);
  if (mode === "turn") return updateTurn(runtime, snap, dt);
  if (mode === "combined") return updateCombined(runtime, snap, dt);
  if (mode === "axis-demo") return updateAxisDemo(runtime, snap, dt);
  if (mode === "energy") return updateEnergy(runtime, snap, dt);
  if (mode === "stall-recovery") return updateStallRecovery(runtime, snap, dt);
  return runtime;
}

function updateHold(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = runtime.def.params;
  const target = p.targetAltMslFt ?? 2000;
  if (hardFailCheck(runtime, snap, target)) return runtime;

  const ac = snap.aircraft;
  const altErr = Math.abs(ac.altMslFt - target);
  const altOk = altErr <= (p.altToleranceFt ?? 100);
  const bankOk = Math.abs(ac.bankDeg) <= (p.bankToleranceDeg ?? 10);
  const iasOk = ac.iasKts >= (p.iasMinKts ?? 70) && ac.iasKts <= (p.iasMaxKts ?? 120);
  const secondaryOk = runtime.def.mode === "airspeed" ? iasOk : bankOk;
  const good = altOk && secondaryOk && (runtime.def.mode === "airspeed" ? bankOk : iasOk) && !ac.onGround;

  if (good) {
    runtime.holdAccumS += dt;
    runtime.bestHoldS = Math.max(runtime.bestHoldS, runtime.holdAccumS);
  } else if (p.holdContinuous) {
    runtime.holdAccumS = 0;
  }

  const need = p.holdSeconds ?? 45;
  setObj(runtime, "altitude", altOk ? 1 : Math.max(0, 1 - altErr / (runtime.def.hardFailAltFt || 500)), altOk);
  setObj(
    runtime,
    "secondary",
    secondaryOk ? 1 : 0.3,
    secondaryOk,
    runtime.def.mode === "airspeed" ? `Airspeed ${p.iasMinKts}–${p.iasMaxKts} kt` : "Wings level",
  );
  setObj(runtime, "hold", runtime.holdAccumS / need, runtime.holdAccumS >= need);

  const cues: CoachCue[] = [];
  if (!altOk) {
    cues.push({
      id: "alt",
      severity: altErr > (p.altToleranceFt ?? 100) * 2 ? "warn" : "hint",
      message: ac.altMslFt > target ? "Slightly high — ease the nose down." : "Slightly low — ease the nose up.",
    });
  }
  if (snap.controls.throttle < 0.12) {
    cues.push({
      id: "pwr",
      severity: ac.iasKts < (p.iasMinKts ?? 70) ? "warn" : "hint",
      message:
        "Power is idle. Hold Shift or press 6 for ~60%. Lower the nose (W) for speed — raising it will stall.",
    });
  } else if (!iasOk) {
    cues.push({
      id: "ias",
      severity: ac.iasKts < 60 ? "warn" : "hint",
      message:
        ac.iasKts < (p.iasMinKts ?? 0)
          ? "Speed low — lower the nose a little (W) and add power (Shift or 6)."
          : "Speed high — raise the nose slightly or reduce power (Ctrl).",
    });
  }
  if (!bankOk) {
    cues.push({
      id: "bank",
      severity: "hint",
      message: ac.bankDeg > 0 ? "Right wing low — roll left." : "Left wing low — roll right.",
    });
  }
  if (good) {
    cues.push({
      id: "good",
      severity: "info",
      message: `Holding well — ${Math.floor(runtime.holdAccumS)}/${need}s`,
    });
  }
  if (ac.stallWarning) {
    cues.push({ id: "stall", severity: "warn", message: "Stall warning — lower the nose, add power." });
  }
  runtime.cues = cues.length ? cues : runtime.cues.slice(0, 1);
  runtime.score = Math.round(Math.min(100, (runtime.holdAccumS / need) * 85 + (good ? 15 : 0)));

  if (runtime.holdAccumS >= need) {
    pass(runtime, `Passed ${runtime.def.title} — score ${runtime.score}.`);
  }
  return runtime;
}

function updateClimb(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = runtime.def.params;
  const capture = p.captureAltMslFt ?? 3000;
  const startAlt = runtime.def.initial.altMslFt;
  if (hardFailCheck(runtime, snap, (startAlt + capture) / 2)) return runtime;

  const ac = snap.aircraft;
  const climbProg = Math.min(1, Math.max(0, (ac.altMslFt - startAlt) / (capture - startAlt)));
  const climbing = ac.vsFpm >= (p.minClimbFpm ?? 200);
  const iasOk = ac.iasKts >= (p.climbIasMinKts ?? 65) && ac.iasKts <= (p.climbIasMaxKts ?? 95);

  if (runtime.phase === 0) {
    setObj(runtime, "climb", climbProg, climbProg > 0.9 && climbing);
    runtime.cues = [
      {
        id: "c",
        severity: iasOk ? "info" : "hint",
        message: climbing
          ? iasOk
            ? `Climbing — ${Math.round(ac.altMslFt)} → ${capture} ft · ${Math.round(ac.iasKts)} kt`
            : ac.iasKts < (p.climbIasMinKts ?? 65)
              ? "Speed low — lower the nose a little. Pitch is trading speed for height."
              : "Speed high — raise the nose a little or the climb will be shallow."
          : "Add power first, then raise the nose into a climb.",
      },
    ];
    if (ac.altMslFt >= capture - (p.altToleranceFt ?? 120)) {
      runtime.phase = 1;
      runtime.holdAccumS = 0;
    }
  }

  if (runtime.phase >= 1) {
    const altOk = Math.abs(ac.altMslFt - capture) <= (p.altToleranceFt ?? 120);
    const vsOk = Math.abs(ac.vsFpm) <= (p.levelOffVsFpm ?? 200);
    const bankOk = Math.abs(ac.bankDeg) <= (p.bankToleranceDeg ?? 15);
    const iasHoldOk = ac.iasKts >= (p.iasMinKts ?? 60) && ac.iasKts <= (p.iasMaxKts ?? 130);
    setObj(runtime, "capture", altOk ? 1 : 0.5, altOk);
    if (altOk && vsOk && bankOk && iasHoldOk) runtime.holdAccumS += dt;
    else runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.35);
    const need = p.holdSeconds ?? 20;
    setObj(runtime, "level", runtime.holdAccumS / need, runtime.holdAccumS >= need);
    setObj(runtime, "climb", 1, true);
    runtime.cues = [
      {
        id: "level",
        severity: "info",
        message: altOk
          ? vsOk
            ? `Leveling — hold ${Math.floor(runtime.holdAccumS)}/${need}s`
            : "Reduce climb — lower the nose and ease power. Watch the speed rise."
          : ac.altMslFt > capture
            ? "A bit high — gentle descent back to target."
            : "Almost there — continue to the target altitude.",
      },
    ];
    runtime.score = Math.round(40 * climbProg + 60 * Math.min(1, runtime.holdAccumS / need));
    if (runtime.holdAccumS >= need) pass(runtime, `Passed Climbs — nice level-off. Score ${runtime.score}.`);
  }
  return runtime;
}

function updateDescent(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = runtime.def.params;
  const capture = p.captureAltMslFt ?? 2000;
  const startAlt = runtime.def.initial.altMslFt;
  if (hardFailCheck(runtime, snap, (startAlt + capture) / 2)) return runtime;

  const ac = snap.aircraft;
  const descProg = Math.min(1, Math.max(0, (startAlt - ac.altMslFt) / (startAlt - capture)));
  const descending = ac.vsFpm <= (p.minDescentFpm ?? -150);
  const iasHot = ac.iasKts > (p.iasMaxKts ?? 130);

  if (runtime.phase === 0) {
    setObj(runtime, "descend", descProg, descProg > 0.9);
    runtime.cues = [
      {
        id: "d",
        severity: iasHot ? "warn" : "info",
        message: iasHot
          ? `Speed ${Math.round(ac.iasKts)} kt — raise the nose or cut power. Diving trades height for speed.`
          : descending
            ? `Descending — ${Math.round(ac.altMslFt)} → ${capture} ft · ${Math.round(ac.iasKts)} kt`
            : "Reduce power first, then lower the nose for a gentle descent.",
      },
    ];
    if (ac.altMslFt <= capture + (p.altToleranceFt ?? 120)) {
      runtime.phase = 1;
      runtime.holdAccumS = 0;
    }
  }

  if (runtime.phase >= 1) {
    const altOk = Math.abs(ac.altMslFt - capture) <= (p.altToleranceFt ?? 120);
    const vsOk = Math.abs(ac.vsFpm) <= (p.levelOffVsFpm ?? 200);
    const bankOk = Math.abs(ac.bankDeg) <= (p.bankToleranceDeg ?? 15);
    const iasHoldOk = ac.iasKts >= (p.iasMinKts ?? 60) && ac.iasKts <= (p.iasMaxKts ?? 130);
    setObj(runtime, "capture", altOk ? 1 : 0.5, altOk);
    if (altOk && vsOk && bankOk && iasHoldOk) runtime.holdAccumS += dt;
    else runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.35);
    const need = p.holdSeconds ?? 20;
    setObj(runtime, "level", runtime.holdAccumS / need, runtime.holdAccumS >= need);
    setObj(runtime, "descend", 1, true);
    runtime.cues = [
      {
        id: "level",
        severity: "info",
        message: altOk
          ? vsOk
            ? `Level — hold ${Math.floor(runtime.holdAccumS)}/${need}s`
            : "Arrest the descent — raise the nose slightly, add a little power."
          : ac.altMslFt < capture
            ? "A bit low — gentle climb back."
            : "Continue down to the target.",
      },
    ];
    runtime.score = Math.round(40 * descProg + 60 * Math.min(1, runtime.holdAccumS / need));
    if (runtime.holdAccumS >= need) pass(runtime, `Passed Descents — score ${runtime.score}.`);
  }
  return runtime;
}

function updateTurn(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = runtime.def.params;
  const targetAlt = p.targetAltMslFt ?? 2500;
  if (hardFailCheck(runtime, snap, targetAlt)) return runtime;

  const ac = snap.aircraft;
  const absBank = Math.abs(ac.bankDeg);
  const bankMin = p.targetBankMinDeg ?? 22;
  const bankMax = p.targetBankMaxDeg ?? 38;
  const inBank = absBank >= bankMin && absBank <= bankMax;
  const altOk = Math.abs(ac.altMslFt - targetAlt) <= (p.altToleranceFt ?? 150);

  if (runtime.phaseData.startHdg === undefined) {
    runtime.phaseData.startHdg = ac.headingTrueDeg;
  }
  const startHdg = runtime.phaseData.startHdg;
  const progressed = Math.abs(headingDiff(startHdg, ac.headingTrueDeg));
  // accumulate turn progress monotonically
  runtime.phaseData.turned = Math.max(runtime.phaseData.turned ?? 0, progressed);
  // if crossed 180 via continuous turn, use integrated bank*dt approx
  if (inBank && altOk) {
    runtime.phaseData.turnIntegral = (runtime.phaseData.turnIntegral ?? 0) + absBank * dt;
  }
  const turned = Math.max(runtime.phaseData.turned, Math.min(180, (runtime.phaseData.turnIntegral ?? 0) / 30));

  setObj(runtime, "bank", inBank ? 1 : absBank / bankMin, inBank || absBank > 15);
  setObj(runtime, "turn", turned / (p.turnHeadingDeltaDeg ?? 180), turned >= (p.turnHeadingDeltaDeg ?? 180) - 5);

  const cues: CoachCue[] = [];
  if (runtime.phase === 0) {
    if (!inBank) {
      cues.push({
        id: "roll",
        severity: "hint",
        message: absBank < bankMin ? "Roll into about 30° bank." : "Bank a bit steep — ease toward 30°.",
      });
    } else if (!altOk) {
      cues.push({
        id: "alt",
        severity: "hint",
        message: "Hold altitude in the turn — slight back pressure if needed.",
      });
    } else {
      cues.push({
        id: "turn",
        severity: "info",
        message: `Good bank — keep turning (${Math.round(turned)}° / 180°).`,
      });
    }
    if (turned >= (p.turnHeadingDeltaDeg ?? 180) - 5) {
      runtime.phase = 1;
      runtime.holdAccumS = 0;
    }
  }

  if (runtime.phase >= 1) {
    const wingsLevel = absBank <= (p.bankToleranceDeg ?? 12);
    const hdgErr = Math.abs(Math.abs(headingDiff(startHdg, ac.headingTrueDeg)) - 180);
    // accept any reciprocal-ish: turned enough and wings level
    const hdgOk = turned >= 160 && hdgErr <= (p.rolloutToleranceDeg ?? 15) + 20;
    if (wingsLevel && altOk) runtime.holdAccumS += dt;
    setObj(
      runtime,
      "rollout",
      wingsLevel ? Math.min(1, runtime.holdAccumS / (p.holdSeconds ?? 8)) : 0.3,
      wingsLevel && runtime.holdAccumS >= (p.holdSeconds ?? 8),
    );
    cues.push({
      id: "out",
      severity: "info",
      message: wingsLevel
        ? `Wings level — hold ${Math.floor(runtime.holdAccumS)}/${p.holdSeconds ?? 8}s`
        : "Roll out to wings level to finish the turn.",
    });
    runtime.score = Math.round(Math.min(100, (turned / 180) * 50 + (wingsLevel ? 30 : 0) + runtime.holdAccumS * 2));
    if (wingsLevel && runtime.holdAccumS >= (p.holdSeconds ?? 8) && (hdgOk || turned >= 170)) {
      pass(runtime, `Passed Medium Turns — score ${Math.max(runtime.score, 85)}.`);
    }
  }

  runtime.cues = cues;
  return runtime;
}

function updateCombined(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = runtime.def.params;
  if (hardFailCheck(runtime, snap, 2500)) return runtime;
  const ac = snap.aircraft;
  const altTol = p.altToleranceFt ?? 100;
  const vsTol = p.levelOffVsFpm ?? 170;
  const bankOut = p.bankToleranceDeg ?? 12;
  const holdNeed = p.holdSeconds ?? 10;

  // Phase 0: climb to 2800
  if (runtime.phase === 0) {
    const target = 2800;
    const prog = Math.min(1, Math.max(0, (ac.altMslFt - 2200) / 600));
    setObj(runtime, "p1", prog, false);
    runtime.cues = [
      {
        id: "p1",
        severity: ac.iasKts < 65 ? "warn" : "info",
        message:
          ac.altMslFt < target - altTol
            ? `Phase 1: climb toward 2800 ft (${Math.round(ac.iasKts)} kt).`
            : Math.abs(ac.vsFpm) > vsTol
              ? "Level off at 2800 — ease the nose down and watch speed."
              : "Hold 2800 briefly…",
      },
    ];
    if (Math.abs(ac.altMslFt - target) <= altTol && Math.abs(ac.vsFpm) <= vsTol) {
      runtime.holdAccumS += dt;
    } else {
      runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt);
    }
    if (runtime.holdAccumS >= 8) {
      setObj(runtime, "p1", 1, true);
      runtime.phase = 1;
      runtime.holdAccumS = 0;
      runtime.phaseData.startHdg = ac.headingTrueDeg;
      runtime.phaseData.turned = 0;
      runtime.phaseData.turnIntegral = 0;
    }
    runtime.score = Math.round(prog * 30);
    return runtime;
  }

  // Phase 1: turn 90
  if (runtime.phase === 1) {
    const startHdg = runtime.phaseData.startHdg ?? ac.headingTrueDeg;
    const absBank = Math.abs(ac.bankDeg);
    const bankMin = p.targetBankMinDeg ?? 20;
    if (absBank >= bankMin) {
      runtime.phaseData.turnIntegral = (runtime.phaseData.turnIntegral ?? 0) + absBank * dt;
    }
    const turned = Math.max(
      Math.abs(headingDiff(startHdg, ac.headingTrueDeg)),
      Math.min(90, (runtime.phaseData.turnIntegral ?? 0) / 28),
    );
    runtime.phaseData.turned = turned;
    setObj(runtime, "p2", turned / 90, turned >= 85);
    runtime.cues = [
      {
        id: "p2",
        severity: Math.abs(ac.altMslFt - 2800) > altTol ? "hint" : "info",
        message:
          turned < 85
            ? `Phase 2: turn ~90° (${Math.round(turned)}°). Hold height — bank costs lift.`
            : "Roll out wings level.",
      },
    ];
    if (turned >= 85 && absBank <= bankOut) {
      runtime.holdAccumS += dt;
      if (runtime.holdAccumS >= 5) {
        setObj(runtime, "p2", 1, true);
        runtime.phase = 2;
        runtime.holdAccumS = 0;
      }
    }
    runtime.score = 30 + Math.round((turned / 90) * 35);
    return runtime;
  }

  // Phase 2: descend to 2200 and level
  const target = 2200;
  const prog = Math.min(1, Math.max(0, (2800 - ac.altMslFt) / 600));
  setObj(runtime, "p3", prog, false);
  const iasHot = ac.iasKts > (p.iasMaxKts ?? 118);
  if (ac.altMslFt > target + altTol) {
    runtime.cues = [
      {
        id: "p3",
        severity: iasHot ? "warn" : "info",
        message: iasHot
          ? `Speed ${Math.round(ac.iasKts)} kt — don't dive it off. Reduce power.`
          : "Phase 3: descend toward 2200 ft.",
      },
    ];
    runtime.holdAccumS = 0;
  } else if (Math.abs(ac.altMslFt - target) <= altTol && Math.abs(ac.vsFpm) <= vsTol && !iasHot) {
    runtime.holdAccumS += dt;
    runtime.cues = [
      {
        id: "p3",
        severity: "info",
        message: `Level at 2200 — hold ${Math.floor(runtime.holdAccumS)}/${holdNeed}s`,
      },
    ];
    setObj(runtime, "p3", 0.5 + 0.5 * (runtime.holdAccumS / holdNeed), runtime.holdAccumS >= holdNeed);
    if (runtime.holdAccumS >= holdNeed) {
      setObj(runtime, "p3", 1, true);
      runtime.score = Math.max(runtime.score, 90);
      pass(runtime, `Passed Combined Maneuvers — score ${Math.max(runtime.score, 90)}.`);
    }
  } else {
    runtime.cues = [{ id: "p3", severity: "hint", message: "Capture 2200 ft and level off without overspeeding." }];
  }
  runtime.score = Math.max(runtime.score, 65 + Math.round(prog * 25));
  return runtime;
}

function updateAxisDemo(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const need = runtime.def.params.axisHoldSeconds ?? 2;
  const c = snap.controls;
  const ac = snap.aircraft;
  if (hardFailCheck(runtime, snap, runtime.def.params.targetAltMslFt ?? 2500)) return runtime;

  // phase 0 pitch, 1 roll, 2 yaw
  const phases = [
    {
      id: "pitch",
      cue: "Pitch: hold nose up (S) then nose down (W), ~2s each.",
      up: () => c.pitch > 0.4,
      down: () => c.pitch < -0.4,
      upKey: "pitchUp",
      downKey: "pitchDown",
    },
    {
      id: "roll",
      cue: "Roll: hold right (D) then left (A), ~2s each.",
      up: () => c.roll > 0.4,
      down: () => c.roll < -0.4,
      upKey: "rollR",
      downKey: "rollL",
    },
    {
      id: "yaw",
      cue: "Rudder: hold right (E) then left (Q), ~2s each.",
      up: () => c.yaw > 0.4,
      down: () => c.yaw < -0.4,
      upKey: "yawR",
      downKey: "yawL",
    },
  ] as const;

  const ph = Math.min(runtime.phase, 2);
  const spec = phases[ph]!;

  if (spec.up()) runtime.phaseData[spec.upKey] = (runtime.phaseData[spec.upKey] ?? 0) + dt;
  if (spec.down()) runtime.phaseData[spec.downKey] = (runtime.phaseData[spec.downKey] ?? 0) + dt;

  const upDone = (runtime.phaseData[spec.upKey] ?? 0) >= need;
  const downDone = (runtime.phaseData[spec.downKey] ?? 0) >= need;
  const done = upDone && downDone;
  setObj(runtime, spec.id, ((upDone ? 0.5 : 0) + (downDone ? 0.5 : 0)), done);

  // mark previous complete
  for (let i = 0; i < ph; i++) {
    setObj(runtime, phases[i]!.id, 1, true);
  }

  runtime.cues = [
    {
      id: "axis",
      severity: "info",
      message: done ? "Nice — next axis coming up…" : spec.cue,
    },
  ];

  if (done && runtime.phase < 2) {
    runtime.phase += 1;
  } else if (done && runtime.phase >= 2) {
    runtime.score = 90;
    pass(runtime, "Passed Controls in Motion — you felt all three axes.");
  }

  if (ac.stallWarning) {
    runtime.cues.push({ id: "stall", severity: "warn", message: "Easy — lower the nose a little." });
  }

  runtime.score = Math.round(
    (((runtime.phaseData.pitchUp ?? 0) >= need ? 1 : 0) +
      ((runtime.phaseData.pitchDown ?? 0) >= need ? 1 : 0) +
      ((runtime.phaseData.rollL ?? 0) >= need ? 1 : 0) +
      ((runtime.phaseData.rollR ?? 0) >= need ? 1 : 0) +
      ((runtime.phaseData.yawL ?? 0) >= need ? 1 : 0) +
      ((runtime.phaseData.yawR ?? 0) >= need ? 1 : 0)) *
      (100 / 6),
  );

  return runtime;
}

function updateEnergy(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = runtime.def.params;
  const target = p.targetAltMslFt ?? runtime.def.initial.altMslFt;
  if (hardFailCheck(runtime, snap, target)) return runtime;

  const ac = snap.aircraft;
  const dropNeed = p.energyDropKts ?? 18;
  const riseNeed = p.energyRiseKts ?? 18;
  if (runtime.phaseData.startIas === undefined) {
    runtime.phaseData.startIas = ac.iasKts;
  }
  const startIas = runtime.phaseData.startIas;

  if (runtime.phase === 0) {
    const dropped = Math.max(0, startIas - ac.iasKts);
    const pitchingUp = ac.pitchDeg > 4 || ac.vsFpm > 250 || snap.controls.pitch > 0.2;
    setObj(runtime, "bleed", clamp01(dropped / dropNeed), dropped >= dropNeed);
    runtime.score = Math.round((dropped / dropNeed) * 30);
    if (dropped >= dropNeed && pitchingUp) {
      runtime.phase = 1;
      runtime.phaseData.minIas = ac.iasKts;
      runtime.cues = [{ id: "e1", severity: "info", message: "Speed is down — now lower the nose and let it build." }];
      return runtime;
    }
    runtime.cues = [
      {
        id: "e0",
        severity: pitchingUp ? "info" : "hint",
        message: pitchingUp
          ? `Good — speed ${Math.round(ac.iasKts)} kt (need −${dropNeed} from ${Math.round(startIas)}).`
          : "Raise the nose (S). Leave the throttle. Watch airspeed fall as you climb.",
      },
    ];
    if (ac.stallWarning) {
      runtime.cues.push({ id: "stall", severity: "warn", message: "That's enough nose-up — don't stall. Ease forward." });
    }
    return runtime;
  }

  if (runtime.phase === 1) {
    runtime.phaseData.minIas = Math.min(runtime.phaseData.minIas ?? ac.iasKts, ac.iasKts);
    const gained = Math.max(0, ac.iasKts - (runtime.phaseData.minIas ?? ac.iasKts));
    const pitchingDown = ac.pitchDeg < -2 || ac.vsFpm < -200 || snap.controls.pitch < -0.15;
    setObj(runtime, "bleed", 1, true);
    setObj(runtime, "gain", clamp01(gained / riseNeed), gained >= riseNeed);
    runtime.score = 30 + Math.round((gained / riseNeed) * 35);
    if (gained >= riseNeed && pitchingDown) {
      runtime.phase = 2;
      runtime.holdAccumS = 0;
      runtime.cues = [{ id: "e2", severity: "info", message: "Speed is back — recapture altitude and level off." }];
      return runtime;
    }
    runtime.cues = [
      {
        id: "e1",
        severity: pitchingDown ? "info" : "hint",
        message: pitchingDown
          ? `Building — ${Math.round(ac.iasKts)} kt (need +${riseNeed} from the low).`
          : "Lower the nose (W). Height turns back into airspeed.",
      },
    ];
    return runtime;
  }

  const altOk = Math.abs(ac.altMslFt - target) <= (p.altToleranceFt ?? 140);
  const vsOk = Math.abs(ac.vsFpm) <= 220;
  const bankOk = Math.abs(ac.bankDeg) <= (p.bankToleranceDeg ?? 15);
  setObj(runtime, "bleed", 1, true);
  setObj(runtime, "gain", 1, true);
  if (altOk && vsOk && bankOk) runtime.holdAccumS += dt;
  else runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.3);
  const need = p.holdSeconds ?? 8;
  setObj(runtime, "recapture", runtime.holdAccumS / need, runtime.holdAccumS >= need);
  runtime.cues = [
    {
      id: "e2",
      severity: altOk ? "info" : "hint",
      message: altOk
        ? vsOk
          ? `Level — hold ${Math.floor(runtime.holdAccumS)}/${need}s`
          : "Arrest the vertical speed — small pitch and power."
        : ac.altMslFt > target
          ? "A bit high — ease down to the target."
          : "Climb back to the target altitude.",
    },
  ];
  runtime.score = 65 + Math.round(35 * Math.min(1, runtime.holdAccumS / need));
  if (runtime.holdAccumS >= need) pass(runtime, `Passed Energy Trade — you felt the speed/height swap. Score ${runtime.score}.`);
  return runtime;
}

function updateStallRecovery(runtime: LessonRuntime, snap: SimSnapshot, dt: number): LessonRuntime {
  const p = runtime.def.params;
  const startAlt = runtime.def.initial.altMslFt;
  if (hardFailCheck(runtime, snap, startAlt)) return runtime;

  const ac = snap.aircraft;
  const warnNeed = p.stallHoldSeconds ?? 0.8;
  const maxLoss = p.maxAltLossFt ?? 350;
  const flyIasMin = p.iasMinKts ?? 75;
  const flyIasMax = p.iasMaxKts ?? 120;

  if (runtime.phaseData.peakAlt === undefined) runtime.phaseData.peakAlt = ac.altMslFt;
  runtime.phaseData.peakAlt = Math.max(runtime.phaseData.peakAlt, ac.altMslFt);

  if (runtime.phase === 0) {
    if (ac.stallWarning) runtime.holdAccumS += dt;
    else runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.2);
    setObj(runtime, "warn", clamp01(runtime.holdAccumS / warnNeed), runtime.holdAccumS >= warnNeed);
    runtime.score = Math.round((runtime.holdAccumS / warnNeed) * 30);
    runtime.cues = [
      {
        id: "s0",
        severity: ac.stallWarning ? "warn" : "hint",
        message: ac.stallWarning
          ? `Stall warning — hold it ${runtime.holdAccumS.toFixed(1)}/${warnNeed}s, then recover.`
          : "Idle (Ctrl) and raise the nose (S) until the stall warning sounds.",
      },
    ];
    if (runtime.holdAccumS >= warnNeed) {
      runtime.phase = 1;
      runtime.phaseData.breakAlt = ac.altMslFt;
      runtime.holdAccumS = 0;
    }
    return runtime;
  }

  const breakAlt = runtime.phaseData.breakAlt ?? startAlt;
  const altLost = Math.max(0, breakAlt - ac.altMslFt);
  if (altLost > maxLoss + 80) {
    fail(runtime, `Altitude loss ${Math.round(altLost)} ft exceeded the ${maxLoss} ft limit. Reset and recover sooner.`);
    return runtime;
  }

  if (runtime.phase === 1) {
    const noseDown = snap.controls.pitch < -0.12 || ac.pitchDeg < 4;
    const powerOn = snap.controls.throttle >= 0.45;
    const warningGone = !ac.stallWarning;
    const flying = ac.iasKts >= 68;
    if (noseDown) runtime.phaseData.nose = 1;
    if (powerOn) runtime.phaseData.pwr = 1;
    const recoverProg = (runtime.phaseData.nose ?? 0) * 0.4 + (runtime.phaseData.pwr ?? 0) * 0.3 + (warningGone && flying ? 0.3 : 0);
    setObj(runtime, "warn", 1, true);
    setObj(runtime, "recover", recoverProg, recoverProg >= 0.95);
    runtime.score = 30 + Math.round(recoverProg * 35);
    runtime.cues = [
      {
        id: "s1",
        severity: warningGone ? "info" : "warn",
        message: !noseDown
          ? "Recover — lower the nose first (W). Reducing AoA is the priority."
          : !powerOn
            ? "Nose is down — now add power (Shift)."
            : !warningGone
              ? "Keep the nose down until the warning stops."
              : `Recovering — ${Math.round(altLost)} / ${maxLoss} ft lost.`,
      },
    ];
    if (recoverProg >= 0.95 && flying) {
      runtime.phase = 2;
      runtime.holdAccumS = 0;
    }
    return runtime;
  }

  const iasOk = ac.iasKts >= flyIasMin && ac.iasKts <= flyIasMax;
  const bankOk = Math.abs(ac.bankDeg) <= (p.bankToleranceDeg ?? 14);
  const vsOk = ac.vsFpm > -400;
  const wings = bankOk && !ac.stallWarning;
  setObj(runtime, "warn", 1, true);
  setObj(runtime, "recover", 1, true);
  if (iasOk && wings && vsOk) runtime.holdAccumS += dt;
  else runtime.holdAccumS = Math.max(0, runtime.holdAccumS - dt * 0.25);
  const need = p.holdSeconds ?? 6;
  setObj(runtime, "flyaway", runtime.holdAccumS / need, runtime.holdAccumS >= need);
  runtime.cues = [
    {
      id: "s2",
      severity: ac.stallWarning ? "warn" : "info",
      message: !wings
        ? "Wings level — don't climb back into a secondary stall."
        : !iasOk
          ? `Get ${flyIasMin}–${flyIasMax} kt and stay there.`
          : `Stable fly-away — ${Math.floor(runtime.holdAccumS)}/${need}s (${Math.round(altLost)} ft lost).`,
    },
  ];
  runtime.score = 70 + Math.round(30 * Math.min(1, runtime.holdAccumS / need));
  if (runtime.holdAccumS >= need) {
    const bonus = altLost <= maxLoss * 0.6 ? 5 : 0;
    runtime.score = Math.min(100, runtime.score + bonus);
    pass(runtime, `Passed stall recovery — ${Math.round(altLost)} ft lost. Score ${runtime.score}.`);
  }
  return runtime;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
