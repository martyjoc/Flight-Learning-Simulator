import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";

interface DebriefPayload {
  lessonId: string;
  title: string;
  status: string;
  score: number;
  holdAccumS: number;
  targetAltMslFt: number;
  samples: { t: number; altFt: number; iasKts: number; bankDeg: number }[];
}

export function DebriefPage() {
  const { lessonId } = useParams();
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
        Result: <strong>{data.status}</strong> · Score <strong>{data.score}</strong> · Good S&amp;L time{" "}
        {Math.floor(data.holdAccumS)}s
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
