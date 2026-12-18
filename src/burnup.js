import { sprintAt, sprintOf } from './sprints.js';
import { toNumber } from './storage.js';

// Calcul du burn-up d'un ensemble de features, sprint par sprint.
//
// - Périmètre : total des points des features (backlog compris), à date.
// - Planifié  : points cumulés des features placées dans un sprint ≤ n.
// - Réalisé   : points cumulés des features dont tous les tickets Jira sont terminés
//               (revue de code ou étape suivante), rattachées au sprint où le dernier
//               ticket a été résolu, ou à leur sprint planifié si cette date manque.
//
// L'application ne conserve pas d'historique : le périmètre est celui d'aujourd'hui.

// Jira ne fournit pas l'ordre du workflow : la revue de code et les étapes qui la suivent
// sont reconnues au nom du statut (comparé en minuscules et sans accents).
const FROM_REVIEW =
  /\b(revue|review|reviewing|relecture|merge|merged|test|tests|tester|teste|testing|tested|qa|recette|uat|validation|valider|valide|validated|homologation|integration|pre-?prod|staging|livrer|livre|livraison|deployer|deploye|deploiement|deploy|deployed|deployment|release|released|production|mep)\b/;
// Revues d'un autre objet que le code, et retours en développement.
const NOT_FROM_REVIEW = /\b(specs?|specifications?|design|conception|unitaires?|unit|retour|refuse|refusee|rejete|rejetee|rejected|failed|ko|corriger|changes)\b/;

// Dans les graphiques, un ticket compte comme terminé dès la revue de code.
export function isChartDone(t) {
  if (t.error) return false;
  if (t.category === 'done') return true;
  if (t.category === 'new') return false;
  const name = String(t.status ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return FROM_REVIEW.test(name) && !NOT_FROM_REVIEW.test(name);
}

// Statuts rencontrés dans les tickets, répartis entre terminés et non terminés.
export function chartStatuses(cards) {
  const done = new Set();
  const open = new Set();
  for (const t of cards.flatMap((c) => c.tickets ?? [])) {
    if (t.status && !t.error) (isChartDone(t) ? done : open).add(t.status);
  }
  const sorted = (set) => [...set].sort((a, b) => a.localeCompare(b, 'fr'));
  return { done: sorted(done), open: sorted(open) };
}

// Sprint où la feature a été terminée, ou null si elle ne l'est pas (ou n'a pas de ticket).
export function doneSprint(card, current) {
  const tickets = card.tickets ?? [];
  if (!tickets.length || !tickets.every(isChartDone)) return null;
  const dates = tickets.map((t) => new Date(t.resolvedAt ?? NaN)).filter((d) => !Number.isNaN(d.getTime()));
  const last = dates.length ? sprintAt(new Date(Math.max(...dates))) : -Infinity;
  if (dates.length === tickets.length) return { sprint: last, estimated: false };
  // Date inconnue (ticket pas encore résolu dans Jira) : sprint planifié de la feature,
  // sans remonter avant le dernier ticket résolu.
  return { sprint: Math.max(Math.min(sprintOf(card.column) ?? current, current), last), estimated: true };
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
