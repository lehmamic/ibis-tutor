import { useState } from 'react';

import type { NewKid } from '../../../shared/contracts/inputs.ts';
import { DAY_MINUTES, KID_AGE, NEW_KID } from '../../../shared/contracts/kids.ts';
import { DEFAULT_AVATAR } from '../../../shared/views/avatars.ts';
import type { Profile } from '../../../shared/views/kids.ts';
import { HeroRing, ProfileHead } from '../components/AvatarPicker.styled.tsx';
import { AvatarPicker } from '../components/AvatarPicker.tsx';
import { Avatar } from '../components/Pictures.tsx';
import { Button, Field, FieldGroup, Grid, Muted, Row, Stack } from '../components/ui.styled.tsx';

export const SUBJECT_CHOICES: [string, string][] = [
  ['fr', 'Französisch'],
  ['ma', 'Mathe'],
  ['en', 'Englisch'],
  ['nmg', 'NMG'],
  ['de', 'Deutsch'],
  ['gy', 'Gymi-Vorbereitung'],
];

type Props = {
  start?: Profile;
  parents: boolean;
  submitLabel: string;
  onSubmit: (data: NewKid) => Promise<void>;
  onBusyChange?: (busy: boolean) => void;
};

export function KidForm({ start, parents, submitLabel, onSubmit, onBusyChange }: Props) {
  const [nickname, setNickname] = useState(start?.nickname ?? '');
  const [avatar, setAvatar] = useState(start?.avatar || DEFAULT_AVATAR);
  const [age, setAge] = useState<number>(start?.age ?? NEW_KID.age);
  const [grade, setGrade] = useState(start?.grade ?? '5. Klasse');
  const [about, setAbout] = useState(start?.about ?? '');
  const [maxMinutes, setMaxMinutes] = useState<number>(start?.maxMinutes ?? NEW_KID.maxMinutes);
  const [subjects, setSubjects] = useState<string[]>(['fr', 'ma', 'en', 'nmg', 'de']);
  const [busy, setBusy] = useState(false);
  const busyChanged = (b: boolean) => {
    setBusy(b);
    onBusyChange?.(b);
  };

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        await onSubmit({ nickname, avatar, age, grade, about, maxMinutes, subjects });
      }}
    >
      <Stack>
        <ProfileHead>
          <HeroRing>
            <Avatar profile={{ avatar, nickname: nickname || '?' }} size={112} />
          </HeroRing>
          <Field>
            Nickname
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              required
              maxLength={20}
              placeholder="z.B. Levi_11"
              disabled={busy}
            />
          </Field>
        </ProfileHead>

        <FieldGroup>
          <span>Profilbild</span>
          <AvatarPicker value={avatar} onChange={setAvatar} onBusyChange={busyChanged} />
        </FieldGroup>

        {parents ? (
          <>
            <Grid $min="140px">
              <Field>
                Alter
                <input
                  type="number"
                  min={KID_AGE.min}
                  max={KID_AGE.max}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                />
              </Field>
              <Field>
                Klasse
                <input value={grade} onChange={(e) => setGrade(e.target.value)} />
              </Field>
              <Field>
                Über mich
                <input
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                  maxLength={200}
                  placeholder="z.B. mag Fussball und Zeichnen"
                />
              </Field>
              <Field>
                Höchstens Min. pro Tag
                <input
                  type="number"
                  min={DAY_MINUTES.min}
                  max={DAY_MINUTES.max}
                  step={5}
                  value={maxMinutes}
                  onChange={(e) => setMaxMinutes(Number(e.target.value))}
                />
              </Field>
            </Grid>
            {!start && (
              <FieldGroup>
                <legend>Welche Fächer?</legend>
                <Row>
                  {SUBJECT_CHOICES.map(([id, name]) => (
                    <label key={id}>
                      <input
                        type="checkbox"
                        style={{ width: 'auto' }}
                        checked={subjects.includes(id)}
                        onChange={(e) =>
                          setSubjects(e.target.checked ? [...subjects, id] : subjects.filter((s) => s !== id))
                        }
                      />{' '}
                      {name}
                    </label>
                  ))}
                </Row>
              </FieldGroup>
            )}
          </>
        ) : (
          <Muted $small>Alter, Klasse, Ziel und Lernzeit stellen deine Eltern in ihrem Profil ein.</Muted>
        )}
        <Row>
          <Button type="submit" disabled={busy}>
            {submitLabel}
          </Button>
          {busy && <Muted $small>Speichern geht, sobald Ibis fertig gezeichnet hat.</Muted>}
        </Row>
      </Stack>
    </form>
  );
}
