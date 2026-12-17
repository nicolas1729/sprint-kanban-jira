import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En production, une Content-Security-Policy stricte limite les requêtes réseau
// au proxy Jira local (127.0.0.1 / localhost) et, si la variable de build
// VITE_JIRA_ORIGINS est définie (ex. « https://jira.mon-entreprise.fr »), à Jira lui-même
// pour le mode direct. Aucune autre destination n'est joignable.
const CONNECT_SRC = ['http://127.0.0.1:*', 'http://localhost:*', ...(process.env.VITE_JIRA_ORIGINS || '').split(/[\s,]+/).filter(Boolean)];

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src ${CONNECT_SRC.join(' ')}`,
  "form-action 'none'",
  "base-uri 'self'",
].join('; ');

function cspPlugin() {
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      );
    },
  };
}

// Les feuilles de style SVAR déclarent des polices hébergées sur cdn.svar.dev :
// on retire ces @font-face pour qu'aucune ressource externe ne soit chargée.
function stripRemoteFonts() {
  return {
    name: 'strip-remote-fonts',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('@svar-ui') || !/\.css($|\?)/.test(id)) return null;
      return code.replace(/@font-face\s*\{[^}]*https?:\/\/[^}]*\}/g, '');
    },
  };
}

export default defineConfig({
  // Chemins relatifs : fonctionne quel que soit le nom du dépôt GitHub Pages.
  base: './',
  plugins: [stripRemoteFonts(), react(), cspPlugin()],
});
