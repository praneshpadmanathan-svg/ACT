import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { StoreProvider } from './lib/store';
import { PrefsProvider, applyStoredPrefs } from './lib/prefs';
import { ErrorBoundary } from './components/ErrorBoundary';
import { installErrorReporting } from './lib/report';
import { registerServiceWorker } from './lib/pwa';
import { reloadForNewBuild } from './lib/chunkReload';
import { installPolish } from './lib/polish';

/* Fonts, served from our own origin (no third-party request before paint).
   Geist for reading and interface text, Geist Mono for small labels and
   numbers, Instrument Serif for headings. Latin weights only. */
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';

import './index.css';
import './premium.css';
import './app-dawn.css';
import './craft.css';
import './polish.css';

/* Catch `unhandledrejection` and `error`, and route both — along with the
   eleven console.warn sites scattered through the app — into one reporter.
   See lib/report.ts for what it does with them and why it is not Sentry. */
installErrorReporting();

/* Vite's own signal that a chunk's preload failed — the usual sign that a
   deploy replaced the build this tab was loaded from. Reload once onto the new
   one (lib/chunkReload holds the loop guard); `preventDefault` stops Vite
   throwing the error as well, since the page is about to go. If the guard says
   a reload was just tried, the error is left to reach the error boundary. */
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForNewBuild()) event.preventDefault();
});

/* Paint in the right theme on the first frame.

   This runs before `createRoot`, so `<html data-theme>` and `--text-scale`
   are already set when the browser computes the initial style. Doing it in a
   React effect instead would paint the default dark theme first and correct
   it a frame later — a flash of exactly the thing the person turned off. */
applyStoredPrefs();

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root is missing from index.html');

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <PrefsProvider>
        <StoreProvider>
          <App />
        </StoreProvider>
      </PrefsProvider>
    </ErrorBoundary>
  </StrictMode>,
);

registerServiceWorker();

/* Site-wide polish: card spotlight, image fade-in, count-up stats and the
   reading line. See lib/polish.ts. */
installPolish();
