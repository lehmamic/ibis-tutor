// MissingFolder.tsx – The data folder the parents chose is not there (e.g. an external drive that is not plugged in).
// The app shows only this message and touches no files, so nothing looks like a first start.
import { styled } from 'next-yak';
import { useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { AppIcon } from '../components/Pictures.tsx';
import { Button, ErrorText, Field, Muted, Row, Sheet, Stack } from '../components/ui.styled.tsx';
import { FolderPath } from '../pages/parents/parents.styled.tsx';
import { ibis } from '../store.tsx';

const Center = styled.div`
  max-width: var(--dialog-narrow);
  margin: var(--space-7) auto;
  padding: 0 var(--space-4);
`;

// hasPassword: going back to the default folder needs the parents' password (a kid must not get past the lock).
export function MissingFolder({ folder, hasPassword }: { folder: string; hasPassword: boolean }) {
  const [error, setError] = useState('');
  const [pw, setPw] = useState('');
  const act = async (work: Promise<unknown>) => {
    const r = await work;
    if (failed(r)) setError((r as { error: string }).error);
  };
  return (
    <Center>
      <Sheet>
        <Row>
          <AppIcon size={64} />
          <h1>Datenordner nicht gefunden</h1>
        </Row>
        <Stack $gap="var(--space-2-5)">
          <Muted>Ibis Tutor findet den Ordner mit den Daten nicht:</Muted>
          <FolderPath>{folder}</FolderPath>
          <Muted $small>
            Liegt er auf einem externen Laufwerk oder im Netz? Dann schliess es an und versuch es nochmals. Mit
            «Standardordner verwenden» startet Ibis Tutor mit dem Ordner ~/.ibis-tutor. Der gewählte Ordner bleibt, wie
            er ist.{hasPassword ? ' Das geht nur mit dem Eltern-Passwort.' : ''}
          </Muted>
          {hasPassword && (
            <Field>
              Eltern-Passwort (nur für «Standardordner verwenden»)
              <input
                type="password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                autoComplete="current-password"
              />
            </Field>
          )}
          {error && <ErrorText role="alert">{error}</ErrorText>}
          <Row>
            <Button onClick={() => act(ibis.retryDataFolder())}>Nochmals versuchen</Button>
            <Button $variant="ghost" onClick={() => act(ibis.useDefaultDataFolder(pw))}>
              Standardordner verwenden
            </Button>
          </Row>
        </Stack>
      </Sheet>
    </Center>
  );
}
