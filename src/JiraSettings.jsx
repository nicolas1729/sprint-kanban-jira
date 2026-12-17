import { useEffect, useState } from 'react';
import { Button } from '@svar-ui/react-core';

import { DEFAULT_PROXY, detectFields, isConfigured, testConnection } from './jira.js';

// Page « Configuration » : connexion à Jira Server / Data Center.
export default function JiraSettings({ settings, onSave }) {
  const [s, setS] = useState(settings);
  const [test, setTest] = useState(null);
  const [savedAt, setSavedAt] = useState(null);
  useEffect(() => setS(settings), [settings]);

  const dirty = JSON.stringify(s) !== JSON.stringify(settings);
  const set = (patch) => {
    setS((prev) => ({ ...prev, ...patch }));
    setTest(null);
    setSavedAt(null);
  };

  async function runDetect() {
    setTest({ busy: true });
    try {
      const f = await detectFields(s);
      setTest({
        ok: `Points de complexité : ${f.points || 'non trouvé'} · Sprint : ${f.sprint || 'non trouvé'}.`,
      });
    } catch (e) {
      setTest({ error: e.message || String(e) });
    }
  }

  async function runTest() {
    setTest({ busy: true });
    try {
      setTest({ ok: `Connecté en tant que ${await testConnection(s)}.` });
    } catch (e) {
      setTest({ error: e.message || String(e) });
    }
  }

  function save() {
    onSave(s);
    setSavedAt(new Date());
  }

  return (
    <div className="config">
      <form
        className="config-card"
        aria-labelledby="jira-settings-title"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <header>
          <h2 id="jira-settings-title">Connexion à Jira</h2>
          <span className={`config-badge ${isConfigured(settings) ? 'ok' : ''}`}>
            {isConfigured(settings) ? 'Configurée' : 'Non configurée'}
          </span>
        </header>

        <label className="dlg-field">
          Adresse de Jira
          <input
            type="url"
            value={s.baseUrl}
            placeholder="https://jira.mon-entreprise.fr"
            onChange={(e) => set({ baseUrl: e.target.value })}
          />
          <small>Sert aux liens vers les tickets, et aux appels en mode direct.</small>
        </label>

        <label className="dlg-field">
          Jeton d'accès personnel (PAT)
          <input
            type="password"
            autoComplete="off"
            value={s.token}
            placeholder={s.mode === 'proxy' ? 'Facultatif si le proxy a son propre jeton (JIRA_TOKEN)' : ''}
            onChange={(e) => set({ token: e.target.value })}
          />
          <small>
            À créer dans Jira : Profil → Jetons d'accès personnels. Le jeton reste dans ce navigateur et n'est jamais
            inclus dans l'export JSON.
          </small>
        </label>
        <label className="dlg-check">
          <input
            type="checkbox"
            checked={s.rememberToken}
            onChange={(e) => set({ rememberToken: e.target.checked })}
          />
          Mémoriser le jeton sur ce poste (sinon il est oublié à la fermeture de l'onglet)
        </label>

        <fieldset className="dlg-field">
          <legend>Mode d'accès</legend>
          <label className="dlg-radio">
            <input type="radio" checked={s.mode === 'proxy'} onChange={() => set({ mode: 'proxy' })} />
            <span>
              <b>Proxy local</b> (recommandé) : lancez <code>npm run proxy -- {s.baseUrl || 'https://jira…'}</code> sur
              votre poste. Il relaie les lectures vers Jira sans réglage côté serveur.
            </span>
          </label>
          {s.mode === 'proxy' && (
            <input
              className="dlg-sub"
              value={s.proxyUrl}
              placeholder={DEFAULT_PROXY}
              aria-label="Adresse du proxy local"
              onChange={(e) => set({ proxyUrl: e.target.value })}
            />
          )}
          <label className="dlg-radio">
            <input type="radio" checked={s.mode === 'direct'} onChange={() => set({ mode: 'direct' })} />
            <span>
              <b>Direct</b> : l'administrateur Jira doit autoriser l'origine <code>{window.location.origin}</code>{' '}
              (liste blanche CORS).
            </span>
          </label>
        </fieldset>

        <fieldset className="dlg-field">
          <legend>Champs Jira</legend>
          <small>
            Les points de complexité (« Story Points ») et le sprint sont des champs personnalisés dont l'identifiant
            varie selon les Jira. Laissez vide pour la détection automatique, ou indiquez l'identifiant (ex.{' '}
            <code>customfield_10002</code>).
          </small>
          <div className="config-fields">
            <label>
              Story Points
              <input
                value={s.pointsField}
                placeholder="automatique"
                onChange={(e) => set({ pointsField: e.target.value })}
              />
            </label>
            <label>
              Sprint
              <input
                value={s.sprintField}
                placeholder="automatique"
                onChange={(e) => set({ sprintField: e.target.value })}
              />
            </label>
            <Button onClick={runDetect} disabled={test?.busy}>
              Détecter
            </Button>
          </div>
        </fieldset>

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
          {savedAt && !dirty && <span className="config-saved">Enregistré ✓</span>}
          <Button onClick={() => set(settings)} disabled={!dirty}>
            Annuler les modifications
          </Button>
          <Button type="primary" onClick={save} disabled={!dirty}>
            Enregistrer
          </Button>
        </div>
      </form>
    </div>
  );
}
