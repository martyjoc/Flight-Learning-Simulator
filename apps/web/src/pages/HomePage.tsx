import { Link } from "react-router-dom";
import { AIRCRAFT, YPJT_ARP } from "@fls/config";
import { CONTROL_HELP } from "@fls/input";
import {
  MODULES,
  getLesson,
  isLessonUnlocked,
  isPassed,
  nextRecommendedLesson,
} from "@fls/lesson-engine";
import { exportProgressJson, type ProgressState } from "@fls/progress";

interface Props {
  progress: ProgressState | null;
  onProgressChange: (p: ProgressState) => void;
}

export function HomePage({ progress }: Props) {
  const recommended = nextRecommendedLesson(progress);

  function downloadExport() {
    if (!progress) return;
    const blob = new Blob([exportProgressJson(progress)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fls-progress.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="page hero">
      <h1>Learn to fly, one skill at a time</h1>
      <p>
        Master a light trainer at <strong>{YPJT_ARP.name}</strong>. Start with ground school, then
        basic maneuvers. Later lessons get tighter: energy trades, slow flight, and stall recovery.
      </p>
      <p className="muted">
        Aircraft: {AIRCRAFT.displayName}. Training-game fidelity — not dual instruction.
      </p>

      <div className="continue-banner card">
        <div>
          <h2 style={{ margin: "0 0 0.35rem" }}>Continue</h2>
          <p className="muted" style={{ margin: 0 }}>
            Recommended: <strong>{recommended}</strong>
            {getLesson(recommended) ? ` — ${getLesson(recommended)!.title}` : ""}
          </p>
        </div>
        <Link className="btn primary" to={`/lesson/${recommended}`}>
          Open lesson
        </Link>
      </div>

      {MODULES.map((mod) => (
        <section key={mod.id} className="module-section">
          <h2>{mod.title}</h2>
          <p className="muted">{mod.description}</p>
          <div className="card-grid">
            {mod.lessonIds.map((id) => {
              const lesson = getLesson(id);
              if (!lesson) return null;
              const unlocked = isLessonUnlocked(progress, id);
              const passed = isPassed(progress, id);
              const result = progress?.lessons[id];
              return (
                <article key={id} className={`card lesson-card ${!unlocked ? "locked" : ""} ${passed ? "passed" : ""}`}>
                  <h2>
                    {id} · {lesson.title}
                  </h2>
                  <p>{lesson.summary}</p>
                  <p className="muted" style={{ fontSize: "0.85rem" }}>
                    {lesson.estMinutes > 0 ? `~${lesson.estMinutes} min · ` : ""}
                    {lesson.kind}
                    {passed ? ` · score ${result?.score ?? "—"}` : unlocked ? " · available" : " · locked"}
                  </p>
                  {unlocked ? (
                    <Link className="btn primary" to={`/lesson/${id}`} style={{ display: "inline-block" }}>
                      {passed ? "Replay" : "Start"}
                    </Link>
                  ) : (
                    <span className="locked-label">Complete earlier lessons to unlock</span>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ))}

      <div className="card-grid" style={{ marginTop: "1.5rem" }}>
        <article className="card">
          <h2>Controls</h2>
          <ul className="help-list">
            {CONTROL_HELP.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </article>
        <article className="card">
          <h2>Progress</h2>
          <p>
            Saved in this browser only. Export after milestones so clearing site data does not wipe
            your campaign.
          </p>
          <button type="button" onClick={downloadExport} disabled={!progress}>
            Export progress JSON
          </button>
        </article>
      </div>
    </main>
  );
}
