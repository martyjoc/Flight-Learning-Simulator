import { hoopMapModel, projectTrackUp } from "@fls/sim-core";

interface Fix {
  x: number;
  z: number;
  name: string;
}

interface Props {
  ownX: number;
  ownZ: number;
  headingTrueDeg: number;
  next?: Fix | null;
  after?: Fix | null;
}

const SIZE = 156;
const HALF = SIZE / 2;

/** Track-up GPS inset — the picture a 172 student gets on a Garmin moving map. */
export function HoopMovingMap({ ownX, ownZ, headingTrueDeg, next, after }: Props) {
  const model = hoopMapModel({ x: ownX, z: ownZ }, headingTrueDeg, next ?? null, after ?? null);
  const pts = model.fixes.map((f) => ({
    ...f,
    ...projectTrackUp(model.ownX, model.ownZ, model.headingTrueDeg, f.x, f.z, model.rangeM, HALF - 14),
  }));
  const nextPt = pts.find((p) => p.kind === "next");
  const afterPt = pts.find((p) => p.kind === "after");
  const rangeKm = model.rangeM >= 1000 ? `${(model.rangeM / 1000).toFixed(1)} km` : `${Math.round(model.rangeM)} m`;

  return (
    <div className="gps-map" role="img" aria-label={`GPS moving map, track up, ${rangeKm} to edge. Next two rings.`}>
      <div className="gps-map-title">
        <span>GPS</span>
        <span className="gps-map-range">{rangeKm}</span>
      </div>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} aria-hidden>
        <rect width={SIZE} height={SIZE} rx="8" fill="#0c1422" />
        <circle cx={HALF} cy={HALF} r={HALF - 8} fill="none" stroke="rgba(140,170,220,0.2)" strokeWidth="1" />
        <circle cx={HALF} cy={HALF} r={(HALF - 8) / 2} fill="none" stroke="rgba(140,170,220,0.12)" strokeWidth="1" />
        <line x1={HALF} y1="10" x2={HALF} y2={SIZE - 10} stroke="rgba(140,170,220,0.12)" />
        <line x1="10" y1={HALF} x2={SIZE - 10} y2={HALF} stroke="rgba(140,170,220,0.12)" />
        {afterPt && (
          <line
            x1={HALF + (nextPt?.x ?? 0)}
            y1={HALF + (nextPt?.y ?? 0)}
            x2={HALF + afterPt.x}
            y2={HALF + afterPt.y}
            stroke="#f0c14a"
            strokeWidth="1.5"
            strokeDasharray="4 3"
            opacity="0.75"
          />
        )}
        {nextPt && (
          <line
            x1={HALF}
            y1={HALF}
            x2={HALF + nextPt.x}
            y2={HALF + nextPt.y}
            stroke="#5eb1ff"
            strokeWidth="1.6"
          />
        )}
        {afterPt && (
          <g transform={`translate(${HALF + afterPt.x} ${HALF + afterPt.y})`}>
            <circle r="6" fill="none" stroke="#f0c14a" strokeWidth="1.8" />
            <text y="3.2" textAnchor="middle" fill="#f0c14a" fontSize="8" fontFamily="ui-monospace, monospace">
              2
            </text>
          </g>
        )}
        {nextPt && (
          <g transform={`translate(${HALF + nextPt.x} ${HALF + nextPt.y})`}>
            <circle r="6.5" fill="#5eb1ff" />
            <text y="3.2" textAnchor="middle" fill="#0c1422" fontSize="8" fontWeight="700" fontFamily="ui-monospace, monospace">
              1
            </text>
          </g>
        )}
        <polygon points={`${HALF},${HALF - 8} ${HALF - 5.5},${HALF + 6} ${HALF},${HALF + 3} ${HALF + 5.5},${HALF + 6}`} fill="#e8eef8" />
        <text x={HALF} y="12" textAnchor="middle" fill="rgba(232,238,248,0.55)" fontSize="8">
          HDG
        </text>
      </svg>
    </div>
  );
}
