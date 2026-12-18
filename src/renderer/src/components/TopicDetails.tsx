import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { Direction } from '../../../shared/views/languages.ts';
import type { ItemAnswerView, TopicDetailsView, TopicItemView } from '../../../shared/views/topicStats.ts';
import { ibis, useKid } from '../store.tsx';
import { Fold } from './Fold.tsx';
import { AnswerList, ItemRow } from './TopicDetails.styled.tsx';
import { TopicState } from './TopicState.tsx';
import { ErrorText, Muted, Pill, Stack } from './ui.styled.tsx';

const MODES: Record<ItemAnswerView['mode'], string> = {
  mixed: 'Üben',
  flashcards: 'Karteikasten',
  practiceTest: 'Probetest',
  tutor: 'mit Ibis',
  worksheet: 'Arbeitsblatt',
};

const DIRECTIONS: Record<Direction, string> = {
  'hear-write': 'hören → schreiben',
  'hear-meaning': 'hören → Bedeutung',
};

const date = (iso: string) => new Date(iso).toLocaleDateString('de-CH');

export function TopicDetails({ topicId }: { topicId: string }) {
  const { profile, loads } = useKid();
  const [view, setView] = useState<{ topicId: string; details: TopicDetailsView } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    void ibis.topicDetails(profile.id, topicId).then((r) => {
      if (!live) return;
      if (failed(r)) return setError(r.error);
      setError('');
      setView({ topicId, details: r });
    });
    return () => {
      live = false;
    };
  }, [profile.id, topicId, loads]);
  if (error) return <ErrorText role="alert">{error}</ErrorText>;
  if (view?.topicId !== topicId) return <Muted $small>Wird geladen …</Muted>;
  const { state, items, records } = view.details;
  return (
    <Stack $gap="var(--space-3)">
      <TopicState state={state} />
      <Fold label="Einzelne Antworten" count={items.length}>
        <div>
          {items.map((item) => (
            <Item key={item.id} item={item} />
          ))}
        </div>
      </Fold>
      {records.length > 0 && (
        <Fold label="Lernprotokoll zum Thema" count={records.length}>
          <ul>
            {records.map((r) => (
              <li key={r.id}>
                <Pill $tone="past">{r.id}</Pill> <b>{r.title}</b>{' '}
                {r.supersededBy ? (
                  <Pill $tone="warn">ersetzt durch {r.supersededBy}</Pill>
                ) : (
                  <Pill $tone="good">aktiv</Pill>
                )}
              </li>
            ))}
          </ul>
        </Fold>
      )}
    </Stack>
  );
}

function Item({ item }: { item: TopicItemView }) {
  const right = item.answers.filter((a) => a.correct).length;
  return (
    <ItemRow>
      <span>
        {item.question || item.id}
        {item.direction && <Pill $tone="past">{DIRECTIONS[item.direction]}</Pill>}
      </span>
      <Muted $small>
        {item.box === null ? 'nie geübt' : `Fach ${item.box} im Karteikasten`}
        {item.answers.length ? ` · ${right} von ${item.answers.length} richtig` : ''}
      </Muted>
      {item.answers.length > 0 && (
        <AnswerList>
          {item.answers.map((a, i) => (
            <li key={i}>
              <Pill $tone={a.correct ? 'good' : 'bad'}>{a.correct ? 'richtig' : 'falsch'}</Pill>
              {date(a.date)} · {MODES[a.mode] ?? a.mode}
              {a.attempts > 1 ? ` · ${a.attempts} Versuche` : ''}
              {a.diagnosis ? ` · ${a.diagnosis.step}` : ''}
            </li>
          ))}
        </AnswerList>
      )}
    </ItemRow>
  );
}
