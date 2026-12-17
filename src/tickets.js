// Tickets Jira rattachés à une feature.
// Un ticket = { key, summary, status, category, assignee, points, sprint, resolvedAt, checkedAt, error } ;
// seul `key` est saisi, le reste vient de la dernière interrogation de Jira.

// Catégories de statut Jira (champ status.statusCategory.key).
export const CATEGORIES = {
  new: { label: 'À faire', css: 'tk-new' },
  indeterminate: { label: 'En cours', css: 'tk-progress' },
  done: { label: 'Terminé', css: 'tk-done' },
};

const KEY_RE = /^[A-Z][A-Z0-9_]*-\d+$/;

export function isTicketKey(key) {
  return KEY_RE.test(key);
}

// Extrait les clés d'un texte libre : « PROJ-1, proj-2 https://jira/browse/ABC-3 ».
export function parseKeys(text) {
  const found = String(text ?? '')
    .toUpperCase()
    .match(/[A-Z][A-Z0-9_]*-\d+/g);
  return [...new Set(found ?? [])];
}

const str = (v) => (v == null ? '' : String(v));

export function normalizeTickets(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const t of list) {
    const key = str(typeof t === 'string' ? t : t?.key)
      .trim()
      .toUpperCase();
    if (!isTicketKey(key) || seen.has(key)) continue;
    seen.add(key);
    const ticket = { key };
    if (t && typeof t === 'object') {
      for (const f of ['summary', 'status', 'category', 'assignee', 'points', 'sprint', 'resolvedAt', 'checkedAt', 'error']) {
        if (t[f]) ticket[f] = str(t[f]);
      }
    }
    out.push(ticket);
  }
  return out;
}

export function ticketState(t) {
  if (t.error) return { label: t.error, css: 'tk-error' };
  if (!t.checkedAt) return { label: 'Non vérifié', css: 'tk-unknown' };
  return {
    label: t.status || CATEGORIES[t.category]?.label || 'Statut inconnu',
    css: CATEGORIES[t.category]?.css ?? 'tk-new',
  };
}

export function ticketTitle(t) {
  const lines = [t.key];
  if (t.summary) lines.push(t.summary);
  lines.push(`Statut : ${ticketState(t).label}`);
  if (hasPoints(t)) lines.push(`Points : ${t.points}`);
  if (t.assignee) lines.push(`Assigné : ${t.assignee}`);
  if (t.sprint) lines.push(`Sprint : ${t.sprint}`);
  if (t.checkedAt) lines.push(`Vérifié le ${new Date(t.checkedAt).toLocaleString('fr-FR')}`);
  return lines.join('\n');
}

export function ticketProgress(tickets = []) {
  const done = tickets.filter((t) => t.category === 'done' && !t.error).length;
  return { done, total: tickets.length };
}

// Applique le résultat d'une interrogation Jira (Map clé → infos) à une liste de tickets.
export function applyResults(tickets, results, checkedAt) {
  return tickets.map((t) => {
    const r = results.get(t.key);
    if (!r) return t;
    const next = { key: t.key, checkedAt };
    for (const [k, v] of Object.entries(r)) if (v) next[k] = v;
    return next;
  });
}

export function hasPoints(t) {
  return !t.error && t.points !== undefined && t.points !== '' && Number.isFinite(Number(t.points));
}

// Somme des points Jira des tickets, ou null si aucun ticket n'a de points
// (la feature garde alors ses points saisis à la main).
export function ticketPoints(tickets = []) {
  const withPoints = tickets.filter(hasPoints);
  if (!withPoints.length) return null;
  return Math.round(withPoints.reduce((s, t) => s + Number(t.points), 0) * 100) / 100;
}

export function sameTickets(a = [], b = []) {
  return JSON.stringify(a) === JSON.stringify(b);
}
