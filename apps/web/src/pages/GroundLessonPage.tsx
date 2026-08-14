import { useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import {
  getGroundLesson,
  isLessonUnlocked,
  nextRecommendedLesson,
} from "@fls/lesson-engine";
import { recordLessonResult, type ProgressState } from "@fls/progress";
import { CONTROL_HELP } from "@fls/input";

interface Props {
  progress: ProgressState | null;
  onProgressChange: (p: ProgressState) => void;
}

const AXES_QUESTIONS = [
  { q: "Which axis is nose up / nose down?", options: ["Pitch", "Roll", "Yaw"], answer: 0 },
  { q: "Which axis banks the wings left or right?", options: ["Pitch", "Roll", "Yaw"], answer: 1 },
  { q: "Which axis points the nose left or right (rudder)?", options: ["Pitch", "Roll", "Yaw"], answer: 2 },
  { q: "Primary control for pitch?", options: ["Yoke fore/aft", "Yoke left/right", "Rudder pedals"], answer: 0 },
  { q: "Primary control for roll?", options: ["Throttle", "Yoke left/right", "Rudder only"], answer: 1 },
];

const INSTRUMENT_QUESTIONS = [
  { q: "Which instrument shows height above sea level?", options: ["Altimeter", "ASI", "VSI"], answer: 0 },
  { q: "Which shows how fast you are flying through the air?", options: ["Heading indicator", "ASI (airspeed)", "Turn coordinator"], answer: 1 },
  { q: "Which shows climb or descent rate?", options: ["VSI", "Altimeter", "Attitude indicator"], answer: 0 },
  { q: "Which shows nose attitude and bank?", options: ["ASI", "Attitude indicator (AI)", "Altimeter"], answer: 1 },
  { q: "Which shows which way the nose is pointing (heading)?", options: ["Heading indicator", "VSI", "ASI"], answer: 0 },
  { q: "Vertical speed is usually read in…", options: ["Knots", "Feet per minute", "RPM"], answer: 1 },
  { q: "If the AI shows left wing down, you are…", options: ["Climbing", "Banked left", "Yawing only"], answer: 1 },
  { q: "A stable VSI near zero means…", options: ["Level flight (approx)", "Always stalling", "Full power"], answer: 0 },
  { q: "Airspeed too low in a climb often means…", options: ["Nose too high", "Nose too low", "Too much power always"], answer: 0 },
  { q: "Altimeter reading 2000 ft means…", options: ["2000 ft AGL always", "About 2000 ft above sea level (MSL)", "2000 kt"], answer: 1 },
];

const CROSSWIND_QUESTIONS = [
  { q: "A wind from the left on final will try to push you…", options: ["Left of the runway", "Right of the runway", "Straight up"], answer: 1 },
  { q: "Crabbing means…", options: ["Pointing the nose into the wind", "Only using more throttle", "Raising both wings"], answer: 0 },
  { q: "If the approach is drifting badly and you cannot stay lined up, you should…", options: ["Force the landing anyway", "Go around", "Close your eyes"], answer: 1 },
  { q: "A go-around starts with…", options: ["Full power, then a climb attitude", "Idle and a full stall", "Brakes in the air"], answer: 0 },
  { q: "After a bounce, the first priority is…", options: ["Shove the nose down hard", "Hold a landing attitude and decide: settle or go around", "Turn off the engine"], answer: 1 },
];

const CHECKLIST = [
  {
    id: "fuel",
    label: "Fuel — sufficient for the lesson",
    detail: "Check quantity before you even think about power.",
    why: "Fuel first. If you are not going to finish the flight, nothing else on the list matters.",
  },
  {
    id: "trim",
    label: "Trim — set for takeoff / level",
    detail: "Neutral trim for this game stage.",
    why: "Trim next so you are not fighting the stick once you start moving. Attitude comes after you know you have fuel.",
  },
  {
    id: "controls",
    label: "Controls — free and correct",
    detail: "Yoke and rudder move freely.",
    why: "Now confirm the aeroplane will answer. Full and free movement before you rely on it.",
  },
  {
    id: "flaps",
    label: "Flaps — set as required",
    detail: "Up for cruise lessons; cycle with F later.",
    why: "Configuration after the controls check, so you set flaps knowing the lever actually works.",
  },
  {
    id: "instruments",
    label: "Instruments — checked",
    detail: "ASI, altimeter, and heading look sensible.",
    why: "With the airframe set, scan the instruments you will fly on. Catch a dead ASI on the ground, not in the climb.",
  },
  {
    id: "ready",
    label: "Ready — brief complete, lookout on",
    detail: "You are prepared to start the lesson.",
    why: "Last: a deliberate ready call. The list is finished only when you decide you are actually ready.",
  },
];

export function GroundLessonPage({ progress, onProgressChange }: Props) {
  const { lessonId } = useParams();
  const navigate = useNavigate();
  const def = lessonId ? getGroundLesson(lessonId) : undefined;
  const unlocked = def ? isLessonUnlocked(progress, def.id) : false;

  const [controlPicks, setControlPicks] = useState<Record<string, boolean>>({});
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizDone, setQuizDone] = useState(false);
  const [quizMisses, setQuizMisses] = useState<string[]>([]);
  const [checklistStep, setChecklistStep] = useState(0);
  const [checklistHint, setChecklistHint] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [score, setScore] = useState(0);

  const questions = useMemo(() => {
    if (!def) return [];
    if (def.groundType === "axes-quiz") return AXES_QUESTIONS;
    if (def.groundType === "crosswind-quiz") return CROSSWIND_QUESTIONS;
    if (def.groundType === "instruments-quiz" || def.groundType === "proficiency") {
      return def.groundType === "proficiency"
        ? [...AXES_QUESTIONS.slice(0, 3), ...INSTRUMENT_QUESTIONS.slice(0, 5)]
        : INSTRUMENT_QUESTIONS;
    }
    return [];
  }, [def]);

  if (!def) return <Navigate to="/" replace />;
  if (!unlocked) {
    return (
      <main className="page">
        <h1>Lesson locked</h1>
        <p className="muted">{def.id} unlocks after earlier lessons. Follow the campaign path on Home.</p>
        <Link className="btn primary" to="/">
          Back to campaign
        </Link>
      </main>
    );
  }

  async function complete(passScore: number) {
    if (!progress || !def) return;
    const next = await recordLessonResult(progress, {
      lessonId: def.id,
      status: "passed",
      score: passScore,
      completedAt: new Date().toISOString(),
    });
    onProgressChange(next);
    setScore(passScore);
    setFinished(true);
  }

  function onControlClick(id: string) {
    setControlPicks((p) => ({ ...p, [id]: true }));
  }

  const controlsComplete = ["yoke", "rudder", "throttle"].every((k) => controlPicks[k]);

  function answerQuiz(optionIndex: number) {
    if (!def) return;
    const q = questions[quizIndex];
    if (!q) return;
    const correct = optionIndex === q.answer;
    const newScore = quizScore + (correct ? 1 : 0);
    const misses = correct ? quizMisses : [...quizMisses, q.q];
    if (!correct) setQuizMisses(misses);
    setQuizScore(newScore);
    if (quizIndex + 1 >= questions.length) {
      setQuizDone(true);
      const pct = Math.round((newScore / questions.length) * 100);
      const need =
        def.groundType === "proficiency" ? 0.85 : def.groundType === "axes-quiz" ? 1 : 0.8;
      if (newScore / questions.length >= need) {
        void complete(pct);
      }
    } else {
      setQuizIndex((i) => i + 1);
    }
  }

  function toggleChecklist(id: string) {
    const expected = CHECKLIST[checklistStep]?.id;
    if (id !== expected) {
      const next = CHECKLIST[checklistStep];
      setChecklistHint(
        next
          ? `Not yet — do “${next.label}” first. Checklists are flown in order so you do not skip a live item.`
          : null,
      );
      return;
    }
    setChecklistHint(null);
    if (checklistStep + 1 >= CHECKLIST.length) {
      void complete(100);
      return;
    }
    setChecklistStep((s) => s + 1);
  }

  const nextId = nextRecommendedLesson(
    finished && progress && def
      ? {
          lessons: {
            ...progress.lessons,
            [def.id]: { status: "passed" },
          },
        }
      : progress,
  );

  return (
    <main className="page ground-lesson">
      <p className="muted" style={{ marginBottom: "0.25rem" }}>
        {def.id} · Module {def.moduleId}
      </p>
      <h1>{def.title}</h1>
      <ul className="help-list">
        {def.briefing.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>

      {def.groundType === "welcome" && !finished && (
        <section className="card ground-card">
          <h2>Identify the primary controls</h2>
          <p className="muted">Click each control hotspot on the trainer diagram.</p>
          <div className="cockpit-hotspots">
            <div className="cockpit-silhouette" aria-hidden />
            <button
              type="button"
              className={`hotspot yoke ${controlPicks.yoke ? "done" : ""}`}
              onClick={() => onControlClick("yoke")}
            >
              Yoke / stick
              <span>Pitch &amp; roll</span>
            </button>
            <button
              type="button"
              className={`hotspot rudder ${controlPicks.rudder ? "done" : ""}`}
              onClick={() => onControlClick("rudder")}
            >
              Rudder pedals
              <span>Yaw</span>
            </button>
            <button
              type="button"
              className={`hotspot throttle ${controlPicks.throttle ? "done" : ""}`}
              onClick={() => onControlClick("throttle")}
            >
              Throttle
              <span>Power</span>
            </button>
          </div>
          <ul className="help-list">
            {CONTROL_HELP.slice(0, 4).map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <button
            type="button"
            className="primary"
            disabled={!controlsComplete}
            onClick={() => void complete(100)}
          >
            {controlsComplete ? "Continue — I understand" : "Find all three controls"}
          </button>
        </section>
      )}

      {(def.groundType === "axes-quiz" ||
        def.groundType === "instruments-quiz" ||
        def.groundType === "crosswind-quiz" ||
        def.groundType === "proficiency") &&
        !finished && (
          <section className="card ground-card">
            {!quizDone ? (
              <>
                <p className="muted">
                  Question {quizIndex + 1} of {questions.length}
                  {def.groundType === "axes-quiz" ? " · need all correct" : " · need 80%+"}
                  {def.groundType === "proficiency" ? " · need 85%+" : ""}
                </p>
                <h2>{questions[quizIndex]?.q}</h2>
                <div className="quiz-options">
                  {questions[quizIndex]?.options.map((opt, i) => (
                    <button key={opt} type="button" onClick={() => answerQuiz(i)}>
                      {opt}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h2>Not quite</h2>
                <p>
                  You scored {quizScore}/{questions.length}. Review and retry.
                </p>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    setQuizIndex(0);
                    setQuizScore(0);
                    setQuizDone(false);
                    setQuizMisses([]);
                  }}
                >
                  Retry quiz
                </button>
              </>
            )}
          </section>
        )}

      {def.groundType === "checklist" && !finished && (
        <section className="card ground-card">
          <h2>Before-flight checklist</h2>
          <p className="muted">
            Do–verify: read the highlighted item, then confirm it. You cannot skip ahead — that is how a
            real flow is flown.
          </p>
          {CHECKLIST[checklistStep] && (
            <p className="cue hint" style={{ margin: "0.75rem 0 1rem" }}>
              Now: {CHECKLIST[checklistStep].why}
            </p>
          )}
          {checklistHint && <p className="cue warn">{checklistHint}</p>}
          <ol className="checklist">
            {CHECKLIST.map((item, i) => {
              const done = i < checklistStep;
              const current = i === checklistStep;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={done ? "done" : current ? "primary" : ""}
                    onClick={() => toggleChecklist(item.id)}
                    disabled={done}
                    aria-current={current ? "step" : undefined}
                  >
                    {done ? "✓ " : current ? "→ " : "○ "}
                    {item.label}
                  </button>
                  <span className="muted">{current ? item.detail : done ? "Verified." : "Waiting."}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {finished && (
        <section className="card ground-card success-card">
          <h2>Lesson complete</h2>
          <p>
            Score <strong>{score}</strong>
            {def.groundType === "instruments-quiz" ||
            def.groundType === "axes-quiz" ||
            def.groundType === "crosswind-quiz" ||
            def.groundType === "proficiency"
              ? ` — ${quizScore}/${questions.length} correct.`
              : def.groundType === "checklist"
                ? " — you walked the flow in order, do–verify."
                : "."}{" "}
            Progress saved in this browser.
          </p>
          {quizMisses.length > 0 && (
            <p className="muted">Missed: {quizMisses.join(" · ")}</p>
          )}
          <div className="actions" style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
            <button type="button" className="primary" onClick={() => navigate(`/lesson/${nextId}`)}>
              Next: {nextId}
            </button>
            <Link className="btn" to="/">
              Campaign home
            </Link>
          </div>
        </section>
      )}

      {!finished && (
        <p style={{ marginTop: "1.25rem" }}>
          <Link to="/">← Campaign home</Link>
        </p>
      )}
    </main>
  );
}
