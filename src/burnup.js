import { sprintAt, sprintOf } from './sprints.js';
import { toNumber } from './storage.js';

// Calcul du burn-up d'un ensemble de features, sprint par sprint.
//
// - Périmètre : total des points des features (backlog compris), à date.
// - Planifié  : points cumulés des features placées dans un sprint ≤ n.
// - Réalisé   : points cumulés des features dont tous les tickets Jira sont terminés,
//               rattachées au sprint où le dernier ticket a été résolu.
//
// L'application ne conserve pas d'historique : le périmètre est celui d'aujourd'hui.

// Sprint où la feature a été terminée, ou null si elle ne l'est pas (ou n'a pas de ticket).
export function doneSprint(card, current) {
  const tickets = card.tickets ?? [];
  if (!tickets.length || tickets.some((t) => t.error || t.category !== 'done')) return null;
  const dates = tickets.map((t) => t.resolvedAt).filter(Boolean);
  if (dates.length === tickets.length) {
    const last = dates.map((d) => new Date(d)).reduce((a, b) => (a > b ? a : b));
    if (!Number.isNaN(last.getTime())) return { sprint: sprintAt(last), estimated: false };
  }
  // Date de résolution inconnue (tickets vérifiés avant son ajout) : sprint planifié de la feature.
  return { sprint: Math.min(sprintOf(card.column) ?? current, current), estimated: true };
}

export function burnup(cards, range, current) {
  const sprints = [];
  for (let n = range.from; n <= range.to; n++) sprints.push(n);

  const scope = cards.reduce((s, c) => s + toNumber(c.points), 0);
  let estimated = 0;
  let withoutTickets = 0;
  const done = cards.map((c) => {
    if (!c.tickets?.length) withoutTickets++;
    const d = doneSprint(c, current);
    if (d?.estimated) estimated++;
    return d;
  });

  const points = sprints.map((n) => {
    let planned = 0;
    let realised = 0;
    cards.forEach((c, i) => {
      const p = toNumber(c.points);
      const s = sprintOf(c.column);
      if (s != null && s <= n) planned += p;
      // Une feature terminée avant le premier sprint affiché compte dès ce premier sprint.
      if (done[i] && done[i].sprint <= n) realised += p;
    });
    return {
      sprint: n,
      scope,
      planned,
      // Pas de « réalisé » dans le futur : la courbe s'arrête au sprint en cours.
      realised: n <= current ? realised : null,
    };
  });

  const doneCards = done.filter(Boolean).length;
  const realisedNow = cards.reduce((s, c, i) => s + (done[i] ? toNumber(c.points) : 0), 0);
  return { sprints, points, scope, realisedNow, doneCards, estimated, withoutTickets };
}
