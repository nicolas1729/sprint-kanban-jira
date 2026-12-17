import { useState } from 'react';
import { Button } from '@svar-ui/react-core';

import { isConfigured, useJira } from './jira.js';
import { applyResults, hasPoints, normalizeTickets, parseKeys, ticketPoints, ticketState } from './tickets.js';
import { TicketChip, TicketProgress } from './TicketChips.jsx';

// Champ de l'éditeur de feature : liste des tickets Jira, ajout / retrait, vérification.
export default function TicketsField({ value, onChange }) {
  const tickets = normalizeTickets(value);
  const { settings, query } = useJira();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const set = (next) => onChange?.({ value: next });
  const sum = ticketPoints(tickets);

  function add() {
    const keys = parseKeys(draft);
    if (!keys.length) {
      setMessage(draft.trim() ? 'Clé invalide (format attendu : PROJ-123).' : '');
      return;
    }
    set(normalizeTickets([...tickets, ...keys.map((key) => ({ key }))]));
    setDraft('');
    setMessage('');
  }

  async function check() {
    if (!isConfigured(settings)) {
      setMessage("Jira n'est pas configuré : renseignez son adresse dans l'onglet Configuration.");
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const results = await query(tickets.map((t) => t.key));
      set(applyResults(tickets, results, new Date().toISOString()));
    } catch (e) {
      setMessage(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tk-field">
      {tickets.length > 0 && (
        <ul className="tk-rows">
          {tickets.map((t) => (
            <li key={t.key}>
              <TicketChip ticket={t} />
              <span className="tk-summary" title={t.summary}>
                {t.summary || <em>—</em>}
              </span>
              <span className={`tk-status ${ticketState(t).css}`}>{ticketState(t).label}</span>
              <span className="tk-row-pts" title="Points de complexité Jira">
                {hasPoints(t) ? `${t.points} pts` : '—'}
              </span>
              <span className="tk-row-sprint" title={t.sprint ? `Sprint Jira : ${t.sprint}` : 'Aucun sprint Jira'}>
                {t.sprint || '—'}
              </span>
              <button
                type="button"
                className="tk-remove"
                title={`Retirer ${t.key}`}
                aria-label={`Retirer ${t.key}`}
                onClick={() => set(tickets.filter((x) => x.key !== t.key))}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="tk-add">
        <input
          value={draft}
          placeholder="PROJ-123, PROJ-124… ou URL Jira"
          aria-label="Ajouter des tickets Jira"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              add();
            }
          }}
          onPaste={(e) => {
            // Collage d'une liste : ajout immédiat de toutes les clés trouvées.
            const text = e.clipboardData.getData('text');
            if (parseKeys(text).length > 1) {
              e.preventDefault();
              set(normalizeTickets([...tickets, ...parseKeys(text).map((key) => ({ key }))]));
            }
          }}
        />
        <Button onClick={add}>Ajouter</Button>
        <Button onClick={check} disabled={busy || !tickets.length}>
          {busy ? 'Vérification…' : '↻ Vérifier'}
        </Button>
      </div>
      <div className="tk-foot">
        <TicketProgress tickets={tickets} />
        {sum != null && (
          <span className="tk-sum" title="Somme des points des tickets Jira">
            Σ <b>{sum} pts</b> Jira : reportés dans « Points de complexité » à l'enregistrement
          </span>
        )}
        {message && <span className="tk-message">{message}</span>}
      </div>
    </div>
  );
}
