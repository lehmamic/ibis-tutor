import { useState } from 'react';

import { ibis } from '../store.tsx';
import { Icon, Lock } from './Icon.tsx';
import { UnlockForm } from './ToolsSetup.styled.tsx';
import { Button, ErrorText, Field, Notice, Row, Stack } from './ui.styled.tsx';

export function ParentUnlock({ onUnlocked, onCancel }: { onUnlocked: () => void; onCancel: () => void }) {
  const [pw, setPw] = useState('');
  const [wrong, setWrong] = useState(false);
  return (
    <Notice $tone="warm">
      <UnlockForm
        onSubmit={async (e) => {
          e.preventDefault();
          if (await ibis.parentLogin(pw)) onUnlocked();
          else setWrong(true);
        }}
      >
        <Stack $gap="var(--space-2)">
          <Field>
            <span>
              <Icon of={Lock} size={16} /> Das machen die Eltern. Eltern-Passwort:
            </span>
            <input
              type="password"
              autoFocus
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete="current-password"
            />
          </Field>
          <Row>
            <Button type="submit" $small>
              OK
            </Button>
            <Button type="button" $small $variant="quiet" onClick={onCancel}>
              Abbrechen
            </Button>
            {wrong && <ErrorText role="alert">Falsches Passwort.</ErrorText>}
          </Row>
        </Stack>
      </UnlockForm>
    </Notice>
  );
}
