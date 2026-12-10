import { useEffect, useState } from 'react';

import { failed, type MenuAction } from '../../../shared/contracts/api.ts';
import { ParentsLogin } from '../dialogs/ParentsLogin.tsx';
import { ibis } from '../store.tsx';
import { Modal } from './Modal.tsx';
import { ErrorText } from './ui.styled.tsx';

const LOG_ACTIONS = ['log:view', 'log:reveal', 'log:save'] as const;
type LogAction = (typeof LOG_ACTIONS)[number];

const isLogAction = (action: MenuAction): action is LogAction => (LOG_ACTIONS as readonly string[]).includes(action);

const run = (action: LogAction) =>
  action === 'log:view' ? ibis.openLogViewer() : action === 'log:reveal' ? ibis.openLog() : ibis.saveLog();

export function LogMenu() {
  const [waiting, setWaiting] = useState<LogAction | null>(null);
  const [error, setError] = useState('');
  const start = async (action: LogAction, openedForIt: boolean) => {
    const answer = await run(action);
    if (failed(answer)) setError(answer.error);
    // Why not for the viewer: it reads while it is open; the lock closes by timeout and the viewer then hides the log.
    if (openedForIt && action !== 'log:view') void ibis.parentLogout();
  };
  useEffect(
    () =>
      ibis.onMenu((action) => {
        if (!isLogAction(action)) return;
        void ibis.parentsOpen().then((open) => (open ? start(action, false) : setWaiting(action)));
      }),
    [],
  );
  return (
    <>
      {waiting && (
        <ParentsLogin
          onClose={() => setWaiting(null)}
          onOpen={() => {
            setWaiting(null);
            void start(waiting, true);
          }}
        />
      )}
      {error && (
        <Modal title="Protokoll" onClose={() => setError('')}>
          <ErrorText role="alert">{error}</ErrorText>
        </Modal>
      )}
    </>
  );
}
