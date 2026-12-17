import { useEffect, useRef } from 'react';

import { browseUrl, useJira } from './jira.js';
import { hasPoints, ticketProgress, ticketState, ticketTitle } from './tickets.js';

// Le Kanban écoute les événements DOM natifs : pour qu'un clic sur un ticket n'ouvre pas
// l'éditeur de la carte ni ne démarre un glisser-déposer, on les arrête sur l'élément lui-même
// (le stopPropagation de React arriverait trop tard). Le clic est donc géré ici, en natif.
function useNativeClick(onClick) {
  const ref = useRef(null);
  const handler = useRef(onClick);
  handler.current = onClick;
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const stop = (e) => e.stopPropagation();
    const click = (e) => {
      e.stopPropagation();
      handler.current(e);
    };
    const events = ['dblclick', 'mousedown', 'pointerdown', 'touchstart'];
    for (const ev of events) el.addEventListener(ev, stop);
    el.addEventListener('click', click);
    return () => {
      for (const ev of events) el.removeEventListener(ev, stop);
      el.removeEventListener('click', click);
    };
  }, []);
  return ref;
}

// Pastille d'un ticket : clé, points ; couleur = état. Un clic ouvre sa fiche
// (Ctrl/Cmd-clic ou clic molette : ouverture directe dans Jira).
export function TicketChip({ ticket, showStatus = false }) {
  const { settings, openTicket } = useJira();
  const state = ticketState(ticket);
  const href = browseUrl(settings, ticket.key) || undefined;
  const ref = useNativeClick((e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || !openTicket) return; // lien direct vers Jira
    e.preventDefault();
    openTicket(ticket);
  });
  return (
    <a
      ref={ref}
      className={`tk ${state.css}`}
      title={`${ticketTitle(ticket)}\n\nCliquer pour la fiche du ticket`}
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      role="button"
    >
      <span className="tk-key">{ticket.key}</span>
      {showStatus && <span className="tk-chip-status">{state.label}</span>}
      {hasPoints(ticket) && <span className="tk-pts">{ticket.points}</span>}
    </a>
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

export default function TicketChips({ tickets, showStatus = false }) {
  if (!tickets?.length) return null;
  const shown = tickets.slice(0, MAX_CHIPS);
  const rest = tickets.length - shown.length;
  return (
    <div className="tk-list">
      {shown.map((t) => (
        <TicketChip key={t.key} ticket={t} showStatus={showStatus} />
      ))}
      {rest > 0 && (
        <span className="tk tk-more" title={tickets.slice(MAX_CHIPS).map((t) => t.key).join(', ')}>
          +{rest}
        </span>
      )}
    </div>
  );
}
