import { createContext, useContext } from 'react';

import { bridgeGet } from './bridge.js';

// Connexion à Jira Server / Data Center (API REST v2).
// Les réglages restent dans le navigateur ; le jeton n'est jamais exporté dans le JSON.

const SETTINGS_KEY = 'sprint-kanban-jira:settings';
const TOKEN_KEY = 'sprint-kanban-jira:token';

export const DEFAULT_PROXY = 'http://127.0.0.1:8787';

export const DEFAULT_SETTINGS = {
  baseUrl: '', // https://jira.mon-entreprise.fr (sert aussi aux liens « browse »)
  mode: 'proxy', // 'proxy' (proxy local fourni), 'bridge' (favori dans un onglet Jira) ou 'direct' (CORS autorisé)
  proxyUrl: DEFAULT_PROXY,
  token: '', // jeton d'accès personnel (PAT) ; vide si le proxy fournit le sien
  rememberToken: false,
  pointsField: '', // champ « Story Points » (customfield_…) ; vide = détection automatique
  sprintField: '', // champ « Sprint » (customfield_…) ; vide = détection automatique
};

function read(storage, key) {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function write(storage, key, value) {
  try {
    if (value) storage.setItem(key, value);
    else storage.removeItem(key);
  } catch {
    // stockage indisponible : réglage conservé pour la session seulement
  }
}

export function loadSettings() {
  let saved = {};
  try {
    saved = JSON.parse(read(localStorage, SETTINGS_KEY) || '{}');
  } catch {
    saved = {};
  }
  const s = { ...DEFAULT_SETTINGS, ...saved };
  s.token = (s.rememberToken ? read(localStorage, TOKEN_KEY) : read(sessionStorage, TOKEN_KEY)) || '';
  return s;
}

export function saveSettings(s) {
  const { token, ...rest } = s;
  write(localStorage, SETTINGS_KEY, JSON.stringify(rest));
  // Jeton : mémorisé sur le poste uniquement si demandé, sinon le temps de l'onglet.
  write(localStorage, TOKEN_KEY, s.rememberToken ? token : '');
  write(sessionStorage, TOKEN_KEY, s.rememberToken ? '' : token);
}

const trimUrl = (u) => String(u || '').trim().replace(/\/+$/, '');

export function isConfigured(s) {
  // L'adresse de Jira est toujours requise (liens vers les tickets) ; le proxy a une adresse par défaut.
  return !!trimUrl(s.baseUrl);
}

export function browseUrl(s, key) {
  const base = trimUrl(s.baseUrl);
  return base ? `${base}/browse/${encodeURIComponent(key)}` : null;
}

function apiBase(s) {
  return s.mode === 'proxy' ? trimUrl(s.proxyUrl) || DEFAULT_PROXY : trimUrl(s.baseUrl);
}

export class JiraError extends Error {}

// Lecture par l'onglet Jira relié (mode favori) : la session Jira du navigateur sert d'authentification.
async function getByBridge(s, path) {
  let res;
  try {
    res = await bridgeGet(s.baseUrl, path);
  } catch (e) {
    throw new JiraError(e.message);
  }
  if (res.status === 0) throw new JiraError("Jira injoignable depuis son onglet : rechargez-le, puis recliquez sur le favori.");
  if (res.status === 401) throw new JiraError("Session Jira expirée : reconnectez-vous dans l'onglet Jira, puis recliquez sur le favori.");
  return res;
}

async function getByFetch(s, path) {
  const headers = { Accept: 'application/json' };
  if (s.token) headers.Authorization = `Bearer ${s.token.trim()}`;
  let res;
  try {
    res = await fetch(apiBase(s) + path, { headers, credentials: 'omit', cache: 'no-store' });
  } catch {
    throw new JiraError(
      s.mode === 'proxy'
        ? 'Proxy Jira injoignable : est-il lancé (npm run proxy) ?'
        : "Jira injoignable : l'URL est-elle juste et l'origine de cette page autorisée (CORS) par Jira ?",
    );
  }
  if (res.status === 401) throw new JiraError('Authentification refusée : vérifiez le jeton.');
  let body = null;
  try {
    body = await res.json();
  } catch {
    // réponse non JSON
  }
  return { status: res.status, body };
}

async function get(s, path) {
  const { status, body } = await (s.mode === 'bridge' ? getByBridge(s, path) : getByFetch(s, path));
  if (status === 403) throw new JiraError('Accès refusé par Jira (403).');
  if (status < 200 || status >= 300) {
    const msg = body?.errorMessages?.join(' ') || body?.error || `HTTP ${status}`;
    const err = new JiraError(msg);
    err.status = status;
    throw err;
  }
  return body;
}

export async function testConnection(s) {
  const me = await get(s, '/rest/api/2/myself');
  return me?.displayName || me?.name || 'utilisateur inconnu';
}

// ---------- Champs personnalisés : points de complexité et sprint ----------
// Leurs identifiants (customfield_xxxxx) varient d'une instance Jira à l'autre :
// ils sont détectés via /rest/api/2/field, sauf s'ils sont forcés dans la Configuration.

const SPRINT_SCHEMA = 'com.pyxis.greenhopper.jira:gh-sprint';
const POINTS_NAMES = [/^story points?$/i, /^points de complexit[ée]$/i, /^story point estimate$/i, /^points?$/i];

const detected = new Map(); // apiBase → Promise<{ points, sprint }>

export async function detectFields(s) {
  const fields = await get(s, '/rest/api/2/field');
  const list = Array.isArray(fields) ? fields : [];
  const isNumber = (f) => f.schema?.type === 'number';
  let points = '';
  for (const re of POINTS_NAMES) {
    const f = list.find((x) => re.test(String(x.name || '').trim()) && isNumber(x));
    if (f) {
      points = f.id;
      break;
    }
  }
  const sprint = list.find((x) => x.schema?.custom === SPRINT_SCHEMA)?.id || '';
  return { points, sprint };
}

async function customFields(s) {
  const manual = { points: (s.pointsField || '').trim(), sprint: (s.sprintField || '').trim() };
  if (manual.points && manual.sprint) return manual;
  const base = apiBase(s);
  if (!detected.has(base)) {
    // Échec de détection (ancien proxy, droits…) : on continue sans ces champs,
    // et on retentera à la prochaine interrogation.
    detected.set(
      base,
      detectFields(s).catch(() => {
        detected.delete(base);
        return { points: '', sprint: '' };
      }),
    );
  }
  const auto = await detected.get(base);
  return { points: manual.points || auto.points, sprint: manual.sprint || auto.sprint };
}

export function forgetDetectedFields() {
  detected.clear();
}

// Valeur du champ Sprint : objets { name, state } (DC récent) ou chaînes
// « com.atlassian.greenhopper.service.sprint.Sprint@…[id=1,state=ACTIVE,name=Sprint 9,…] ».
export function sprintNames(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list
    .map((v) => {
      if (v && typeof v === 'object') return { name: v.name || '', state: v.state || '' };
      const s = String(v);
      return {
        name: /(?:^|[,[])name=([^,\]]*)/.exec(s)?.[1] || '',
        state: /(?:^|[,[])state=([^,\]]*)/.exec(s)?.[1] || '',
      };
    })
    .filter((x) => x.name);
}

// Sprint affecté : le sprint actif s'il y en a un, sinon le plus récent.
function currentSprint(value) {
  const names = sprintNames(value);
  return (names.find((x) => /active/i.test(x.state)) || names[names.length - 1])?.name || '';
}

const BASE_FIELDS = ['summary', 'status', 'assignee', 'resolutiondate'];
const BATCH = 50;

function fieldList(cf, extra = []) {
  return [...BASE_FIELDS, ...extra, cf.points, cf.sprint].filter(Boolean).join(',');
}

function toInfo(issue, cf) {
  const f = issue.fields || {};
  const points = cf.points ? f[cf.points] : null;
  return {
    summary: f.summary || '',
    status: f.status?.name || '',
    category: f.status?.statusCategory?.key || '',
    assignee: f.assignee?.displayName || '',
    // Date de résolution (sert au burn-up) ; « +0100 » → « +01:00 » pour tous les navigateurs.
    resolvedAt: (f.resolutiondate || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'),
    points: typeof points === 'number' && Number.isFinite(points) ? String(points) : '',
    sprint: cf.sprint ? currentSprint(f[cf.sprint]) : '',
  };
}

async function fetchOne(s, key, cf) {
  try {
    const issue = await get(s, `/rest/api/2/issue/${encodeURIComponent(key)}?fields=${fieldList(cf)}`);
    return toInfo(issue, cf);
  } catch (e) {
    if (e.status === 404) return { error: 'Introuvable' };
    throw e;
  }
}

// Interroge Jira pour une liste de clés ; renvoie une Map clé → infos (ou { error }).
export async function fetchTickets(s, keys, onProgress) {
  const cf = await customFields(s);
  const results = new Map();
  const unique = [...new Set(keys)];
  for (let i = 0; i < unique.length; i += BATCH) {
    const batch = unique.slice(i, i + BATCH);
    const jql = `key in (${batch.join(',')})`;
    const params = new URLSearchParams({
      jql,
      fields: fieldList(cf),
      maxResults: String(batch.length),
      validateQuery: 'warn', // une clé inexistante ne fait pas échouer toute la requête
    });
    try {
      const data = await get(s, `/rest/api/2/search?${params}`);
      for (const issue of data.issues || []) results.set(issue.key, toInfo(issue, cf));
      // Ticket renommé/déplacé : Jira le renvoie sous sa nouvelle clé.
      for (const key of batch) {
        if (!results.has(key)) results.set(key, await fetchOne(s, key, cf));
      }
    } catch (e) {
      if (e.status !== 400) throw e;
      // JQL refusée (ex. projet inconnu) : on interroge les tickets un par un.
      for (const key of batch) results.set(key, await fetchOne(s, key, cf));
    }
    onProgress?.(Math.min(i + BATCH, unique.length), unique.length);
  }
  return results;
}

// Détail d'un ticket, lu à la demande (la description n'est pas stockée).
export async function fetchTicketDetail(s, key) {
  const cf = await customFields(s);
  const extra = ['description', 'issuetype', 'priority', 'reporter', 'updated'];
  const issue = await get(s, `/rest/api/2/issue/${encodeURIComponent(key)}?fields=${fieldList(cf, extra)}`);
  const f = issue.fields || {};
  return {
    ...toInfo(issue, cf),
    key: issue.key || key,
    description: f.description || '',
    type: f.issuetype?.name || '',
    priority: f.priority?.name || '',
    reporter: f.reporter?.displayName || '',
    updated: f.updated || '',
    sprints: cf.sprint ? sprintNames(f[cf.sprint]) : [],
    fields: cf,
  };
}

// Fournit aux cartes et à l'éditeur les réglages, l'interrogation de Jira
// et l'ouverture de la fiche d'un ticket.
export const JiraContext = createContext({ settings: DEFAULT_SETTINGS, query: null, openTicket: null });

export function useJira() {
  return useContext(JiraContext);
}
