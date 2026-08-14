import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { SIM_DT, SIM_HZ } from "@fls/config";
import { KeyboardMouseInput } from "@fls/input";
import {
  createLessonRuntime,
  getFlightLesson,
  isLessonUnlocked,
  nextRecommendedLesson,
  updateLesson,
  type LessonRuntime,
} from "@fls/lesson-engine";
import {
  createInitialAircraft,
  createSimWorld,
  enuAlongRight,
  setControls,
  stepSim,
  type SimWorld,
} from "@fls/sim-core";
import { recordLessonResult, type ProgressState } from "@fls/progress";
import { FlightScene } from "../flight/FlightScene";
import { StallHorn } from "../flight/StallHorn";

interface Props {
  progress: ProgressState | null;
  onProgressChange: (p: ProgressState) => void;
  disclaimerReady: boolean;
}

export function FlightLessonPage({ progress, onProgressChange, disclaimerReady }: Props) {
  const { lessonId } = useParams();
  const navigate = useNavigate();
  const def = lessonId ? getFlightLesson(lessonId) : undefined;
  const unlocked = def ? isLessonUnlocked(progress, def.id) : false;
  const isSandbox = def?.kind === "sandbox";

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<FlightScene | null>(null);
  const worldRef = useRef<SimWorld | null>(null);
  const lessonRef = useRef<LessonRuntime | null>(null);
  const inputRef = useRef<KeyboardMouseInput | null>(null);
  const hornRef = useRef<StallHorn | null>(null);
  const pausedRef = useRef(true);
  const briefingRef = useRef(true);
  const terminalPublishedRef = useRef(false);
  const [paused, setPaused] = useState(true);
  const [briefingOpen, setBriefingOpen] = useState(true);
  const [lesson, setLesson] = useState<LessonRuntime | null>(null);
  const [hud, setHud] = useState({
    alt: 0,
    ias: 0,
    hdg: 0,
    vs: 0,
    bank: 0,
    pitch: 0,
    throttle: 0,
    stall: false,
    rwyLat: 0,
    rwyAlong: 0,
  });

  const bootstrapWorld = useCallback(() => {
    if (!def) return null;
    const ac = createInitialAircraft({
      altMslFt: def.initial.altMslFt,
      iasKts: def.initial.iasKts,
      headingTrueDeg: def.initial.headingTrueDeg,
      onGround: def.initial.onGround ?? false,
      xM: def.initial.xM ?? 500,
      zM: def.initial.zM ?? 800,
      bankDeg: def.initial.bankDeg,
      pitchDeg: def.initial.pitchDeg,
    });
    const world = createSimWorld({
      aircraft: ac,
      stabilityAssist: def.initial.stabilityAssist,
      groundElevMslM: 30,
      groundEnabled: true,
      wind: {
        fromDegTrue: def.initial.windFromDegTrue ?? 0,
        speedKts: def.initial.windSpeedKts ?? 0,
        gustKts: def.initial.windGustKts ?? 0,
      },
    });
    setControls(world, { throttle: def.initial.throttle, pitch: 0 });
    worldRef.current = world;
    const runtime = createLessonRuntime(def);
    lessonRef.current = runtime;
    setLesson({
      ...runtime,
      objectives: runtime.objectives.map((o) => ({ ...o })),
    });
    return world;
  }, [def]);

  useEffect(() => {
    if (!disclaimerReady || !def || !unlocked) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const scene = new FlightScene(canvas, {
      ghostCircuit: def.id === "M3-L02" || def.id === "M3-L03" || def.id === "M3-L04",
    });
    sceneRef.current = scene;
    const world = bootstrapWorld();
    if (!world) return;
    scene.syncAircraft(world.aircraft);

    const input = new KeyboardMouseInput();
    input.attach();
    input.setThrottle(def.initial.throttle);
    inputRef.current = input;

    const horn = new StallHorn();
    hornRef.current = horn;

    let acc = 0;
    let last = performance.now();
    let raf = 0;
    let hudFrame = 0;
    terminalPublishedRef.current = false;

    const publishLessonUi = (w: SimWorld, runtime: LessonRuntime) => {
      setHud({
        alt: w.aircraft.altMslFt,
        ias: w.aircraft.iasKts,
        hdg: w.aircraft.headingTrueDeg,
        vs: w.aircraft.vsFpm,
        bank: w.aircraft.bankDeg,
        pitch: w.aircraft.pitchDeg,
        throttle: w.controls.throttle,
        stall: w.aircraft.stallWarning,
        ...(() => {
          const r = enuAlongRight(w.aircraft.position.x, w.aircraft.position.z, 60);
          return { rwyLat: r.rightM, rwyAlong: r.alongM };
        })(),
      });
      setLesson({
        ...runtime,
        objectives: runtime.objectives.map((o) => ({ ...o })),
        cues: [...runtime.cues],
        samples: runtime.status === "passed" || runtime.status === "failed" ? runtime.samples : [],
      });
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      try {
        const frameDt = Math.min(0.05, (now - last) / 1000);
        last = now;

        // Freeze sim after pass/fail, but keep rendering so the view never dies.
        if (pausedRef.current || briefingRef.current) {
          horn.setActive(false);
          scene.syncAircraft(worldRef.current!.aircraft);
          scene.render();
          return;
        }

        const w = worldRef.current!;
        const controls = input.sample();
        setControls(w, controls);

        acc += frameDt;
        const maxSteps = 4;
        let steps = 0;
        while (acc >= SIM_DT && steps < maxSteps) {
          stepSim(w, SIM_DT);
          const snap = {
            timeS: w.timeS,
            aircraft: w.aircraft,
            controls: w.controls,
            config: w.config,
          };
          if (lessonRef.current) {
            lessonRef.current = updateLesson(lessonRef.current, snap, SIM_DT);
          }
          acc -= SIM_DT;
          steps++;
        }

        scene.syncAircraft(w.aircraft);
        scene.render();
        const muted = typeof localStorage !== "undefined" && localStorage.getItem("fls-mute-audio") === "1";
        horn.setActive(w.aircraft.stallWarning && !muted);

        const runtime = lessonRef.current;
        const ended =
          runtime != null && (runtime.status === "passed" || runtime.status === "failed");

        hudFrame++;
        if (runtime && (hudFrame % 3 === 0 || ended)) {
          publishLessonUi(w, runtime);
        }

        if (ended && runtime && !terminalPublishedRef.current) {
          terminalPublishedRef.current = true;
          pausedRef.current = true;
          setPaused(true);
          horn.setActive(false);
        }
      } catch {
        /* keep the frame loop alive if a single sync/render hiccup occurs */
      }
    };

    raf = requestAnimationFrame(loop);

    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        // Don't toggle pause overlay after the lesson already ended.
        if (lessonRef.current?.status === "passed" || lessonRef.current?.status === "failed") {
          return;
        }
        pausedRef.current = !pausedRef.current;
        setPaused(pausedRef.current);
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      input.detach();
      horn.dispose();
      hornRef.current = null;
      scene.dispose();
      sceneRef.current = null;
    };
  }, [disclaimerReady, bootstrapWorld, def, unlocked]);

  async function persistResult() {
    if (!progress || !def || !lesson) return;
    if (isSandbox) return;
    if (lesson.status !== "passed" && lesson.status !== "failed") return;
    const next = await recordLessonResult(progress, {
      lessonId: def.id,
      status: lesson.status,
      score: lesson.score,
      completedAt: new Date().toISOString(),
      holdSeconds: lesson.holdAccumS,
    });
    onProgressChange(next);
    sessionStorage.setItem(
      `fls-debrief-${def.id}`,
      JSON.stringify({
        lessonId: def.id,
        title: def.title,
        status: lesson.status,
        score: lesson.score,
        holdAccumS: lesson.holdAccumS,
        holdNeedS: def.params.holdSeconds ?? def.params.stallHoldSeconds ?? 0,
        mode: def.mode,
        samples: lesson.samples,
        targetAltMslFt: def.params.targetAltMslFt ?? def.params.captureAltMslFt ?? def.initial.altMslFt,
      }),
    );
  }

  useEffect(() => {
    if (lesson?.status === "passed" || lesson?.status === "failed") {
      void persistResult();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson?.status]);

  if (!def) return <Navigate to="/" replace />;

  if (!unlocked) {
    return (
      <main className="page">
        <h1>Lesson locked</h1>
        <p className="muted">
          Complete earlier lessons first. Recommended: {nextRecommendedLesson(progress)}
        </p>
        <Link className="btn primary" to="/">
          Campaign home
        </Link>
      </main>
    );
  }

  function startFlying() {
    hornRef.current?.unlock();
    briefingRef.current = false;
    setBriefingOpen(false);
    pausedRef.current = false;
    setPaused(false);
  }

  function resetLesson() {
    const world = bootstrapWorld();
    if (!world || !def) return;
    sceneRef.current?.syncAircraft(world.aircraft);
    inputRef.current?.setThrottle(def.initial.throttle);
    briefingRef.current = true;
    terminalPublishedRef.current = false;
    setBriefingOpen(true);
    pausedRef.current = true;
    setPaused(true);
    setHud({
      alt: world.aircraft.altMslFt,
      ias: world.aircraft.iasKts,
      hdg: world.aircraft.headingTrueDeg,
      vs: world.aircraft.vsFpm,
      bank: world.aircraft.bankDeg,
      pitch: world.aircraft.pitchDeg,
      throttle: def.initial.throttle,
      stall: false,
      rwyLat: 0,
      rwyAlong: 0,
    });
  }

  const holdNeed = def.params.holdSeconds ?? 1;
  const holdProgress = Math.min(1, (lesson?.holdAccumS ?? 0) / holdNeed);
  const objDone = lesson?.objectives.filter((o) => o.complete).length ?? 0;
  const objTotal = lesson?.objectives.length ?? 1;
  const barProgress = isSandbox ? 1 : Math.max(holdProgress, objDone / objTotal);

  const nextId =
    lesson?.status === "passed"
      ? nextRecommendedLesson({
          lessons: {
            ...(progress?.lessons ?? {}),
            [def.id]: { status: "passed" },
          },
        })
      : nextRecommendedLesson(progress);

  return (
    <div className={`flight-layout ${hud.stall ? "stall-flash" : ""}`}>
      <div className="flight-canvas-host">
        <canvas ref={canvasRef} tabIndex={0} aria-label="Flight view" />
      </div>

      <div className="hud">
        <div className="hud-top">
          <div className="hud-panel instruments">
            <div
              className="ai-mini"
              aria-hidden
              title="Attitude — pitch and bank"
              style={{
                transform: `rotate(${-hud.bank}deg)`,
              }}
            >
              <div className="ai-horizon" style={{ transform: `translateY(${hud.pitch * 1.4}px)` }}>
                <div className="ai-sky" />
                <div className="ai-ground" />
              </div>
              <div className="ai-wings" />
            </div>
            <div className="readout">
              <span className="label">ALT ft</span>
              {Math.round(hud.alt)}
            </div>
            <div className="readout">
              <span className="label">AGL ft</span>
              {Math.max(0, Math.round(hud.alt - 99))}
            </div>
            <div className={`readout ${hud.stall ? "ias-stall" : hud.ias < 65 || hud.ias > 140 ? "ias-caution" : "ias-ok"}`}>
              <span className="label">IAS kt</span>
              {Math.round(hud.ias)}
            </div>
            <div className="readout">
              <span className="label">PITCH °</span>
              {hud.pitch >= 0 ? "+" : ""}
              {hud.pitch.toFixed(0)}
            </div>
            <div className="readout">
              <span className="label">HDG °T</span>
              {Math.round(hud.hdg).toString().padStart(3, "0")}
            </div>
            <div className={`readout ${hud.vs > 800 || hud.vs < -800 ? "ias-caution" : ""}`}>
              <span className="label">VS fpm</span>
              {Math.round(hud.vs)}
            </div>
            <div className="readout">
              <span className="label">BANK °</span>
              {hud.bank.toFixed(0)}
            </div>
            <div className={`readout ${hud.throttle < 0.08 ? "ias-caution" : ""}`}>
              <span className="label">THR</span>
              {hud.throttle < 0.02 ? "IDLE" : `${Math.round(hud.throttle * 100)}%`}
            </div>
            <div
              className={`readout ${Math.abs(hud.rwyLat) > 40 ? "ias-caution" : "ias-ok"}`}
              title="Left/right of the 06 centreline — not how far along the runway you are"
            >
              <span className="label">LAT L/R</span>
              {Math.abs(hud.rwyLat) < 8
                ? "CL"
                : `${Math.round(Math.abs(hud.rwyLat))}${hud.rwyLat > 0 ? "R" : "L"}`}
            </div>
            <div
              className={`readout ${hud.rwyAlong > -1500 && hud.rwyAlong < 800 ? "ias-caution" : ""}`}
              title="Distance along the runway to the 06 numbers — not left/right of the strip"
            >
              <span className="label">TO 06 along</span>
              {hud.rwyAlong < 0 ? Math.round(-hud.rwyAlong) : `+${Math.round(hud.rwyAlong)}`}
            </div>
          </div>
          <div className="hud-panel coach">
            {(def.mode === "circuit" || def.kind === "sandbox") && (
              <p className="cue info hud-legend">
                LAT = left/right of the strip · TO 06 = along the runway to the numbers
              </p>
            )}
            {hud.stall && (
              <p className="cue warn stall-banner" role="alert">
                STALL HORN — lower the nose (W)
              </p>
            )}
            {(lesson?.cues ?? []).slice(0, 3).map((c) => (
              <p key={c.id + c.message} className={`cue ${c.severity}`}>
                {c.message}
              </p>
            ))}
          </div>
        </div>

        <div />

        <div className="hud-bottom">
          <div className="hud-panel objectives">
            <strong>
              {def.id} · {def.title}
            </strong>
            <div className="progress-bar" aria-label="Lesson progress">
              <span style={{ width: `${barProgress * 100}%` }} />
            </div>
            <ul>
              {(lesson?.objectives ?? []).map((o) => (
                <li key={o.id} className={o.complete ? "done" : undefined}>
                  {o.complete ? "✓ " : "○ "}
                  {o.label}
                </li>
              ))}
            </ul>
          </div>
          <div className="hud-panel" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => {
                pausedRef.current = !pausedRef.current;
                setPaused(pausedRef.current);
              }}
            >
              {paused ? "Resume" : "Pause"}
            </button>
            <button type="button" onClick={resetLesson}>
              Reset
            </button>
            <Link className="btn" to="/">
              Exit
            </Link>
          </div>
        </div>
      </div>

      {briefingOpen && (
        <div className="overlay-center">
          <div className="overlay-card">
            <h2>
              {def.id}: {def.title}
            </h2>
            <ul className="help-list">
              {def.briefing.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="muted" style={{ fontSize: "0.85rem" }}>
              {isSandbox ? "Sandbox · " : ""}
              sim {SIM_HZ} Hz · assist {Math.round(def.initial.stabilityAssist * 100)}%
            </p>
            <div className="actions">
              <button type="button" className="primary" onClick={startFlying}>
                {isSandbox ? "Start free flight" : "Start flying"}
              </button>
              <Link className="btn" to="/">
                Back home
              </Link>
            </div>
          </div>
        </div>
      )}

      {!isSandbox && (lesson?.status === "passed" || lesson?.status === "failed") && (
        <div className="overlay-center">
          <div className="overlay-card">
            <h2>{lesson.status === "passed" ? "Lesson complete" : "Lesson ended"}</h2>
            <p>
              Score <strong>{lesson.score}</strong>
              {lesson.status === "passed"
                ? " — objective complete. Nice work."
                : " — reset and try again; small corrections work best."}
            </p>
            <div className="actions">
              {lesson.status === "passed" && (
                <button type="button" className="primary" onClick={() => navigate(`/lesson/${nextId}`)}>
                  Next: {nextId}
                </button>
              )}
              <button
                type="button"
                className={lesson.status === "passed" ? undefined : "primary"}
                onClick={() => {
                  void persistResult().then(() => navigate(`/debrief/${def.id}`));
                }}
              >
                View debrief
              </button>
              <button type="button" onClick={resetLesson}>
                Retry
              </button>
              <Link className="btn" to="/">
                Home
              </Link>
            </div>
          </div>
        </div>
      )}

      {paused && !briefingOpen && lesson?.status === "running" && (
        <div className="overlay-center">
          <div className="overlay-card">
            <h2>Paused</h2>
            <p className="muted">Press Esc or Resume to continue.</p>
            <div className="actions">
              <button
                type="button"
                className="primary"
                onClick={() => {
                  pausedRef.current = false;
                  setPaused(false);
                }}
              >
                Resume
              </button>
              <button type="button" onClick={resetLesson}>
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
