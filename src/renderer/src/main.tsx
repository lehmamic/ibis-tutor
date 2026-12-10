import './theme/tokens.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App.tsx';
import { reportError, reportUncaughtErrors } from './lib/reportErrors.ts';

reportUncaughtErrors();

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
    <App />
  </StrictMode>,
);
