import { useSyncExternalStore } from 'react';

// Mode « favori » : sans proxy, sans CORS et sans jeton.
// L'application ouvre Jira dans un onglet ; un favori (bookmarklet) cliqué dans cet onglet y lit
// Jira avec la session de l'utilisateur et renvoie les réponses par postMessage.
// Chaque côté vérifie l'origine de l'autre, et le favori n'accepte que quelques lectures.

const ACK_TIMEOUT = 4000; // l'onglet Jira doit accuser réception rapidement…
const REPLY_TIMEOUT = 60000; // …mais Jira peut être lent à répondre.

// Code exécuté dans l'onglet Jira. Il est converti en texte : il ne doit rien utiliser
// d'extérieur à la fonction, hormis son paramètre.
function bookmarkletMain(cfg) {
  var w = window;
  if (w.location.origin !== cfg.jira) {
    w.alert('Sprint Kanban : ce favori doit être cliqué dans un onglet de ' + cfg.jira + ' (ici : ' + w.location.origin + ').');
    return;
  }
  var app = w.opener;
  if (!app || app.closed) {
    w.alert("Sprint Kanban : cet onglet n'est pas relié à l'application. Ouvrez Jira avec le bouton « Relier Jira » de Sprint Kanban, puis recliquez sur ce favori.");
    return;
  }
  if (w.__sprintKanbanStop) w.__sprintKanbanStop();

  var send = function (m) {
    app.postMessage(m, cfg.app);
  };
  var hello = function () {
    if (!app.closed) send({ type: 'sk-hello' });
  };
  // Lecture seule, limitée aux adresses utiles à l'application.
  var allowed = /^\/rest\/api\/2\/(search|field|myself|issue\/[A-Za-z][A-Za-z0-9_]*-\d+)(\?[^#]*)?$/;
  var onMessage = function (e) {
    if (e.origin !== cfg.app || e.source !== app) return;
    var d = e.data;
    if (!d || d.type !== 'sk-get' || typeof d.path !== 'string') return;
    send({ type: 'sk-ack', id: d.id });
    if (!allowed.test(d.path)) {
      send({ type: 'sk-reply', id: d.id, status: 400, body: { errorMessages: ['Requête non autorisée par le favori.'] } });
      return;
    }
    w.fetch(cfg.base + d.path, { headers: { Accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) {
        return r.json().then(
          function (b) {
            send({ type: 'sk-reply', id: d.id, status: r.status, body: b });
          },
          function () {
            // Une page HTML à la place du JSON : en général l'écran de connexion.
            send({ type: 'sk-reply', id: d.id, status: r.ok ? 401 : r.status, body: null });
          },
        );
      })
      .catch(function () {
        send({ type: 'sk-reply', id: d.id, status: 0, body: null });
      });
  };
  var onLeave = function () {
    send({ type: 'sk-bye' });
  };

  var box = w.document.createElement('div');
  box.textContent = 'Sprint Kanban relié : gardez cet onglet ouvert';
  box.style.cssText =
    'position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:10px 14px;border-radius:6px;background:#006644;color:#fff;font:600 13px sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.3)';
  w.document.body.appendChild(box);

  w.addEventListener('message', onMessage);
  w.addEventListener('pagehide', onLeave);
  // Se signale régulièrement : la liaison se rétablit seule si l'application est rechargée.
  var timer = w.setInterval(hello, 2000);
  w.__sprintKanbanStop = function () {
    w.clearInterval(timer);
    w.removeEventListener('message', onMessage);
    w.removeEventListener('pagehide', onLeave);
    box.remove();
  };
  hello();
}

function parseBase(baseUrl) {
  try {
    const u = new URL(String(baseUrl || '').trim());
    if (!/^https?:$/.test(u.protocol)) return null;
    return { origin: u.origin, path: u.pathname.replace(/\/+$/, '') };
  } catch {
    return null;
  }
}

// Adresse du favori, propre à cette application et à ce Jira (null si l'adresse est invalide).
export function bookmarkletUrl(baseUrl) {
  const base = parseBase(baseUrl);
  if (!base) return null;
  const cfg = { app: window.location.origin, jira: base.origin, base: base.path };
  return `javascript:${encodeURIComponent(`(${bookmarkletMain.toString()})(${JSON.stringify(cfg)});`)}`;
}

// ---------- Côté application ----------

const sources = new Map(); // origine Jira → fenêtre reliée
const pending = new Map(); // id → { origin, source, ack, done }
const listeners = new Set();

function setSource(origin, source) {
  if (sources.get(origin) === source) return;
  if (source) sources.set(origin, source);
  else sources.delete(origin);
  listeners.forEach((l) => l());
}

window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || typeof d.type !== 'string' || !d.type.startsWith('sk-') || !e.source) return;
  if (d.type === 'sk-hello') setSource(e.origin, e.source);
  else if (d.type === 'sk-bye') {
    if (sources.get(e.origin) === e.source) setSource(e.origin, null);
  } else {
    const p = pending.get(d.id);
    if (!p || p.origin !== e.origin || p.source !== e.source) return;
    if (d.type === 'sk-ack') p.ack();
    else if (d.type === 'sk-reply') p.done(d);
  }
});

export function isBridgeConnected(baseUrl) {
  const base = parseBase(baseUrl);
  const source = base && sources.get(base.origin);
  return !!source && !source.closed;
}

export function useBridgeConnected(baseUrl) {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      // La fermeture de l'onglet Jira n'émet pas toujours d'événement : on la surveille.
      const timer = setInterval(l, 1000);
      return () => {
        clearInterval(timer);
        listeners.delete(l);
      };
    },
    () => isBridgeConnected(baseUrl),
  );
}

// Ouvre l'onglet Jira. Sans « noopener » : le favori a besoin du lien avec cette page.
export function openBridgeTab(baseUrl) {
  if (!parseBase(baseUrl)) return false;
  return !!window.open(baseUrl.trim(), 'sprint-kanban-jira');
}

// Demande une lecture à l'onglet Jira ; renvoie { status, body }.
export function bridgeGet(baseUrl, path) {
  const origin = parseBase(baseUrl)?.origin;
  const source = origin && sources.get(origin);
  return new Promise((resolve, reject) => {
    if (!source || source.closed) {
      if (source) setSource(origin, null);
      reject(new Error('Jira n\'est pas relié : cliquez sur « Relier Jira », puis sur le favori dans l\'onglet Jira.'));
      return;
    }
    const id = crypto.randomUUID();
    let timer;
    const finish = (fn, value) => {
      clearTimeout(timer);
      pending.delete(id);
      fn(value);
    };
    timer = setTimeout(() => {
      setSource(origin, null);
      finish(reject, new Error("L'onglet Jira ne répond plus : recliquez sur le favori dans cet onglet."));
    }, ACK_TIMEOUT);
    pending.set(id, {
      origin,
      source,
      ack: () => {
        clearTimeout(timer);
        timer = setTimeout(() => finish(reject, new Error('Jira met trop de temps à répondre.')), REPLY_TIMEOUT);
      },
      done: ({ status, body }) => finish(resolve, { status, body }),
    });
    source.postMessage({ type: 'sk-get', id, path }, origin);
  });
}
