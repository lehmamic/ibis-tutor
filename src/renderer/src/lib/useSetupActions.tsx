import { type ReactNode, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { type ToolsView } from '../../../shared/views/setup.ts';
import { ParentUnlock } from '../components/ParentUnlock.tsx';
import { ErrorText } from '../components/ui.styled.tsx';
import { ibis } from '../store.tsx';

type Action = () => Promise<unknown>;

export type SetupActions = {
  act: (row: string, action: Action) => Promise<void>;
  run: (row: string, action: Action) => Promise<void>;
  errorIn: (row: string) => ReactNode;
  unlockIn: (row: string) => ReactNode;
};

export function useSetupActions(setView: (view: ToolsView) => void): SetupActions {
  const [error, setError] = useState<{ row: string; text: string } | null>(null);
  const [unlock, setUnlock] = useState<{ row: string; run: Action } | null>(null);

  async function run(row: string, action: Action) {
    const r = await action();
    if (r && typeof r === 'object' && failed(r)) return setError({ row, text: r.error });
    if (r && typeof r === 'object' && 'agents' in r) setView(r as ToolsView);
  }
  // Why: installing and logging in use the parents' account, so a locked parents' password is asked first.
  async function act(row: string, action: Action) {
    setError(null);
    if ((await ibis.hasParentPassword()) && !(await ibis.parentsOpen())) return setUnlock({ row, run: action });
    await run(row, action);
  }

  return {
    act,
    run,
    errorIn: (row) => error?.row === row && <ErrorText role="alert">{error.text}</ErrorText>,
    unlockIn: (row) =>
      unlock?.row === row && (
        <ParentUnlock
          onUnlocked={() => {
            setUnlock(null);
            void run(unlock.row, unlock.run);
          }}
          onCancel={() => setUnlock(null)}
        />
      ),
  };
}
