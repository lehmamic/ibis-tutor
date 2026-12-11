import './theme/tokens.css';

import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App.tsx';
import { LogMenu } from './components/LogMenu.tsx';
import { reportError, reportUncaughtErrors } from './lib/reportErrors.ts';
import { markStartupOnce } from './lib/startupMarks.ts';
import { LogViewerApp } from './log/LogViewerApp.tsx';

const LOG_VIEWER = '#log-viewer';

reportUncaughtErrors();
loadFonts();

createRoot(document.getElementById('root')!, {
  // Why console too: these options replace React's own console report.
  onUncaughtError: (error) => {
    console.error(error);
    reportError('render', error);
  },
  onCaughtError: (error) => {
    console.error(error);
    reportError('render', error);
  },
}).render(
  <StrictMode>
    {location.hash === LOG_VIEWER ? (
      <LogViewerApp />
    ) : (
      <>
        <FirstPaint />
        <App />
        <LogMenu />
      </>
    )}
  </StrictMode>,
);

// Why not a <link> in index.html: a stylesheet in the head holds back the first paint until Google answers.
function loadFonts(): void {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Lexend:wght@400;500;600&display=swap';
  document.head.append(link);
}

function FirstPaint() {
  useEffect(() => markStartupOnce('firstPaint'), []);
  return null;
}
