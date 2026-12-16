import { useEffect, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import type { SubjectPageView } from '../../../../shared/views/workspace.ts';
import { ibis, useKid } from '../../store.tsx';

export function useSubjectPage(subjectId: string): SubjectPageView | null {
  const { profile, loads } = useKid();
  const [page, setPage] = useState<{ subjectId: string; view: SubjectPageView } | null>(null);
  useEffect(() => {
    let live = true;
    void ibis.subjectPage(profile.id, subjectId).then((r) => {
      // Why silent: the workspace sections only add to the page; without them the subject still works.
      if (live && !failed(r)) setPage({ subjectId, view: r });
    });
    return () => {
      live = false;
    };
  }, [profile.id, subjectId, loads]);
  return page?.subjectId === subjectId ? page.view : null;
}
