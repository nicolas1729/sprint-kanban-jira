import { useState } from 'react';

// Graphique burn-up en SVG : périmètre, planifié, réalisé, sprint par sprint.
// Les trois courbes se distinguent par leur trait (plein / tirets / pointillés)
// et un libellé direct en bout de ligne, pas seulement par la couleur.

const W = 560;
const H = 250;
const M = { top: 14, right: 92, bottom: 30, left: 38 };
const PW = W - M.left - M.right;
const PH = H - M.top - M.bottom;

export const SERIES = [
  { key: 'scope', label: 'Périmètre', dash: '2 4', color: () => 'var(--viz-muted)' },
  { key: 'planned', label: 'Planifié', dash: '6 4', color: (c) => c },
  { key: 'realised', label: 'Réalisé', dash: '', color: (c) => c },
];

// Pas de graduation « rond » (1, 2, 5 × 10^k) donnant environ 4 intervalles.
function niceStep(v) {
  const raw = Math.max(v, 1) / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) if (m * pow >= raw) return Math.max(1, m * pow);
  return 10 * pow;
}

// Écarte les libellés de fin de ligne qui se chevauchent (au moins `gap` px).
function spread(labels, gap = 13) {
  const sorted = [...labels].sort((a, b) => a.y - b.y);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].y - sorted[i - 1].y < gap) sorted[i].y = sorted[i - 1].y + gap;
  }
  const overflow = sorted.length ? sorted[sorted.length - 1].y - (M.top + PH) : 0;
  if (overflow > 0) sorted.forEach((l) => (l.y -= overflow));
  return sorted;
}

export default function BurnupChart({ data, color, current, title }) {
  const [hover, setHover] = useState(null);
  const { points } = data;
  const n = points.length;
  const step = niceStep(Math.max(...points.flatMap((p) => [p.scope, p.planned, p.realised ?? 0])));
  const count = Math.max(1, Math.ceil(Math.max(...points.flatMap((p) => [p.scope, p.planned, p.realised ?? 0])) / step));
  const max = step * count;
  const x = (i) => M.left + (n === 1 ? PW / 2 : (i / (n - 1)) * PW);
  const y = (v) => M.top + PH - (v / max) * PH;
  const ticks = Array.from({ length: count + 1 }, (_, k) => k * step);

  const path = (key) =>
    points
      .map((p, i) => (p[key] == null ? null : `${x(i)},${y(p[key])}`))
      .filter(Boolean)
      .map((pt, i) => (i ? 'L' : 'M') + pt)
      .join(' ');

  const lastIdx = (key) => points.reduce((last, p, i) => (p[key] == null ? last : i), -1);
  const realisedLast = lastIdx('realised');
  const area =
    realisedLast >= 0
      ? `${path('realised')} L${x(realisedLast)},${y(0)} L${x(0)},${y(0)} Z`
      : '';

  const labels = spread(
    SERIES.map((s) => {
      const i = lastIdx(s.key);
      return i < 0 ? null : { ...s, i, value: points[i][s.key], y: y(points[i][s.key]) + 4 };
    }).filter(Boolean),
  );

  const currentIdx = points.findIndex((p) => p.sprint === current);

  function onMove(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = n === 1 ? 0 : Math.round(((px - M.left) / PW) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  }

  const hp = hover == null ? null : points[hover];

  return (
    <div className="burnup" style={{ '--series': color }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Burn-up ${title}`}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t} className="burnup-grid">
            <line x1={M.left} x2={M.left + PW} y1={y(t)} y2={y(t)} />
            <text x={M.left - 6} y={y(t) + 4} textAnchor="end">
              {Math.round(t)}
            </text>
          </g>
        ))}
        {points.map((p, i) => (
          <text
            key={p.sprint}
            className={`burnup-axis ${p.sprint === current ? 'current' : ''}`}
            x={x(i)}
            y={H - 10}
            textAnchor="middle"
          >
            S{p.sprint}
            {p.sprint === current ? ' · en cours' : ''}
          </text>
        ))}
        {currentIdx >= 0 && (
          <g className="burnup-now">
            <line x1={x(currentIdx)} x2={x(currentIdx)} y1={M.top} y2={M.top + PH} />
          </g>
        )}
        {area && <path className="burnup-area" d={area} />}
        {SERIES.map((s) => (
          <path
            key={s.key}
            className="burnup-line"
            d={path(s.key)}
            stroke={s.color(color)}
            strokeDasharray={s.dash || undefined}
          />
        ))}
        {labels.map((l) => (
          <text key={l.key} className="burnup-label" x={x(l.i) + 8} y={l.y}>
            {l.label} <tspan className="burnup-label-value">{l.value}</tspan>
          </text>
        ))}
        {hp && (
          <g className="burnup-hover">
            <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + PH} />
            {SERIES.map((s) =>
              hp[s.key] == null ? null : (
                <circle key={s.key} cx={x(hover)} cy={y(hp[s.key])} r="4.5" fill={s.color(color)} />
              ),
            )}
          </g>
        )}
        {/* Zone de survol plus grande que les marques. */}
        <rect x={0} y={0} width={W} height={H} fill="transparent" />
      </svg>
      {hp && (
        <div
          className={`burnup-tip ${hover > n / 2 ? 'left' : ''}`}
          style={{ left: `${(x(hover) / W) * 100}%` }}
          role="status"
        >
          <b>Sprint {hp.sprint}</b>
          {SERIES.map((s) => (
            <span key={s.key}>
              <i style={{ borderTopColor: s.color(color), borderTopStyle: s.dash ? 'dashed' : 'solid' }} />
              {s.label}
              <em>{hp[s.key] == null ? '—' : `${hp[s.key]} pts`}</em>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
