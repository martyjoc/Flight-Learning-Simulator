import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { APP_VERSION, CONTENT_HASH, DISCLAIMER_TEXT, DISCLAIMER_VERSION } from "@fls/config";
import {
  defaultProgress,
  loadProgress,
  saveProgress,
  type ProgressState,
} from "@fls/progress";
import { migrateCampaignLessons, nextRecommendedLesson } from "@fls/lesson-engine";
import { HomePage } from "./pages/HomePage";
import { DebriefPage } from "./pages/DebriefPage";
import { LessonRouter } from "./pages/LessonRouter";

export function App() {
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [showDisclaimer, setShowDisclaimer] = useState(false);

  useEffect(() => {
    void loadProgress().then((p) => {
      const migrated = migrateCampaignLessons(p);
      if (migrated !== p) {
        void saveProgress({ ...migrated, updatedAt: new Date().toISOString() });
      }
      setProgress(migrated);
      setShowDisclaimer(migrated.disclaimerAcceptedVersion !== DISCLAIMER_VERSION);
    });
  }, []);

  async function acceptDisclaimer() {
    const base = progress ?? defaultProgress();
    const next = { ...base, disclaimerAcceptedVersion: DISCLAIMER_VERSION };
    await saveProgress(next);
    setProgress(next);
    setShowDisclaimer(false);
  }

  const continueId = nextRecommendedLesson(progress);

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          Flight Learning Simulator
          <span>Jandakot · Thin v1</span>
        </div>
        <nav className="nav">
          <Link to="/">Campaign</Link>
          <Link to={`/lesson/${continueId}`}>Continue</Link>
          <span className="version-pill">
            {APP_VERSION} · {CONTENT_HASH}
          </span>
        </nav>
      </header>

      <Routes>
        <Route
          path="/"
          element={<HomePage progress={progress} onProgressChange={setProgress} />}
        />
        <Route
          path="/lesson/:lessonId"
          element={
            <LessonRouter
              progress={progress}
              onProgressChange={setProgress}
              disclaimerReady={!showDisclaimer && progress !== null}
            />
          }
        />
        <Route path="/debrief/:lessonId" element={<DebriefPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {showDisclaimer && (
        <div className="disclaimer-overlay" role="dialog" aria-modal="true" aria-labelledby="disclaimer-title">
          <div className="disclaimer-modal">
            <h2 id="disclaimer-title">Before you fly</h2>
            <pre>{DISCLAIMER_TEXT}</pre>
            <p className="muted" style={{ fontSize: "0.85rem" }}>
              Disclaimer version {DISCLAIMER_VERSION}. Progress is stored only in this browser unless you export it.
            </p>
            <button type="button" className="primary" onClick={() => void acceptDisclaimer()}>
              I understand — continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
