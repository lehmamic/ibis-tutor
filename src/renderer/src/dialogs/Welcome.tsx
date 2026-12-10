// Welcome.tsx – The very first start: nobody is there yet.
// 1. For kids or for adults?  Adults are done here: they get a profile of their own (adultProfile.ts).
// 2. Kids: a parent sets a password.  3. The first kid.
import { styled } from 'next-yak';
import { useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { type AppMode } from '../../../shared/contracts/settings.ts';
import { AppIcon } from '../components/Pictures.tsx';
import { Button, ErrorText, Field, Muted, Row, Sheet, Stack } from '../components/ui.styled.tsx';
import { ChoiceCard } from '../pages/parents/parents.styled.tsx';
import { ibis } from '../store.tsx';
import { KidForm } from './KidForm.tsx';

const Center = styled.div`
  max-width: var(--dialog-narrow);
  margin: var(--space-7) auto;
  padding: 0 var(--space-4);
`;

type Step = 'mode' | 'password' | 'kid';

// mode: what was chosen before (null: nothing yet). onSettingsChanged: the mode was saved.
export function Welcome({
  mode,
  onDone,
  onSettingsChanged,
}: {
  mode: AppMode | null;
  onDone: () => void;
  onSettingsChanged: () => Promise<void>;
}) {
  const [chosen, setChosen] = useState<AppMode>(mode ?? 'kids');
  const [step, setStep] = useState<Step>(mode === 'kids' ? 'password' : 'mode'); // adults only get here when their profile could not be made: choose again
  const [pw, setPw] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');

  async function saveMode() {
    const r = await ibis.setMode(chosen);
    if (failed(r)) return setError(r.error);
    setError('');
    if (chosen === 'kids') setStep('password');
    await onSettingsChanged(); // adults: the app opens right away
  }

  async function savePassword() {
    if (pw !== repeat) return setError('Die beiden Passwörter sind nicht gleich.');
    const has = await ibis.hasParentPassword();
    const r = has
      ? (await ibis.parentLogin(pw))
        ? true
        : { error: 'Falsches Passwort.' }
      : await ibis.setParentPassword(pw);
    if (failed(r)) return setError(r.error);
    setError('');
    setStep('kid');
  }

  return (
    <Center>
      <Sheet>
        <Row>
          <AppIcon size={64} />
          <div>
            <h1>Willkommen bei Ibis Tutor</h1>
            <Muted>Lernen planen, üben und dabei Lerntricks lernen.</Muted>
          </div>
        </Row>
        {step === 'mode' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveMode();
            }}
          >
            <Stack $gap="var(--space-2-5)">
              <h2>Wer lernt mit Ibis Tutor?</h2>
              <ChoiceCard>
                <input type="radio" name="mode" checked={chosen === 'kids'} onChange={() => setChosen('kids')} />
                <b>Kinder</b>
                <small>
                  Die Eltern haben ein eigenes Profil mit Passwort. Dort legen sie Kinder an, geben Material frei und
                  ändern Einstellungen.
                </small>
              </ChoiceCard>
              <ChoiceCard>
                <input type="radio" name="mode" checked={chosen === 'adults'} onChange={() => setChosen('adults')} />
                <b>Erwachsene</b>
                <small>Du lernst selbst: ohne Profile, ohne Passwort und ohne Freigaben.</small>
              </ChoiceCard>
              <Muted $small>Das lässt sich später in den Einstellungen ändern.</Muted>
              {error && <ErrorText role="alert">{error}</ErrorText>}
              <Row>
                <Button type="submit">Weiter</Button>
              </Row>
            </Stack>
          </form>
        )}
        {step === 'password' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void savePassword();
            }}
          >
            <Stack $gap="var(--space-2-5)">
              <h2>Eltern-Passwort</h2>
              <Muted $small>
                Kinder werden von den Eltern angelegt. Mit diesem Passwort öffnest du später das Eltern-Profil.
              </Muted>
              <Field>
                Passwort
                <input
                  type="password"
                  autoFocus
                  required
                  minLength={4}
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  autoComplete="new-password"
                />
              </Field>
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
              {error && <ErrorText role="alert">{error}</ErrorText>}
              <Row>
                <Button type="submit">Weiter</Button>
              </Row>
            </Stack>
          </form>
        )}
        {step === 'kid' && (
          <Stack $gap="var(--space-2-5)">
            <h2>Erstes Kind</h2>
            <KidForm
              parents
              submitLabel="Los geht's"
              onSubmit={async (d) => {
                const r = await ibis.createKid(d);
                if (failed(r)) return setError(r.error);
                onDone();
              }}
            />
            {error && <ErrorText role="alert">{error}</ErrorText>}
          </Stack>
        )}
      </Sheet>
    </Center>
  );
}
