import { createContext, useContext } from 'react';

// Connexion à Jira Server / Data Center (API REST v2).
// Les réglages restent dans le navigateur ; le jeton n'est jamais exporté dans le JSON.

const SETTINGS_KEY = 'sprint-kanban-jira:settings';
const TOKEN_KEY = 'sprint-kanban-jira:token';

export const DEFAULT_PROXY = 'http://127.0.0.1:8787';

export const DEFAULT_SETTINGS = {
  baseUrl: '', // https://jira.mon-entreprise.fr (sert aussi aux liens « browse »)
  mode: 'proxy', // 'proxy' (proxy local fourni) ou 'direct' (CORS autorisé côté Jira)
  proxyUrl: DEFAULT_PROXY,
  token: '', // jeton d'accès personnel (PAT) ; vide si le proxy fournit le sien
  rememberToken: false,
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

async function get(s, path) {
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
  if (res.status === 403) throw new JiraError('Accès refusé par Jira (403).');
  let body = null;
  try {
    body = await res.json();
  } catch {
    // réponse non JSON
  }
  if (!res.ok) {
    const msg = body?.errorMessages?.join(' ') || body?.error || `HTTP ${res.status}`;
    const err = new JiraError(msg);
    err.status = res.status;
    throw err;
  }
  return body;
}

export async function testConnection(s) {
  const me = await get(s, '/rest/api/2/myself');
  return me?.displayName || me?.name || 'utilisateur inconnu';
}

const FIELDS = 'summary,status,assignee,resolutiondate';
const BATCH = 50;

function toInfo(issue) {
  const f = issue.fields || {};
  return {
    summary: f.summary || '',
    status: f.status?.name || '',
    category: f.status?.statusCategory?.key || '',
    assignee: f.assignee?.displayName || '',
    // Date de résolution (sert au burn-up) ; « +0100 » → « +01:00 » pour tous les navigateurs.
    resolvedAt: (f.resolutiondate || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'),
  };
}

async function fetchOne(s, key) {
  try {
    const issue = await get(s, `/rest/api/2/issue/${encodeURIComponent(key)}?fields=${FIELDS}`);
    return toInfo(issue);
  } catch (e) {
    if (e.status === 404) return { error: 'Introuvable' };
    throw e;
  }
}

// Interroge Jira pour une liste de clés ; renvoie une Map clé → infos (ou { error }).
export async function fetchTickets(s, keys, onProgress) {
  const results = new Map();
  const unique = [...new Set(keys)];
  for (let i = 0; i < unique.length; i += BATCH) {
    const batch = unique.slice(i, i + BATCH);
    const jql = `key in (${batch.join(',')})`;
    const params = new URLSearchParams({
      jql,
      fields: FIELDS,
      maxResults: String(batch.length),
      validateQuery: 'warn', // une clé inexistante ne fait pas échouer toute la requête
    });
    try {
      const data = await get(s, `/rest/api/2/search?${params}`);
      for (const issue of data.issues || []) results.set(issue.key, toInfo(issue));
      // Ticket renommé/déplacé : Jira le renvoie sous sa nouvelle clé.
      for (const key of batch) {
        if (!results.has(key)) results.set(key, await fetchOne(s, key));
      }
    } catch (e) {
      if (e.status !== 400) throw e;
      // JQL refusée (ex. projet inconnu) : on interroge les tickets un par un.
      for (const key of batch) results.set(key, await fetchOne(s, key));
    }
    onProgress?.(Math.min(i + BATCH, unique.length), unique.length);
  }
  return results;
}

// Fournit aux cartes et à l'éditeur les réglages et l'interrogation de Jira.
export const JiraContext = createContext({ settings: DEFAULT_SETTINGS, query: null });

export function useJira() {
  return useContext(JiraContext);
}
