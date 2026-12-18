import { type FormEvent, useCallback, useEffect, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import type { SheetFeedbackView } from '../../../../shared/views/worksheets.ts';
import { ibis, useKid } from '../../store.tsx';
import { Camera, Icon, Pencil, Trash2, TriangleAlert } from '../Icon.tsx';
import { IconButton } from '../Menu.tsx';
import { Button, ErrorText, Field, Muted, Row, Sheet, Stack } from '../ui.styled.tsx';
import { FeedbackEntries } from './worksheets.styled.tsx';

const TEXT_LENGTH = 300;

const placeOf = (f: SheetFeedbackView) =>
  `Blatt ${f.code}${f.n ? ` · Aufgabe ${f.n}` : ''} · ${new Date(f.created).toLocaleDateString('de-CH')}`;

function Entry({ feedback: f, onChange }: { feedback: SheetFeedbackView; onChange: () => Promise<void> }) {
  const { profile } = useKid();
  const [mode, setMode] = useState<'' | 'edit' | 'remove'>('');
  const [text, setText] = useState(f.text);
  const [error, setError] = useState('');
  const run = async (work: Promise<unknown>) => {
    const r = await work;
    if (failed(r as never)) return setError((r as { error: string }).error);
    setError('');
    setMode('');
    await onChange();
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    void run(ibis.changeSheetFeedback(profile.id, f.id, text));
  };
  return (
    <li>
      <div>
        <b>{f.label}</b>
        <Muted $small>
          {placeOf(f)}
          {f.photo && (
            <>
              {' · '}
              <Icon of={Camera} size={14} /> mit Foto
            </>
          )}
        </Muted>
        {f.question && <Muted $small>{f.question}</Muted>}
        {mode === 'edit' ? (
          <form onSubmit={save}>
            <Stack $gap="var(--space-2)">
              <Field>
                {f.reason === 'otherWay' ? 'Wie macht ihr es in der Schule?' : 'Was genau?'}
                <textarea
                  autoFocus
                  rows={3}
                  maxLength={TEXT_LENGTH}
                  required={f.reason === 'otherWay'}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </Field>
              <Row>
                <Button type="submit" $small>
                  Speichern
                </Button>
                <Button type="button" $small $variant="ghost" onClick={() => setMode('')}>
                  Abbrechen
                </Button>
              </Row>
            </Stack>
          </form>
        ) : (
          f.text && <p>«{f.text}»</p>
        )}
        {mode === 'remove' && (
          <Row>
            <span>Wirklich löschen?</span>
            <Button type="button" $small onClick={() => void run(ibis.removeSheetFeedback(profile.id, f.id))}>
              Löschen
            </Button>
            <Button type="button" $small $variant="ghost" onClick={() => setMode('')}>
              Behalten
            </Button>
          </Row>
        )}
        {error && (
          <ErrorText role="alert">
            <Icon of={TriangleAlert} size={14} /> {error}
          </ErrorText>
        )}
      </div>
      {f.canChange && mode === '' && (
        <Row>
          <IconButton
            type="button"
            aria-label={`Rückmeldung «${f.label}» ändern`}
            onClick={() => {
              setText(f.text);
              setMode('edit');
            }}
          >
            <Icon of={Pencil} size={16} />
          </IconButton>
          <IconButton type="button" aria-label={`Rückmeldung «${f.label}» löschen`} onClick={() => setMode('remove')}>
            <Icon of={Trash2} size={16} />
          </IconButton>
        </Row>
      )}
    </li>
  );
}

export function SheetFeedbackList({ subjectId, topicId }: { subjectId: string; topicId?: string }) {
  const { profile, worksheets } = useKid();
  const [list, setList] = useState<SheetFeedbackView[]>([]);
  const load = useCallback(async () => {
    const r = await ibis.sheetFeedback(profile.id, subjectId, topicId);
    if (!failed(r)) setList(r);
  }, [profile.id, subjectId, topicId]);
  useEffect(() => void load(), [load, worksheets]);
  if (!list.length) return null;
  return (
    <Sheet>
      <h2>Deine Rückmeldungen</h2>
      <Muted $small>Das hast du zu Blättern gesagt. Ibis hält sich daran.</Muted>
      <FeedbackEntries>
        {list.map((f) => (
          <Entry key={f.id} feedback={f} onChange={load} />
        ))}
      </FeedbackEntries>
    </Sheet>
  );
}
