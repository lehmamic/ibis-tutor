// useUpdates.ts – What the engine room knows about updates of the app (see src/main/updates.ts).
// Loads it once and then hears about every change (a check, the download, «ready to install»).
import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { type UpdateView } from '../../../shared/views/settings.ts';
import { ibis } from '../store.tsx';

export function useUpdates(): [UpdateView | null, (view: UpdateView) => void] {
  const [view, setView] = useState<UpdateView | null>(null);
  useEffect(() => {
    let alive = true;
    let pushed = false; // a pushed view is newer than the answer to the first question
    void ibis.updates().then((v) => {
      if (alive && !pushed && v && !failed(v)) setView(v);
    });
    const off = ibis.onUpdate((v) => {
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
