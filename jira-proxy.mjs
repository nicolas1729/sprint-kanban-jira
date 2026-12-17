#!/usr/bin/env node
// Proxy local en lecture seule vers Jira Server / Data Center.
//
// Le navigateur ne peut pas appeler Jira directement depuis une autre origine (CORS) :
// ce petit serveur, lancé sur votre poste, relaie uniquement les lectures utiles à
// Sprint Kanban et ajoute les en-têtes CORS pour les origines autorisées.
//
// Usage :
//   npm run proxy -- https://jira.mon-entreprise.fr
//   (ou variable d'environnement JIRA_URL)
//
// Variables d'environnement facultatives :
//   JIRA_TOKEN       jeton d'accès personnel ; sinon celui saisi dans l'application est relayé
//   PORT             port d'écoute (défaut 8787)
//   ALLOWED_ORIGINS  origines autorisées, séparées par des virgules
//   NODE_EXTRA_CA_CERTS  certificat de l'autorité interne si Jira utilise un certificat d'entreprise
//
// Aucune dépendance : Node.js 18 ou plus suffit.

import http from 'node:http';

const JIRA_URL = (process.argv[2] || process.env.JIRA_URL || '').replace(/\/+$/, '');
const JIRA_TOKEN = process.env.JIRA_TOKEN || '';
const PORT = Number(process.env.PORT) || 8787;
const ALLOWED_ORIGINS = (
  process.env.ALLOWED_ORIGINS ||
  'https://nicolas1729.github.io,https://nicolas-chevrier.github.io,http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173'
)
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (!/^https?:\/\/[^/]+/.test(JIRA_URL)) {
  console.error('Indiquez l\'URL de Jira :  npm run proxy -- https://jira.mon-entreprise.fr');
  process.exit(1);
}

// Seules ces lectures sont relayées (aucune écriture possible dans Jira).
const ALLOWED_PATHS = [/^\/rest\/api\/2\/search$/, /^\/rest\/api\/2\/issue\/[A-Za-z0-9_]+-\d+$/, /^\/rest\/api\/2\/myself$/, /^\/rest\/api\/2\/field$/];

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Accept');
    res.setHeader('Access-Control-Max-Age', '600');
    // Page publique (GitHub Pages) → adresse locale : autorisation « Private Network Access » de Chrome.
    if (req.headers['access-control-request-private-network']) {
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    return true;
  }
  return !origin; // appel hors navigateur (curl…) : accepté
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  if (!cors(req, res)) return send(res, 403, { errorMessages: [`Origine non autorisée : ${req.headers.origin}`] });
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }
  const url = new URL(req.url, 'http://localhost');
  if (req.method !== 'GET' || !ALLOWED_PATHS.some((re) => re.test(url.pathname))) {
    return send(res, 404, { errorMessages: ['Requête non relayée par le proxy.'] });
  }

  const auth = JIRA_TOKEN ? `Bearer ${JIRA_TOKEN}` : req.headers.authorization;
  const started = Date.now();
  try {
    const upstream = await fetch(JIRA_URL + url.pathname + url.search, {
      headers: { Accept: 'application/json', ...(auth ? { Authorization: auth } : {}) },
      redirect: 'manual',
    });
    const body = Buffer.from(await upstream.arrayBuffer());
    // Une redirection signale en général une page de connexion SSO : on la traite comme un refus.
    const status = upstream.status >= 300 && upstream.status < 400 ? 401 : upstream.status;
    res.writeHead(status, { 'Content-Type': upstream.headers.get('content-type') || 'application/json' });
    res.end(body);
    console.log(`${new Date().toLocaleTimeString()} ${status} ${url.pathname} (${Date.now() - started} ms)`);
  } catch (e) {
    console.error(`Jira injoignable : ${e.cause?.code || e.message}`);
    send(res, 502, { errorMessages: [`Jira injoignable depuis le proxy : ${e.cause?.code || e.message}`] });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Proxy Jira prêt sur http://127.0.0.1:${PORT} → ${JIRA_URL}`);
  console.log(`Jeton : ${JIRA_TOKEN ? 'JIRA_TOKEN (variable d\'environnement)' : 'celui saisi dans l\'application'}`);
  console.log(`Origines autorisées : ${ALLOWED_ORIGINS.join(', ')}`);
});
