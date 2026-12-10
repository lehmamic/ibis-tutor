import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { type UpdateView } from '../../../shared/views/settings.ts';
import { ibis } from '../store.tsx';

export function useUpdates(): [UpdateView | null, (view: UpdateView) => void] {
  const [view, setView] = useState<UpdateView | null>(null);
  useEffect(() => {
    let alive = true;
    // Why: a pushed view is newer than the answer to the first question, which may arrive later.
    let pushed = false;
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
