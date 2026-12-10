// useTools.ts – Is Claude Code there and logged in (see src/main/tools.ts)?
// Loads it once and then hears about every change (a check, installing, logging in).
import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { type ToolsView } from '../../../shared/views/setup.ts';
import { ibis } from '../store.tsx';

export function useTools(): [ToolsView | null, (view: ToolsView) => void] {
  const [view, setView] = useState<ToolsView | null>(null);
  useEffect(() => {
    let alive = true;
    let pushed = false; // a pushed view is newer than the answer to the first question
    void ibis.tools().then((v) => {
      if (alive && !pushed && v && !failed(v)) setView(v);
    });
    const off = ibis.onTools((v) => {
      pushed = true;
      setView(v);
    });
    return () => {
      alive = false;
      off();
    };
  }, []);
  return [view, setView];
}

// Ibis cannot work: Claude Code is missing or not logged in.
export const claudeNotReady = (view: ToolsView | null) =>
  view?.claude.state === 'missing' || view?.claude.state === 'loggedOut';

// Python for the skills' maths scripts is not set up yet (optional; nothing to do on Windows).
export const pythonNotReady = (view: ToolsView | null) =>
  view?.python.state === 'missing' || view?.python.state === 'noPackages';
