import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { recordSurvey, surveyFor, type SurveyClarity } from "../playtest";

interface DebriefObjective {
  id: string;
  label: string;
  progress: number;
  complete: boolean;
}

interface DebriefCorrection {
  outcome: "passed" | "failed";
  failedObjectiveId?: string;
  whatHappened: string;
  whatToChange: string;
  controls?: string;
  tips?: string[];
}

interface DebriefPayload {
  lessonId: string;
  title: string;
  status: string;
  score: number;
  holdAccumS: number;
  holdNeedS?: number;
  mode?: string;
  targetAltMslFt: number;
  samples: { t: number; altFt: number; iasKts: number; bankDeg: number }[];
  correction?: DebriefCorrection;
  objectives?: DebriefObjective[];
  failMessage?: string;
}

function holdLabel(mode: string | undefined): string {
  switch (mode) {
    case "hold":
    case "airspeed":
      return "Time in the hold band";
    case "climb":
    case "descent":
    case "combined":
    case "energy":
      return "Stable hold after capture";
    case "turn":
      return "Wings-level time after the turn";
    case "stall-recovery":
      return "Stable fly-away time";
    case "circuit":
      return "Pattern / landing time";
    default:
      return "Timed objective";
  }
}

function chartSeries(
  samples: DebriefPayload["samples"],
  mode: string | undefined,
): { key: "altFt" | "iasKts" | "bankDeg"; label: string; target?: number } {
  if (mode === "airspeed" || mode === "energy" || mode === "stall-recovery") {
    return { key: "iasKts", label: "Airspeed (kt)" };
  }
  if (mode === "turn") return { key: "bankDeg", label: "Bank (°)" };
  return { key: "altFt", label: "Altitude (ft)" };
}

export function DebriefPage() {
  const { lessonId } = useParams();
  const [survey, setSurvey] = useState(() => (lessonId ? surveyFor(lessonId) : undefined));
  const data = useMemo(() => {
    try {
      const raw = sessionStorage.getItem(`fls-debrief-${lessonId}`);
      return raw ? (JSON.parse(raw) as DebriefPayload) : null;
    } catch {
      return null;
    }
  }, [lessonId]);

  const path = useMemo(() => {
    if (!data?.samples.length) return "";
    const samples = data.samples;
    const series = chartSeries(samples, data.mode);
    const w = 480;
    const h = 160;
    const t0 = samples[0]!.t;
    const t1 = samples[samples.length - 1]!.t || t0 + 1;
    const vals = samples.map((s) => s[series.key]);
    const target = series.key === "altFt" ? data.targetAltMslFt : undefined;
    const minA = Math.min(...vals, target != null ? target - 150 : vals[0] ?? 0);
    const maxA = Math.max(...vals, target != null ? target + 150 : vals[0] ?? 1);
    const pts = samples
      .map((s) => {
        const x = ((s.t - t0) / (t1 - t0)) * (w - 20) + 10;
        const y = h - 10 - ((s[series.key] - minA) / (maxA - minA || 1)) * (h - 20);
        return `${x},${y}`;
      })
      .join(" ");
    const targetY =
      target != null ? h - 10 - ((target - minA) / (maxA - minA || 1)) * (h - 20) : null;
    return { pts, targetY, w, h, minA, maxA, label: series.label };
  }, [data]);

  if (!data) {
    return (
      <main className="page">
        <h1>Debrief</h1>
        <p className="muted">No debrief data in this session. Fly a lesson first.</p>
        <Link to="/lesson/M1-A">Go to M1-A</Link>
      </main>
    );
  }

  const failed = data.status === "failed";

  return (
    <main className="page">
      <h1>
        Debrief · {data.lessonId} {data.title}
      </h1>
      <p>
        Result: <strong>{failed ? "Not this time" : data.status}</strong> · Score{" "}
        <strong>{data.score}</strong>
        {data.mode !== "axis-demo" && data.mode !== "free" ? (
          <>
            {" "}
            · {holdLabel(data.mode)} <strong>{Math.floor(data.holdAccumS)}</strong>s
            {data.holdNeedS ? ` of ${data.holdNeedS}s needed` : ""}
          </>
        ) : null}
      </p>

      {data.correction && (
        <div className="card" style={{ margin: "1rem 0" }}>
          <h2 style={{ marginTop: 0 }}>{failed ? "What to change" : "How it went"}</h2>
          <p>
            <strong>What happened.</strong> {data.correction.whatHappened}
          </p>
          <p>
            <strong>{failed ? "Next time." : "Note."}</strong> {data.correction.whatToChange}
            {data.correction.controls ? ` Controls: ${data.correction.controls}.` : ""}
          </p>
          {data.correction.tips && data.correction.tips.length > 0 ? (
            <>
              <h2>Power and pitch to watch</h2>
              <ul className="help-list">
                {data.correction.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      )}

      {data.objectives && data.objectives.length > 0 && (
        <div className="card" style={{ margin: "1rem 0" }}>
          <h2 style={{ marginTop: 0 }}>Points this round</h2>
          <ul className="help-list">
            {data.objectives.map((o) => (
              <li key={o.id}>
                {o.complete ? "✓" : "○"} {o.label}
                {data.correction?.failedObjectiveId === o.id ? " — this is the one that ended it" : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {path && typeof path === "object" && (
        <>
          <p className="muted">
            {path.label} over time
            {path.targetY != null ? ` (target ${data.targetAltMslFt} shown dashed)` : ""}.
          </p>
          <svg className="debrief-chart" viewBox={`0 0 ${path.w} ${path.h}`} role="img" aria-label={`${path.label} chart`}>
            {path.targetY != null && (
              <line
                x1={10}
                x2={path.w - 10}
                y1={path.targetY}
                y2={path.targetY}
                stroke="#5eb1ff"
                strokeDasharray="6 4"
                strokeWidth={1.5}
              />
            )}
            <polyline fill="none" stroke="#3ecf8e" strokeWidth={2} points={path.pts} />
          </svg>
        </>
      )}

      <div className="card" style={{ margin: "1.2rem 0" }}>
        <h2 style={{ marginTop: 0 }}>How clear was the coach?</h2>
        <p className="muted">Local only — stored in this browser for playtest notes.</p>
        <div className="actions">
          {(["unclear", "ok", "clear"] as SurveyClarity[]).map((value) => (
            <button
              key={value}
              type="button"
              className={survey?.understood === value ? "primary" : undefined}
              onClick={() => {
                if (!lessonId) return;
                recordSurvey(lessonId, value);
                setSurvey(surveyFor(lessonId));
              }}
            >
              {value === "unclear" ? "Unclear" : value === "ok" ? "OK" : "Clear"}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
        <Link className="btn primary" to={`/lesson/${data.lessonId}`}>
          Fly again
        </Link>
        <Link className="btn" to="/">
          Home
        </Link>
      </div>
    </main>
  );
}
