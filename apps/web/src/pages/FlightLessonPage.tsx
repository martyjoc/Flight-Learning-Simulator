import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { SIM_DT, SIM_HZ } from "@fls/config";
import { KeyboardMouseInput } from "@fls/input";
import {
  activeInitial,
  activeMode,
  activeParams,
  createLessonRuntime,
  getFlightLesson,
  isLessonUnlocked,
  nextRecommendedLesson,
  restartCurrentStage,
  updateLesson,
  type FlightInitial,
  type LessonRuntime,
} from "@fls/lesson-engine";
import {
  courseForLesson,
  createCourseTracker,
  createInitialAircraft,
  createSimWorld,
  enuAlongRight,
  hoopNavHint,
  setControls,
  stepCourseTracker,
  stepSim,
  type CourseTracker,
  type SimWorld,
} from "@fls/sim-core";
import { recordLessonResult, type ProgressState } from "@fls/progress";
import { FlightScene } from "../flight/FlightScene";
import { HoopMovingMap } from "../flight/HoopMovingMap";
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
  const courseTrackerRef = useRef<CourseTracker | null>(null);
  const pausedRef = useRef(true);
  const briefingRef = useRef(true);
  const terminalPublishedRef = useRef(false);
  const [paused, setPaused] = useState(true);
  const [briefingOpen, setBriefingOpen] = useState(true);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizDone, setQuizDone] = useState(false);
  const [quizPassed, setQuizPassed] = useState(() => !getFlightLesson(lessonId ?? "")?.preflightQuiz);
  const [lesson, setLesson] = useState<LessonRuntime | null>(null);
  const [hud, setHud] = useState({
    alt: 0,
    ias: 0,
    hdg: 0,
    vs: 0,
    bank: 0,
    pitch: 0,
    throttle: 0,
    flaps: 0,
    slip: 0,
    stall: false,
    rwyLat: 0,
    rwyAlong: 0,
    hoopName: "",
    hoopDistM: 0,
    hoopRelDeg: 0,
    hoopAltFt: 0,
    hoopPassed: 0,
    hoopTotal: 0,
    hoopNext: 0,
    hoopLamp: "off" as HoopLamp,
    hoop2Name: "",
    hoop2DistM: 0,
    hoop2RelDeg: 0,
    hoopOwnX: 0,
    hoopOwnZ: 0,
    hoopNextX: 0,
    hoopNextZ: 0,
    hoopAfterX: 0,
    hoopAfterZ: 0,
    hoopHasAfter: false,
  });

  function courseIdOf(runtime: LessonRuntime | null): string {
    if (!def) return "";
    return (runtime ? activeParams(runtime).courseId : def.params.courseId) ?? def.id;
  }

  const spawnWorld = useCallback((initial: FlightInitial) => {
    const ac = createInitialAircraft({
      altMslFt: initial.altMslFt,
      iasKts: initial.iasKts,
      headingTrueDeg: initial.headingTrueDeg,
      onGround: initial.onGround ?? false,
      xM: initial.xM ?? 500,
      zM: initial.zM ?? 800,
      bankDeg: initial.bankDeg,
      pitchDeg: initial.pitchDeg,
    });
    const world = createSimWorld({
      aircraft: ac,
      stabilityAssist: initial.stabilityAssist,
      groundElevMslM: 30,
      groundEnabled: true,
      practiceLevel: progress?.settings.practiceLevel ?? "easy",
      wind: {
        fromDegTrue: initial.windFromDegTrue ?? 0,
        speedKts: initial.windSpeedKts ?? 0,
        gustKts: initial.windGustKts ?? 0,
      },
    });
    setControls(world, { throttle: initial.throttle, pitch: 0 });
    return world;
  }, [progress?.settings.practiceLevel]);

  useEffect(() => {
    setQuizIndex(0);
    setQuizScore(0);
    setQuizDone(false);
    setQuizPassed(!def?.preflightQuiz);
    setBriefingOpen(true);
    briefingRef.current = true;
  }, [def?.id, def?.preflightQuiz]);

  const bootstrapWorld = useCallback(() => {
    if (!def) return null;
    const runtime = createLessonRuntime(def, {
      practiceLevel: progress?.settings.practiceLevel ?? "easy",
    });
    const world = spawnWorld(activeInitial(runtime));
    worldRef.current = world;
    lessonRef.current = runtime;
    setLesson({
      ...runtime,
      objectives: runtime.objectives.map((o) => ({ ...o })),
    });
    return world;
  }, [def, spawnWorld]);

  useEffect(() => {
    if (!disclaimerReady || !def || !unlocked) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const course = courseForLesson(courseIdOf(createLessonRuntime(def)));
    courseTrackerRef.current = course ? createCourseTracker(course) : null;
    if (course) {
      setHud((h) => ({
        ...h,
        hoopTotal: course.hoops.length,
        hoopName: course.hoops[0]?.name ?? "",
        hoopNext: 0,
        hoopPassed: 0,
      }));
    }
    const scene = new FlightScene(canvas, { course });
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
    let lastSpawnSeq = lessonRef.current?.stageSpawnSeq ?? 0;
    const hoopLampHold = { mode: "off" as HoopLamp, until: 0 };
    terminalPublishedRef.current = false;

    const publishLessonUi = (w: SimWorld, runtime: LessonRuntime, atMs = performance.now()) => {
      setHud({
        alt: w.aircraft.altMslFt,
        ias: w.aircraft.iasKts,
        hdg: w.aircraft.headingTrueDeg,
        vs: w.aircraft.vsFpm,
        bank: w.aircraft.bankDeg,
        pitch: w.aircraft.pitchDeg,
        throttle: w.controls.throttle,
        flaps: w.controls.flaps,
        slip: Math.max(-1, Math.min(1, (w.aircraft.sideslipDeg ?? 0) / 10)),
        stall: w.aircraft.stallWarning,
        ...(() => {
          const r = enuAlongRight(w.aircraft.position.x, w.aircraft.position.z, 60);
          return { rwyLat: r.rightM, rwyAlong: r.alongM };
        })(),
        ...hoopHudFromTracker(
          courseTrackerRef.current,
          w.aircraft.position,
          w.aircraft.headingTrueDeg,
          hoopLampAt(hoopLampHold, atMs, courseTrackerRef.current, w.aircraft.position),
        ),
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
        if (pausedRef.current || briefingRef.current || lessonRef.current?.stageIntro) {
          horn.setActive(false);
          scene.syncAircraft(worldRef.current!.aircraft);
          if (courseTrackerRef.current) {
            scene.syncHoops(courseTrackerRef.current, worldRef.current!.aircraft);
          }
          scene.render();
          if (lessonRef.current?.stageIntro) publishLessonUi(worldRef.current!, lessonRef.current);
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
            const spawned = lessonRef.current;
            if (spawned.stageSpawnSeq !== lastSpawnSeq) {
              lastSpawnSeq = spawned.stageSpawnSeq;
              const nextWorld = spawnWorld(activeInitial(spawned));
              worldRef.current = nextWorld;
              const nextCourse = courseForLesson(courseIdOf(spawned));
              courseTrackerRef.current = nextCourse ? createCourseTracker(nextCourse) : null;
              input.setThrottle(activeInitial(spawned).throttle);
              scene.syncAircraft(nextWorld.aircraft);
              if (courseTrackerRef.current) scene.syncHoops(courseTrackerRef.current, nextWorld.aircraft);
              if (spawned.stageIntro) acc = 0;
            }
          }
          if (courseTrackerRef.current) {
            const ev = stepCourseTracker(courseTrackerRef.current, w.aircraft.position);
            if (ev) {
              hoopLampHold.mode = ev.type === "pass" ? "pass" : "miss";
              hoopLampHold.until = now + 1400;
              if (lessonRef.current) publishLessonUi(w, lessonRef.current, now);
            }
          }
          acc -= SIM_DT;
          steps++;
        }

        scene.syncAircraft(w.aircraft);
        if (courseTrackerRef.current) {
          scene.syncHoops(courseTrackerRef.current, w.aircraft);
        }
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
        if (
          lessonRef.current?.status === "passed" ||
          lessonRef.current?.status === "failed" ||
          lessonRef.current?.stageIntro
        ) {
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
        holdNeedS: activeParams(lesson).holdSeconds ?? activeParams(lesson).stallHoldSeconds ?? 0,
        mode: activeMode(lesson),
        samples: lesson.samples,
        targetAltMslFt:
          activeParams(lesson).targetAltMslFt ??
          activeParams(lesson).captureAltMslFt ??
          activeInitial(lesson).altMslFt,
        correction: lesson.correction,
        objectives: lesson.objectives,
        failMessage: lesson.cues[0]?.message,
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

  function startNextPart() {
    const runtime = lessonRef.current;
    if (!runtime) return;
    runtime.stageIntro = undefined;
    hornRef.current?.unlock();
    briefingRef.current = false;
    setBriefingOpen(false);
    pausedRef.current = false;
    setPaused(false);
    setLesson({
      ...runtime,
      stageIntro: undefined,
      objectives: runtime.objectives.map((o) => ({ ...o })),
      cues: [...runtime.cues],
    });
  }

  function retryThisBit() {
    const runtime = lessonRef.current;
    if (!runtime || !def) return;
    restartCurrentStage(runtime);
    const world = spawnWorld(activeInitial(runtime));
    worldRef.current = world;
    const course = courseForLesson(courseIdOf(runtime));
    courseTrackerRef.current = course ? createCourseTracker(course) : null;
    sceneRef.current?.syncAircraft(world.aircraft);
    if (courseTrackerRef.current) sceneRef.current?.syncHoops(courseTrackerRef.current, world.aircraft);
    inputRef.current?.setThrottle(activeInitial(runtime).throttle);
    terminalPublishedRef.current = false;
    briefingRef.current = false;
    setBriefingOpen(false);
    pausedRef.current = false;
    setPaused(false);
    setLesson({
      ...runtime,
      objectives: runtime.objectives.map((o) => ({ ...o })),
      cues: [...runtime.cues],
    });
  }

  function resetLesson() {
    const world = bootstrapWorld();
    if (!world || !def) return;
    const course = courseForLesson(courseIdOf(lessonRef.current));
    courseTrackerRef.current = course ? createCourseTracker(course) : null;
    sceneRef.current?.syncAircraft(world.aircraft);
    if (courseTrackerRef.current) {
      sceneRef.current?.syncHoops(courseTrackerRef.current, world.aircraft);
    }
    inputRef.current?.setThrottle(activeInitial(lessonRef.current ?? createLessonRuntime(def)).throttle);
    briefingRef.current = true;
    terminalPublishedRef.current = false;
    setQuizIndex(0);
    setQuizScore(0);
    setQuizDone(false);
    setQuizPassed(!def.preflightQuiz);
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
      flaps: 0,
      slip: 0,
      stall: false,
      rwyLat: 0,
      rwyAlong: 0,
      hoopName: "",
      hoopDistM: 0,
      hoopRelDeg: 0,
      hoopAltFt: 0,
      hoopPassed: 0,
      hoopTotal: courseTrackerRef.current?.course.hoops.length ?? 0,
      hoopNext: 0,
      hoopLamp: "off",
      hoop2Name: "",
      hoop2DistM: 0,
      hoop2RelDeg: 0,
      hoopOwnX: world.aircraft.position.x,
      hoopOwnZ: world.aircraft.position.z,
      hoopNextX: 0,
      hoopNextZ: 0,
      hoopAfterX: 0,
      hoopAfterZ: 0,
      hoopHasAfter: false,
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
            {(progress?.settings.practiceLevel ?? "easy") !== "easy" && (
            <div
              className="slip"
              title="E = right rudder = nose right. Q = left rudder = nose left. Chase the ball."
            >
              <span className="slip-label">SLIP</span>
              <div className="slip-row">
                <span className="slip-pedal">Q</span>
                <div className="slip-track">
                  <span className="slip-center" />
                  <span className="slip-dot" style={{ transform: `translateX(${hud.slip * 13}px)` }} />
                </div>
                <span className="slip-pedal">E</span>
              </div>
            </div>
            )}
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
            <div className={`readout ${hud.flaps < 0.5 ? "" : "ias-ok"}`} title="F cycles 0 / 10 / 20 / 30">
              <span className="label">FLAPS</span>
              {Math.round(hud.flaps * 3) * 10}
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
        </div>
          <div className="hud-panel coach">
            {hud.hoopTotal > 0 && (
              <div className="hoop-nav-row">
                <div
                  className="hoop-lights"
                  role="status"
                  aria-live="polite"
                  aria-label={hoopLampLabel(hud.hoopLamp)}
                  title={hoopLampLabel(hud.hoopLamp)}
                >
                  <span className={`hoop-lamp red ${hud.hoopLamp === "miss" ? "on" : ""}`} />
                  <span className={`hoop-lamp amber ${hud.hoopLamp === "approach" ? "on" : ""}`} />
                  <span className={`hoop-lamp green ${hud.hoopLamp === "pass" ? "on" : ""}`} />
                </div>
                <p className={`cue ${Math.abs(hud.hoopRelDeg) > 25 ? "hint" : "info"} hoop-nav`}>
                  <span className="hoop-nav-label">
                    Ring {Math.min(hud.hoopNext + 1, hud.hoopTotal)}/{hud.hoopTotal}
                    {hud.hoopPassed > 0 ? ` · ${hud.hoopPassed} through` : ""}
                  </span>
                  {hud.hoopName
                    ? ` ${hud.hoopName} · ${formatHoopDist(hud.hoopDistM)} · ${formatHoopRel(hud.hoopRelDeg)} · ${formatHoopAlt(hud.hoopAltFt)}`
                    : " Course complete"}
                  {hud.hoop2Name ? (
                    <span className="hoop-nav-then">
                      {" "}
                      Then {hud.hoop2Name} · {formatHoopDist(hud.hoop2DistM)} · {formatHoopRel(hud.hoop2RelDeg)}
                    </span>
                  ) : null}
                </p>
              </div>
            )}
            {hud.stall && (
              <p className="cue warn stall-banner" role="alert">
                STALL HORN — lower the nose (W)
              </p>
            )}
            {(lesson?.cues ?? []).slice(0, 2).map((c) => (
              <p key={c.id + c.message} className={`cue ${c.severity}`}>
                {c.message}
              </p>
            ))}
          </div>

        <div className="gps-map-slot">
          {hud.hoopTotal > 0 && hud.hoopName ? (
            <HoopMovingMap
              ownX={hud.hoopOwnX}
              ownZ={hud.hoopOwnZ}
              headingTrueDeg={hud.hdg}
              next={{ x: hud.hoopNextX, z: hud.hoopNextZ, name: hud.hoopName }}
              after={hud.hoopHasAfter ? { x: hud.hoopAfterX, z: hud.hoopAfterZ, name: hud.hoop2Name } : null}
            />
          ) : null}
        </div>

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
          <div className="hud-panel hud-actions">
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

      {briefingOpen && def.preflightQuiz && !quizPassed && (
        <div className="overlay-center">
          <div className="overlay-card">
            <h2>{def.preflightQuiz.title}</h2>
            {!quizDone ? (
              <>
                <p className="muted">
                  Question {quizIndex + 1} of {def.preflightQuiz.questions.length}
                </p>
                <p>{def.preflightQuiz.questions[quizIndex]?.q}</p>
                <div className="actions" style={{ flexDirection: "column", alignItems: "stretch" }}>
                  {def.preflightQuiz.questions[quizIndex]?.options.map((opt, i) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        const q = def.preflightQuiz!.questions[quizIndex]!;
                        const nextScore = quizScore + (i === q.answer ? 1 : 0);
                        setQuizScore(nextScore);
                        if (quizIndex + 1 >= def.preflightQuiz!.questions.length) {
                          setQuizDone(true);
                          if (nextScore / def.preflightQuiz!.questions.length >= def.preflightQuiz!.passFraction) {
                            setQuizPassed(true);
                          }
                        } else {
                          setQuizIndex((n) => n + 1);
                        }
                      }}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <p>
                  You scored {quizScore}/{def.preflightQuiz.questions.length}. Need{" "}
                  {Math.ceil(def.preflightQuiz.passFraction * def.preflightQuiz.questions.length)} to fly.
                </p>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    setQuizIndex(0);
                    setQuizScore(0);
                    setQuizDone(false);
                  }}
                >
                  Try the questions again
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {briefingOpen && quizPassed && (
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
            {def.stages && def.stages.length > 1 ? (
              <p className="muted" style={{ fontSize: "0.85rem" }}>
                {def.stages.length} points this round
                {def.stages.map((s) => ` · ${s.label}`).join("")}
              </p>
            ) : null}
            <p className="muted" style={{ fontSize: "0.85rem" }}>
              {isSandbox ? "Sandbox · " : ""}
              {progress?.settings.practiceLevel === "easy"
                ? "Easy — bank turns you; flaps and rudder optional."
                : progress?.settings.practiceLevel === "medium"
                  ? "Medium — landing flaps on; rudder coached."
                  : "Advanced — flaps required; keep the slip ball in."}{" "}
              · assist {Math.round(def.initial.stabilityAssist * 100)}%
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
            <h2>{lesson.status === "passed" ? "Round complete" : "Not this time"}</h2>
            <p>
              Score <strong>{lesson.score}</strong>
              {lesson.status === "passed" ? " — you had the points that matter." : ""}
            </p>
            {lesson.correction ? (
              <div className="card" style={{ margin: "0.75rem 0" }}>
                <p style={{ margin: "0 0 0.4rem" }}>
                  <strong>What happened.</strong> {lesson.correction.whatHappened}
                </p>
                <p style={{ margin: lesson.correction.tips?.length ? "0 0 0.4rem" : 0 }}>
                  <strong>Next time.</strong> {lesson.correction.whatToChange}
                  {lesson.correction.controls ? ` (${lesson.correction.controls})` : ""}
                </p>
                {lesson.correction.tips && lesson.correction.tips.length > 0 ? (
                  <ul className="help-list" style={{ margin: "0.35rem 0 0" }}>
                    {lesson.correction.tips.map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : (
              lesson.cues[0]?.message && <p className={`cue ${lesson.cues[0].severity}`}>{lesson.cues[0].message}</p>
            )}
            <div className="actions">
              {lesson.status === "failed" && lesson.stageRetryAvailable && (
                <button type="button" className="primary" onClick={retryThisBit}>
                  Retry this bit
                </button>
              )}
              {lesson.status === "passed" && (
                <button type="button" className="primary" onClick={() => navigate(`/lesson/${nextId}`)}>
                  Next: {nextId}
                </button>
              )}
              <button
                type="button"
                className={lesson.status === "failed" && !lesson.stageRetryAvailable ? "primary" : undefined}
                onClick={() => {
                  void persistResult().then(() => navigate(`/debrief/${def.id}`));
                }}
              >
                Why
              </button>
              <button type="button" onClick={resetLesson}>
                Retry round
              </button>
              <Link className="btn" to="/">
                Home
              </Link>
            </div>
          </div>
        </div>
      )}

      {lesson?.status === "running" && lesson.stageIntro && !briefingOpen && (
        <div className="overlay-center">
          <div className="overlay-card">
            <h2>Part {lesson.stageIntro.completedPart} complete</h2>
            <p>
              {lesson.stageIntro.completedLabel} is done. Now try Part {lesson.stageIntro.nextPart}:{" "}
              <strong>{lesson.stageIntro.nextLabel}</strong>.
            </p>
            <ul className="help-list">
              {lesson.stageIntro.briefing.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="muted" style={{ fontSize: "0.85rem" }}>
              You are back on the numbers. Assist{" "}
              {Math.round(activeInitial(lesson).stabilityAssist * 100)}%
              {activeInitial(lesson).windSpeedKts
                ? ` · wind ${activeInitial(lesson).windSpeedKts} kt from ${activeInitial(lesson).windFromDegTrue}°`
                : ""}
              .
            </p>
            <div className="actions">
              <button type="button" className="primary" onClick={startNextPart}>
                Start part {lesson.stageIntro.nextPart}
              </button>
              <button type="button" onClick={resetLesson}>
                Retry round
              </button>
            </div>
          </div>
        </div>
      )}

      {paused && !briefingOpen && !lesson?.stageIntro && lesson?.status === "running" && (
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

type HoopLamp = "off" | "approach" | "pass" | "miss";

function hoopLampAt(
  hold: { mode: HoopLamp; until: number },
  now: number,
  tracker: CourseTracker | null,
  pos: { x: number; y: number; z: number },
): HoopLamp {
  if (now < hold.until && (hold.mode === "pass" || hold.mode === "miss")) return hold.mode;
  const next = tracker?.course.hoops[tracker.nextIndex];
  if (!next || !tracker) return "off";
  const dist = hoopNavHint(next, pos, 0).distM;
  return dist < 450 ? "approach" : "off";
}

function hoopLampLabel(lamp: HoopLamp): string {
  if (lamp === "pass") return "Ring passed";
  if (lamp === "miss") return "Ring missed";
  if (lamp === "approach") return "Approaching ring";
  return "No ring event";
}

type HoopHudBits = {
  hoopName: string;
  hoopDistM: number;
  hoopRelDeg: number;
  hoopAltFt: number;
  hoopPassed: number;
  hoopTotal: number;
  hoopNext: number;
  hoopLamp: HoopLamp;
  hoop2Name: string;
  hoop2DistM: number;
  hoop2RelDeg: number;
  hoopOwnX: number;
  hoopOwnZ: number;
  hoopNextX: number;
  hoopNextZ: number;
  hoopAfterX: number;
  hoopAfterZ: number;
  hoopHasAfter: boolean;
};

function emptyHoopHud(hoopLamp: HoopLamp, extras?: Partial<HoopHudBits>): HoopHudBits {
  return {
    hoopName: "",
    hoopDistM: 0,
    hoopRelDeg: 0,
    hoopAltFt: 0,
    hoopPassed: 0,
    hoopTotal: 0,
    hoopNext: 0,
    hoopLamp,
    hoop2Name: "",
    hoop2DistM: 0,
    hoop2RelDeg: 0,
    hoopOwnX: 0,
    hoopOwnZ: 0,
    hoopNextX: 0,
    hoopNextZ: 0,
    hoopAfterX: 0,
    hoopAfterZ: 0,
    hoopHasAfter: false,
    ...extras,
  };
}

function hoopHudFromTracker(
  tracker: CourseTracker | null,
  pos: { x: number; y: number; z: number },
  headingTrueDeg: number,
  hoopLamp: HoopLamp = "off",
): HoopHudBits {
  if (!tracker) return emptyHoopHud(hoopLamp);
  const next = tracker.course.hoops[tracker.nextIndex];
  const after = tracker.course.hoops[tracker.nextIndex + 1];
  if (!next) {
    return emptyHoopHud(hoopLamp, {
      hoopPassed: tracker.passedIds.length,
      hoopTotal: tracker.course.hoops.length,
      hoopNext: tracker.nextIndex,
      hoopOwnX: pos.x,
      hoopOwnZ: pos.z,
    });
  }
  const hint = hoopNavHint(next, pos, headingTrueDeg);
  const hint2 = after ? hoopNavHint(after, pos, headingTrueDeg) : null;
  return {
    hoopName: next.name,
    hoopDistM: hint.distM,
    hoopRelDeg: hint.relativeDeg,
    hoopAltFt: hint.altDeltaFt,
    hoopPassed: tracker.passedIds.length,
    hoopTotal: tracker.course.hoops.length,
    hoopNext: tracker.nextIndex,
    hoopLamp,
    hoop2Name: after?.name ?? "",
    hoop2DistM: hint2?.distM ?? 0,
    hoop2RelDeg: hint2?.relativeDeg ?? 0,
    hoopOwnX: pos.x,
    hoopOwnZ: pos.z,
    hoopNextX: next.position.x,
    hoopNextZ: next.position.z,
    hoopAfterX: after?.position.x ?? 0,
    hoopAfterZ: after?.position.z ?? 0,
    hoopHasAfter: Boolean(after),
  };
}

function formatHoopDist(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}

function formatHoopRel(deg: number): string {
  if (Math.abs(deg) < 8) return "ahead";
  return deg > 0 ? `${Math.round(deg)}° right` : `${Math.round(-deg)}° left`;
}

function formatHoopAlt(ft: number): string {
  if (Math.abs(ft) < 40) return "level";
  return ft > 0 ? `${Math.round(ft)} ft above` : `${Math.round(-ft)} ft below`;
}
