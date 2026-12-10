// ParentsLogin.tsx – Choosing the parents' profile asks for the password first.
// (If there is no password yet, for example after switching from «Erwachsene», the parents set one here.)
import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { Modal } from '../components/Modal.tsx';
import { Button, ErrorText, Field, Muted, Row, Stack } from '../components/ui.styled.tsx';
import { ibis } from '../store.tsx';

export function ParentsLogin({ onOpen, onClose }: { onOpen: () => void; onClose: () => void }) {
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [pw, setPw] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    void ibis.hasParentPassword().then(setHasPassword);
  }, []);
  if (hasPassword === null) return null;
  const first = !hasPassword;

  async function submit() {
    if (first) {
      if (pw !== repeat) return setError('Die beiden Passwörter sind nicht gleich.');
      const r = await ibis.setParentPassword(pw);
      return failed(r) ? setError(r.error) : onOpen();
    }
    if (await ibis.parentLogin(pw)) onOpen();
    else setError('Falsches Passwort.');
  }

  return (
    <Modal title="Eltern" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Stack $gap="var(--space-2-5)">
          <Muted $small>
            {first
              ? 'Lege ein Passwort für die Eltern fest. Nur damit kann man Kinder hinzufügen, Material freigeben und Einstellungen ändern.'
              : 'Das Eltern-Profil ist mit einem Passwort geschützt.'}
          </Muted>
          <Field>
            {first ? 'Neues Passwort' : 'Passwort'}
            <input
              type="password"
              autoFocus
              required
              minLength={4}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete={first ? 'new-password' : 'current-password'}
            />
          </Field>
          {first && (
            <Field>
              Nochmals
              <input
                type="password"
                required
                minLength={4}
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
                autoComplete="new-password"
              />
            </Field>
          )}
          {error && <ErrorText role="alert">{error}</ErrorText>}
          <Row>
            <Button type="submit">{first ? 'Festlegen' : 'Öffnen'}</Button>
          </Row>
        </Stack>
      </form>
    </Modal>
  );
}
