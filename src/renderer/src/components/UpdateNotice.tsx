// UpdateNotice.tsx – A small card in the sidebar when a new version of the app is there.
// «Update bereit»: one click restarts the app with the new version. Everyone sees it (kids too):
// a running practice is saved and goes on after the restart.
// A version that is only found (auto updates off) is not shown here: the parents decide in the settings.
import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { useUpdates } from '../lib/useUpdates.ts';
import { ibis } from '../store.tsx';
import { Download, Icon, RefreshCw } from './Icon.tsx';
import { Bar, Button, ErrorText } from './ui.styled.tsx';
import { Card } from './UpdateNotice.styled.tsx';

export function UpdateNotice() {
  const [view] = useUpdates();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const status = view?.status;
  const key = status ? status.state + ('version' in status ? status.version : '') : '';
  useEffect(() => {
    setBusy(false);
    setError('');
  }, [key]); // a new state: old errors and «busy» are gone
  if (!status || (status.state !== 'downloading' && status.state !== 'ready')) return null;

  async function install() {
    setBusy(true);
    const r = await ibis.installUpdate();
    if (failed(r)) {
      setBusy(false);
      setError(r.error);
    } else setTimeout(() => setBusy(false), 10_000); // normally the app is gone by then; if not, the button works again
  }

  return (
    <Card aria-live="polite" aria-label="Update">
      {status.state === 'ready' && (
        <>
          <b>
            <Icon of={RefreshCw} size={16} /> Update bereit
          </b>
          <small>Version {status.version} ist geladen. Die App startet dafür kurz neu.</small>
          <Button $small onClick={install} disabled={busy}>
            {busy ? 'Startet neu …' : 'Jetzt installieren'}
          </Button>
        </>
      )}
      {status.state === 'downloading' && (
        <>
          <b>
            <Icon of={Download} size={16} /> Version {status.version} wird geladen
          </b>
          <Bar percent={status.percent} />
        </>
      )}
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Card>
  );
}
