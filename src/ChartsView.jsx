import { useMemo } from 'react';

import BurnupChart, { SERIES } from './BurnupChart.jsx';
import { burnup, chartStatuses, isChartDone } from './burnup.js';
import { FEATURE_TYPES, NO_TYPE } from './types.js';

const ALL = { id: '*', label: 'Tous les types', color: '#3a3f4d' };

function doneTickets(cards) {
  const tickets = cards.flatMap((c) => c.tickets ?? []);
  return { done: tickets.filter(isChartDone).length, total: tickets.length };
}

const pct = (a, b) => (b ? `${Math.round((a / b) * 100)} %` : '—');

function Legend() {
  return (
    <div className="charts-legend" aria-label="Légende">
      {SERIES.map((s) => (
        <span key={s.key}>
          <svg width="26" height="8" aria-hidden="true">
            <line
              x1="1"
              x2="25"
              y1="4"
              y2="4"
              stroke={s.key === 'scope' ? 'var(--viz-muted)' : 'var(--viz-ink)'}
              strokeWidth="2"
              strokeDasharray={s.dash || undefined}
            />
          </svg>
          {s.label}
        </span>
      ))}
      <span className="charts-legend-note">couleur = type de feature</span>
    </div>
  );
}

function Panel({ type, data, current, cards, wide }) {
  const tk = doneTickets(cards);
  return (
    <section className={`chart-panel ${wide ? 'wide' : ''}`}>
      <header>
        <h3>
          <span className="chart-swatch" style={{ background: type.color }} />
          {type.label}
        </h3>
        <span className="chart-kpi">
          <b>{data.realisedNow}</b> / {data.scope} pts réalisés ({pct(data.realisedNow, data.scope)})
        </span>
        <span className="chart-sub">
          {cards.length} feature(s) · {tk.done}/{tk.total} tickets terminés
        </span>
      </header>
      <BurnupChart data={data} color={type.color} current={current} title={type.label} />
    </section>
  );
}

export default function ChartsView({ cards, range, current }) {
  const groups = useMemo(() => {
    const types = [...FEATURE_TYPES, NO_TYPE]
      .map((t) => ({ type: t, cards: cards.filter((c) => (c.type || '') === t.id) }))
      .filter((g) => g.cards.length);
    return [{ type: ALL, cards }, ...types].map((g) => ({ ...g, data: burnup(g.cards, range, current) }));
  }, [cards, range, current]);

  const all = groups[0].data;
  const statuses = useMemo(() => chartStatuses(cards), [cards]);

  return (
    <div className="charts">
      <div className="charts-head">
        <h2>Burn-up par type</h2>
        <Legend />
      </div>
      <p className="charts-help">
        <b>Périmètre</b> : total des points des features, backlog compris. <b>Planifié</b> : points cumulés des
        features placées dans les sprints. <b>Réalisé</b> : points des features dont tous les tickets Jira sont
        terminés, c'est-à-dire en revue de code ou à une étape suivante, comptés au sprint où le dernier ticket a été
        résolu.
        {all.withoutTickets > 0 && ` ${all.withoutTickets} feature(s) sans ticket Jira ne peuvent pas être comptées comme réalisées.`}
        {all.estimated > 0 &&
          ` ${all.estimated} feature(s) terminée(s) ont un ticket sans date de résolution dans Jira : elles sont comptées à leur sprint planifié.`}
      </p>
      {(statuses.done.length > 0 || statuses.open.length > 0) && (
        <p className="charts-help">
          <b>Statuts comptés comme terminés</b> : {statuses.done.join(', ') || 'aucun'}. <b>Non terminés</b> :{' '}
          {statuses.open.join(', ') || 'aucun'}.
        </p>
      )}

      {!cards.length ? (
        <p className="epic-empty">Aucune feature à afficher.</p>
      ) : (
        <div className="charts-grid">
          {groups.map((g, i) => (
            <Panel key={g.type.id} type={g.type} data={g.data} cards={g.cards} current={current} wide={i === 0} />
          ))}
        </div>
      )}

      <section className="chart-panel wide">
        <header>
          <h3>Tableau récapitulatif</h3>
        </header>
        <table className="epic-table charts-table">
          <thead>
            <tr>
              <th>Type</th>
              <th className="num">Features</th>
              <th className="num">Périmètre (pts)</th>
              <th className="num">Planifié (pts)</th>
              <th className="num">Réalisé (pts)</th>
              <th className="num">Avancement</th>
              <th className="num">Tickets terminés</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => {
              const last = g.data.points[g.data.points.length - 1];
              const tk = doneTickets(g.cards);
              return (
                <tr key={g.type.id} className={g.type === ALL ? 'charts-total' : ''}>
                  <td>
                    <span className="chart-swatch" style={{ background: g.type.color }} />
                    {g.type.label}
                  </td>
                  <td className="num">{g.cards.length}</td>
                  <td className="num">{g.data.scope}</td>
                  <td className="num">{last?.planned ?? 0}</td>
                  <td className="num">{g.data.realisedNow}</td>
                  <td className="num">{pct(g.data.realisedNow, g.data.scope)}</td>
                  <td className="num">
                    {tk.done}/{tk.total}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
