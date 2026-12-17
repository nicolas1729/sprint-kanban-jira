import { useEffect, useState } from 'react';
import { Button } from '@svar-ui/react-core';

import { browseUrl, fetchTicketDetail, isConfigured } from './jira.js';
import { hasPoints, ticketState } from './tickets.js';

const fmtDate = (d) => (d ? new Date(d.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')).toLocaleString('fr-FR') : '');

// Fiche d'un ticket Jira : état, points, assigné, sprint, description.
// Les informations stockées s'affichent tout de suite ; la description est lue dans Jira à l'ouverture.
export default function TicketDetail({ ticket, settings, onClose }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isConfigured(settings)) {
      setError("Jira n'est pas configuré : renseignez son adresse dans l'onglet Configuration.");
      return undefined;
    }
    let alive = true;
    setLoading(true);
    fetchTicketDetail(settings, ticket.key)
      .then((d) => alive && setDetail(d))
      .catch((e) => alive && setError(e.status === 404 ? 'Ticket introuvable dans Jira.' : e.message || String(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [settings, ticket.key]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      // Ne ferme que la fiche, pas l'éditeur de feature éventuellement ouvert dessous.
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  // Infos fraîches si disponibles, sinon celles de la dernière actualisation.
  const t = detail ? { ...ticket, ...detail, checkedAt: ticket.checkedAt || 'now', error: '' } : ticket;
  const state = ticketState(t);
  const href = browseUrl(settings, t.key);
  const otherSprints = (detail?.sprints ?? []).map((s) => s.name).filter((n) => n !== t.sprint);

  return (
    <div className="dlg-backdrop tk-detail-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg tk-detail" role="dialog" aria-modal="true" aria-labelledby="tk-detail-title">
        <header className="tk-detail-head">
          <span className={`tk ${state.css}`}>
            <span className="tk-key">{t.key}</span>
          </span>
          {t.type && <span className="tk-detail-type">{t.type}</span>}
          <button type="button" className="tk-detail-close" aria-label="Fermer" onClick={onClose}>
            ✕
          </button>
        </header>
        <h2 id="tk-detail-title">{t.summary || t.key}</h2>

        <dl className="tk-detail-grid">
          <dt>État</dt>
          <dd>
            <span className={`tk-status ${state.css}`}>{state.label}</span>
          </dd>
          <dt>Points de complexité</dt>
          <dd>{hasPoints(t) ? <b>{t.points} pts</b> : <em>non renseignés</em>}</dd>
          <dt>Assigné à</dt>
          <dd>{t.assignee || <em>personne</em>}</dd>
          <dt>Sprint</dt>
          <dd>
            {t.sprint || <em>aucun</em>}
            {otherSprints.length > 0 && <span className="tk-detail-muted"> (précédemment : {otherSprints.join(', ')})</span>}
          </dd>
          {t.priority && (
            <>
              <dt>Priorité</dt>
              <dd>{t.priority}</dd>
            </>
          )}
          {t.reporter && (
            <>
              <dt>Rapporteur</dt>
              <dd>{t.reporter}</dd>
            </>
          )}
          {t.resolvedAt && (
            <>
              <dt>Résolu le</dt>
              <dd>{fmtDate(t.resolvedAt)}</dd>
            </>
          )}
        </dl>

        <section className="tk-detail-desc">
          <h3>Description</h3>
          {loading && <p className="tk-detail-muted">Lecture dans Jira…</p>}
          {error && <p className="dlg-test ko">{error}</p>}
          {detail &&
            (detail.description ? (
              <div className="tk-detail-text">{detail.description}</div>
            ) : (
              <p className="tk-detail-muted">Aucune description.</p>
            ))}
        </section>

        {detail && (!detail.fields.points || !detail.fields.sprint) && (
          <p className="tk-detail-muted">
            {!detail.fields.points && 'Champ « Story Points » non trouvé dans Jira. '}
            {!detail.fields.sprint && 'Champ « Sprint » non trouvé dans Jira. '}
            Vous pouvez indiquer leur identifiant dans l'onglet Configuration.
          </p>
        )}

        <div className="dlg-actions">
          {!detail && ticket.checkedAt && (
            <span className="tk-detail-muted">Dernière actualisation : {fmtDate(ticket.checkedAt)}</span>
          )}
          <span className="dlg-spacer" />
          {href && (
            <a className="tk-detail-link" href={href} target="_blank" rel="noreferrer noopener">
              Ouvrir dans Jira ↗
            </a>
          )}
          <Button type="primary" onClick={onClose}>
            Fermer
          </Button>
        </div>
      </div>
    </div>
  );
}
