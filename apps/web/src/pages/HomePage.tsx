import { useState } from "react";
import { Link } from "react-router-dom";
import { AIRCRAFT, APP_VERSION, CONTENT_HASH, YPJT_ARP } from "@fls/config";
import { CONTROL_HELP } from "@fls/input";
import {
  MODULES,
  getLesson,
  isLessonUnlocked,
  isPassed,
  nextRecommendedLesson,
} from "@fls/lesson-engine";
import { defaultProgress, exportProgressJson, saveProgress, type ProgressState } from "@fls/progress";
import { loadSurveys } from "../playtest";

interface Props {
  progress: ProgressState | null;
  onProgressChange: (p: ProgressState) => void;
}

export function HomePage({ progress, onProgressChange }: Props) {
  const recommended = nextRecommendedLesson(progress);
  const [muted, setMuted] = useState(
    () => typeof localStorage !== "undefined" && localStorage.getItem("fls-mute-audio") === "1",
  );

  function downloadExport() {
    if (!progress) return;
    const payload = {
      progress: JSON.parse(exportProgressJson(progress)) as ProgressState,
      surveys: loadSurveys(),
      appVersion: APP_VERSION,
      contentHash: CONTENT_HASH,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fls-progress.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    try {
      localStorage.setItem("fls-mute-audio", next ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  async function resetProgress() {
    if (!window.confirm("Erase all lesson progress in this browser? This cannot be undone.")) return;
    const next = defaultProgress();
    next.disclaimerAcceptedVersion = progress?.disclaimerAcceptedVersion ?? null;
    await saveProgress(next);
    onProgressChange(next);
  }

  return (
    <main className="page hero">
      <h1>Learn to fly, one skill at a time</h1>
      <p>
        Master a light trainer at <strong>{YPJT_ARP.name}</strong>. Twelve required rounds — two or
        three points each — then optional challenges. Fail a bit, read why, try that bit again.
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
                <article key={id} className={`card lesson-card ${!unlocked ? "locked" : ""} ${passed ? "passed" : ""} ${lesson.challenge ? "challenge" : ""}`}>
                  <h2>
                    {id} · {lesson.title}
                  </h2>
                  <p>{lesson.summary}</p>
                  <p className="muted" style={{ fontSize: "0.85rem" }}>
                    {lesson.challenge ? "Optional challenge · " : ""}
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
            your campaign. Export includes any local playtest survey taps.
          </p>
          <div className="actions" style={{ marginTop: "0.6rem" }}>
            <button type="button" onClick={downloadExport} disabled={!progress}>
              Export progress JSON
            </button>
            <button type="button" onClick={() => void resetProgress()}>
              Reset progress
            </button>
          </div>
        </article>
        <article className="card">
          <h2>Settings</h2>
          <p className="muted">
            {APP_VERSION} · {CONTENT_HASH}. Audio is stall horn only.
          </p>
          <p style={{ margin: "0.75rem 0 0.35rem" }}>
            <strong>Practice level</strong>
          </p>
          <p className="muted" style={{ marginTop: 0 }}>
            Start on Easy. Add flaps, then feet, when the rest feels familiar.
          </p>
          <div className="practice-levels">
            {(
              [
                {
                  id: "easy" as const,
                  title: "Easy — attitude",
                  blurb: "Bank turns you. Flaps and rudder are optional.",
                },
                {
                  id: "medium" as const,
                  title: "Medium — flaps",
                  blurb: "Two notches on landing. Rudder is coached, not required.",
                },
                {
                  id: "advanced" as const,
                  title: "Advanced — feet and flaps",
                  blurb: "Keep the slip ball in. Flaps required on every landing.",
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={progress?.settings.practiceLevel === opt.id ? "primary" : undefined}
                disabled={!progress}
                onClick={() => {
                  if (!progress) return;
                  const next = {
                    ...progress,
                    settings: { ...progress.settings, practiceLevel: opt.id },
                  };
                  void saveProgress(next).then(() => onProgressChange(next));
                }}
              >
                <strong>{opt.title}</strong>
                <span className="muted" style={{ display: "block", fontSize: "0.82rem" }}>
                  {opt.blurb}
                </span>
              </button>
            ))}
          </div>
          <label className="mute-row">
            <input type="checkbox" checked={muted} onChange={toggleMute} />
            Mute stall horn
          </label>
        </article>
      </div>
    </main>
  );
}
