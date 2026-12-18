import { useCallback, useEffect, useState } from 'react';
import { Button } from '@svar-ui/react-core';

import { bookmarkletUrl, openBridgeTab, useBridgeConnected } from './bridge.js';
import { DEFAULT_PROXY, detectFields, isConfigured, testConnection } from './jira.js';

// Mode « favori » : installation du favori et liaison avec l'onglet Jira.
function BridgeSetup({ baseUrl }) {
  const connected = useBridgeConnected(baseUrl);
  const [note, setNote] = useState('');
  const url = bookmarkletUrl(baseUrl);
  // React refuse les liens « javascript: » : l'adresse est posée directement sur l'élément.
  const link = useCallback((el) => el && url && el.setAttribute('href', url), [url]);

  if (!url) return <p className="dlg-test bridge-box">Saisissez d'abord l'adresse de Jira, avec https://.</p>;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNote("Adresse copiée : créez un favori et collez-la à la place de l'adresse.");
    } catch {
      setNote('Copie impossible : glissez plutôt le bouton vers la barre de favoris.');
    }
  }

  return (
    <div className="dlg-test bridge-box">
      <ol>
        <li>
          Une seule fois, glissez ce bouton dans la barre de favoris (Ctrl+Maj+B pour l'afficher) :
          <span className="bridge-row">
            <a
              ref={link}
              className="bridge-link"
              onClick={(e) => {
                e.preventDefault();
                setNote('Ne cliquez pas ici : glissez ce bouton dans la barre de favoris.');
              }}
            >
              Connecter Sprint Kanban
            </a>
            <Button onClick={copy}>Copier l'adresse</Button>
          </span>
        </li>
        <li>
          Ouvrez Jira depuis ici et connectez-vous si besoin :
          <span className="bridge-row">
            <Button
              onClick={() =>
                setNote(openBridgeTab(baseUrl) ? '' : 'Onglet bloqué par le navigateur : autorisez les fenêtres pour ce site.')
              }
            >
              Relier Jira ↗
            </Button>
          </span>
        </li>
        <li>Dans cet onglet Jira, cliquez sur le favori, puis revenez ici en gardant l'onglet ouvert.</li>
      </ol>
      {note && <p className="bridge-note">{note}</p>}
      <p className={`bridge-state ${connected ? 'ok' : ''}`} role="status">
        {connected ? '● Onglet Jira relié' : '○ Onglet Jira non relié'}
      </p>
      <small>Si l'adresse de Jira change, remplacez le favori. Après un rechargement de l'onglet Jira, recliquez dessus.</small>
    </div>
  );
}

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
          <small>Sert aux liens vers les tickets, et aux modes favori et direct.</small>
        </label>

        {s.mode !== 'bridge' && (
          <>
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
          </>
        )}

        <fieldset className="dlg-field">
          <legend>Mode d'accès</legend>
          <label className="dlg-radio">
            <input type="radio" checked={s.mode === 'proxy'} onChange={() => set({ mode: 'proxy' })} />
            <span>
              <b>Proxy local</b> : lancez <code>npm run proxy -- {s.baseUrl || 'https://jira…'}</code> sur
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
            <input type="radio" checked={s.mode === 'bridge'} onChange={() => set({ mode: 'bridge' })} />
            <span>
              <b>Favori dans l'onglet Jira</b> : rien à installer et pas de jeton. Un onglet Jira où vous êtes connecté
              fait les lectures.
            </span>
          </label>
          {s.mode === 'bridge' && <BridgeSetup baseUrl={s.baseUrl} />}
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
