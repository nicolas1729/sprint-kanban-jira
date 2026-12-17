import { browseUrl, useJira } from './jira.js';
import { ticketProgress, ticketState, ticketTitle } from './tickets.js';

// Empêche le clic sur un lien d'ouvrir l'éditeur ou de démarrer un glisser-déposer de la carte.
const stop = (e) => e.stopPropagation();

export function TicketChip({ ticket }) {
  const { settings } = useJira();
  const state = ticketState(ticket);
  const href = browseUrl(settings, ticket.key);
  const props = { className: `tk ${state.css}`, title: ticketTitle(ticket) };
  return href ? (
    <a {...props} href={href} target="_blank" rel="noreferrer noopener" onClick={stop} onMouseDown={stop} onPointerDown={stop}>
      {ticket.key}
    </a>
  ) : (
    <span {...props}>{ticket.key}</span>
  );
}

export function TicketProgress({ tickets }) {
  const { done, total } = ticketProgress(tickets);
  if (!total) return null;
  const counts = { done, progress: 0, todo: 0, other: 0 };
  for (const t of tickets) {
    const css = ticketState(t).css;
    if (css === 'tk-progress') counts.progress++;
    else if (css === 'tk-new') counts.todo++;
    else if (css !== 'tk-done') counts.other++;
  }
  const pct = (n) => `${(n / total) * 100}%`;
  return (
    <span
      className="tk-progress-bar"
      title={`${done} terminé(s), ${counts.progress} en cours, ${counts.todo} à faire, ${counts.other} non vérifié(s) ou en erreur`}
    >
      <span className="tk-bar">
        <i className="tk-done" style={{ width: pct(done) }} />
        <i className="tk-progress" style={{ width: pct(counts.progress) }} />
        <i className="tk-new" style={{ width: pct(counts.todo) }} />
      </span>
      {done}/{total}
    </span>
  );
}

const MAX_CHIPS = 8;

export default function TicketChips({ tickets }) {
  if (!tickets?.length) return null;
  const shown = tickets.slice(0, MAX_CHIPS);
  const rest = tickets.length - shown.length;
  return (
    <div className="tk-list">
      {shown.map((t) => (
        <TicketChip key={t.key} ticket={t} />
      ))}
      {rest > 0 && (
        <span className="tk tk-more" title={tickets.slice(MAX_CHIPS).map((t) => t.key).join(', ')}>
          +{rest}
        </span>
      )}
    </div>
  );
}
