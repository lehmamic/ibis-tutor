import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { type ToolsView } from '../../../shared/views/setup.ts';
import { ibis } from '../store.tsx';

export function useTools(): [ToolsView | null, (view: ToolsView) => void] {
  const [view, setView] = useState<ToolsView | null>(null);
  useEffect(() => {
    let alive = true;
    // Why: a pushed view is newer than the answer to the first question, which may arrive later.
    let pushed = false;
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

export const claudeNotReady = (view: ToolsView | null) =>
  view?.claude.state === 'missing' || view?.claude.state === 'loggedOut';

export const pythonNotReady = (view: ToolsView | null) =>
  view?.python.state === 'missing' || view?.python.state === 'noPackages';
