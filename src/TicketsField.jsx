import { useState } from 'react';
import { Button } from '@svar-ui/react-core';

import { isConfigured, useJira } from './jira.js';
import { applyResults, normalizeTickets, parseKeys, ticketState } from './tickets.js';
import { TicketChip, TicketProgress } from './TicketChips.jsx';

// Champ de l'éditeur de feature : liste des tickets Jira, ajout / retrait, vérification.
export default function TicketsField({ value, onChange }) {
  const tickets = normalizeTickets(value);
  const { settings, query } = useJira();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const set = (next) => onChange?.({ value: next });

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
        {message && <span className="tk-message">{message}</span>}
      </div>
    </div>
  );
}
