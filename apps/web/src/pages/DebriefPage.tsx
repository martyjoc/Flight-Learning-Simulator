import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { recordSurvey, surveyFor, type SurveyClarity } from "../playtest";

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
    const w = 480;
    const h = 160;
    const t0 = samples[0]!.t;
    const t1 = samples[samples.length - 1]!.t || t0 + 1;
    const alts = samples.map((s) => s.altFt);
    const minA = Math.min(...alts, data.targetAltMslFt - 150);
    const maxA = Math.max(...alts, data.targetAltMslFt + 150);
    const pts = samples
      .map((s) => {
        const x = ((s.t - t0) / (t1 - t0)) * (w - 20) + 10;
        const y = h - 10 - ((s.altFt - minA) / (maxA - minA || 1)) * (h - 20);
        return `${x},${y}`;
      })
      .join(" ");
    const targetY = h - 10 - ((data.targetAltMslFt - minA) / (maxA - minA || 1)) * (h - 20);
    return { pts, targetY, w, h, minA, maxA };
  }, [data]);

  if (!data) {
    return (
      <main className="page">
        <h1>Debrief</h1>
        <p className="muted">No debrief data in this session. Fly a lesson first.</p>
        <Link to="/lesson/M1-L01">Go to M1-L01</Link>
      </main>
    );
  }

  return (
    <main className="page">
      <h1>
        Debrief · {data.lessonId} {data.title}
      </h1>
      <p>
        Result: <strong>{data.status}</strong> · Score <strong>{data.score}</strong>
        {data.mode !== "axis-demo" && data.mode !== "free" ? (
          <>
            {" "}
            · {holdLabel(data.mode)} <strong>{Math.floor(data.holdAccumS)}</strong>s
            {data.holdNeedS ? ` of ${data.holdNeedS}s needed` : ""}
          </>
        ) : null}
      </p>
      <p className="muted">Altitude over time (target {data.targetAltMslFt} ft shown as dashed line).</p>

      {path && typeof path === "object" && (
        <svg className="debrief-chart" viewBox={`0 0 ${path.w} ${path.h}`} role="img" aria-label="Altitude chart">
          <line
            x1={10}
            x2={path.w - 10}
            y1={path.targetY}
            y2={path.targetY}
            stroke="#5eb1ff"
            strokeDasharray="6 4"
            strokeWidth={1.5}
          />
          <polyline fill="none" stroke="#3ecf8e" strokeWidth={2} points={path.pts} />
        </svg>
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
