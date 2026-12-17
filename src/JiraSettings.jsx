import { useState } from 'react';
import { Button } from '@svar-ui/react-core';

import { DEFAULT_PROXY, testConnection } from './jira.js';

// Fenêtre de réglage de la connexion à Jira Server / Data Center.
export default function JiraSettings({ settings, onSave, onClose }) {
  const [s, setS] = useState(settings);
  const [test, setTest] = useState(null);
  const set = (patch) => {
    setS((prev) => ({ ...prev, ...patch }));
    setTest(null);
  };

  async function runTest() {
    setTest({ busy: true });
    try {
      setTest({ ok: `Connecté en tant que ${await testConnection(s)}.` });
    } catch (e) {
      setTest({ error: e.message || String(e) });
    }
  }

  return (
    <div className="dlg-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="dlg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="jira-settings-title"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(s);
        }}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <h2 id="jira-settings-title">Connexion à Jira</h2>

        <label className="dlg-field">
          URL de Jira
          <input
            type="url"
            value={s.baseUrl}
            placeholder="https://jira.mon-entreprise.fr"
            onChange={(e) => set({ baseUrl: e.target.value })}
          />
          <small>Sert aux liens vers les tickets, et aux appels en mode direct.</small>
        </label>

        <fieldset className="dlg-field">
          <legend>Mode d'accès</legend>
          <label className="dlg-radio">
            <input type="radio" checked={s.mode === 'proxy'} onChange={() => set({ mode: 'proxy' })} />
            <span>
              <b>Proxy local</b> (recommandé) — lancez <code>npm run proxy -- {s.baseUrl || 'https://jira…'}</code> sur
              votre poste : il relaie les lectures vers Jira sans réglage côté serveur.
            </span>
          </label>
          {s.mode === 'proxy' && (
            <input
              className="dlg-sub"
              value={s.proxyUrl}
              placeholder={DEFAULT_PROXY}
              aria-label="URL du proxy local"
              onChange={(e) => set({ proxyUrl: e.target.value })}
            />
          )}
          <label className="dlg-radio">
            <input type="radio" checked={s.mode === 'direct'} onChange={() => set({ mode: 'direct' })} />
            <span>
              <b>Direct</b> — l'administrateur Jira doit autoriser l'origine <code>{window.location.origin}</code>{' '}
              (liste blanche CORS).
            </span>
          </label>
        </fieldset>

        <label className="dlg-field">
          Jeton d'accès personnel (PAT)
          <input
            type="password"
            autoComplete="off"
            value={s.token}
            placeholder={s.mode === 'proxy' ? 'Facultatif si le proxy a son propre jeton (JIRA_TOKEN)' : ''}
            onChange={(e) => set({ token: e.target.value })}
          />
          <small>Jira → Profil → Jetons d'accès personnels. Le jeton n'est jamais inclus dans l'export JSON.</small>
        </label>
        <label className="dlg-check">
          <input
            type="checkbox"
            checked={s.rememberToken}
            onChange={(e) => set({ rememberToken: e.target.checked })}
          />
          Mémoriser le jeton sur ce poste (sinon il est oublié à la fermeture de l'onglet)
        </label>

        {test && (
          <p className={`dlg-test ${test.error ? 'ko' : test.ok ? 'ok' : ''}`}>
            {test.busy ? 'Test en cours…' : test.error || test.ok}
          </p>
        )}

        <div className="dlg-actions">
          <Button onClick={runTest} disabled={test?.busy}>
            Tester la connexion
          </Button>
          <span className="dlg-spacer" />
          <Button onClick={onClose}>Annuler</Button>
          <Button type="primary" onClick={() => onSave(s)}>
            Enregistrer
          </Button>
        </div>
      </form>
    </div>
  );
}
