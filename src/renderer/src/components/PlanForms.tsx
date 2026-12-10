import { styled } from 'next-yak';
import { useState } from 'react';

import { toDate, WEEKDAYS } from '../../../shared/contracts/dates.ts';
import type { TopicLevel } from '../../../shared/views/goals.ts';
import type { IbisForm } from '../../../shared/views/ibis.ts';
import { ibis, useKid } from '../store.tsx';
import { Check, Icon } from './Icon.tsx';
import { Select } from './Select.tsx';
import { Button } from './ui.styled.tsx';

const FormBox = styled.form`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--sheet);
  box-shadow: var(--shadow-1);
`;

const DayRow = styled.label`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--space-2);
  align-items: center;
  font-size: var(--text-sm);
  span[data-free='true'] {
    color: var(--muted);
  }
`;

const TopicRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding-top: var(--space-2);
  border-top: 1px solid var(--line);
  font-size: var(--text-sm);
  &:first-of-type {
    border-top: 0;
    padding-top: 0;
  }
`;

const Choice = styled.div`
  display: flex;
  gap: var(--space-1);
  button {
    flex: 1;
  }
`;

const Done = styled.p`
  display: flex;
  align-items: center;
  gap: var(--space-1);
  color: var(--muted);
  font-size: var(--text-sm);
`;

const MissionPart = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  font-size: var(--text-sm);
  strong {
    font-weight: 600;
  }
  ul {
    margin: 0;
    padding-left: var(--space-4);
  }
`;

const LEVEL: Record<TopicLevel, string> = { known: 'kann ich', unsure: 'unsicher', new: 'neu' };
const dayLabel = (date: string) =>
  `${WEEKDAYS[toDate(date).getDay()]} ${toDate(date).getDate()}.${toDate(date).getMonth() + 1}.`;

export function PlanForm({ form, active }: { form: IbisForm; active: boolean }) {
  if (form.kind === 'days') return <DaysForm form={form} active={active && !form.answered} />;
  if (form.kind === 'mission') return <MissionForm form={form} active={active && !form.answered} />;
  return <TopicsForm form={form} active={active && !form.answered} />;
}

function DaysForm({ form, active }: { form: Extract<IbisForm, { kind: 'days' }>; active: boolean }) {
  const { profile } = useKid();
  const choices = [0, 10, 15, 20, 30, 45, 60].filter((m) => m <= form.max);
  if (!choices.includes(form.max)) choices.push(form.max);
  const [minutes, setMinutes] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      form.days.filter((d) => !d.free).map((d) => [d.date, form.answered?.[d.date] ?? d.minutes ?? form.max]),
    ),
  );
  const [busy, setBusy] = useState(false);
  for (const m of Object.values(minutes)) if (!choices.includes(m)) choices.push(m);
  choices.sort((a, b) => a - b);
  return (
    <FormBox
      aria-label="Zeit pro Tag"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await ibis.ibisForm(profile.id, { kind: 'days', days: minutes });
        setBusy(false);
      }}
    >
      {form.days.map((d) => (
        <DayRow key={d.date}>
          <span data-free={d.free}>{dayLabel(d.date)}</span>
          {d.free ? (
            <span data-free="true">frei</span>
          ) : (
            <Select
              value={String(minutes[d.date])}
              disabled={!active}
              aria-label={'Minuten am ' + dayLabel(d.date)}
              small
              auto
              onChange={(m) => setMinutes({ ...minutes, [d.date]: Number(m) })}
              options={choices.map((m) => ({ value: String(m), label: m === 0 ? 'keine Zeit' : m + ' Min.' }))}
            />
          )}
        </DayRow>
      ))}
      {active ? (
        <Button type="submit" $small disabled={busy}>
          Passt so
        </Button>
      ) : (
        <Done>
          <Icon of={Check} size={14} /> gespeichert
        </Done>
      )}
    </FormBox>
  );
}

function TopicsForm({ form, active }: { form: Extract<IbisForm, { kind: 'topics' }>; active: boolean }) {
  const { profile } = useKid();
  const [levels, setLevels] = useState<Record<string, TopicLevel>>(() =>
    Object.fromEntries(
      form.topics
        .filter((t) => form.answered?.[t.topic] ?? t.level)
        .map((t) => [t.topic, (form.answered?.[t.topic] ?? t.level)!]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const complete = form.topics.every((t) => levels[t.topic]);
  return (
    <FormBox
      aria-label="Was kannst du schon?"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await ibis.ibisForm(profile.id, { kind: 'topics', goalId: form.goalId, levels });
        setBusy(false);
      }}
    >
      {form.topics.map((t) => (
        <TopicRow key={t.topic}>
          <span>{t.label ?? t.topic}</span>
          <Choice role="radiogroup" aria-label={t.label ?? t.topic}>
            {(Object.keys(LEVEL) as TopicLevel[]).map((l) => (
              <Button
                key={l}
                type="button"
                $small
                $variant={levels[t.topic] === l ? undefined : 'ghost'}
                aria-pressed={levels[t.topic] === l}
                disabled={!active}
                onClick={() => setLevels({ ...levels, [t.topic]: l })}
              >
                {LEVEL[l]}
              </Button>
            ))}
          </Choice>
        </TopicRow>
      ))}
      {active ? (
        <Button type="submit" $small disabled={busy || !complete}>
          Fertig
        </Button>
      ) : (
        <Done>
          <Icon of={Check} size={14} /> gespeichert
        </Done>
      )}
    </FormBox>
  );
}

function MissionLines({ title, lines }: { title: string; lines: string[] }) {
  if (!lines.length) return null;
  return (
    <MissionPart>
      <strong>{title}</strong>
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </MissionPart>
  );
}

function MissionForm({ form, active }: { form: Extract<IbisForm, { kind: 'mission' }>; active: boolean }) {
  const { profile } = useKid();
  const [busy, setBusy] = useState(false);
  const answer = async (choice: 'yes' | 'later') => {
    setBusy(true);
    await ibis.ibisForm(profile.id, { kind: 'mission', choice });
    setBusy(false);
  };
  const { why, success, notNow, frame } = form.mission;
  return (
    <FormBox aria-label={'Mission für ' + form.subject} onSubmit={(e) => e.preventDefault()}>
      <MissionPart>
        <strong>Warum {form.subject}?</strong>
        <span>{why}</span>
      </MissionPart>
      <MissionLines title="Erfolg sieht so aus" lines={success} />
      <MissionLines title="Rahmen" lines={frame} />
      <MissionLines title="Nicht jetzt" lines={notNow} />
      {active ? (
        <Choice>
          <Button type="button" $small disabled={busy} onClick={() => void answer('yes')}>
            Ja, so passt es
          </Button>
          <Button type="button" $small $variant="ghost" disabled={busy} onClick={() => void answer('later')}>
            Später
          </Button>
        </Choice>
      ) : (
        <Done>
          <Icon of={Check} size={14} /> {form.answered?.choice === 'later' ? 'später' : 'gespeichert'}
        </Done>
      )}
    </FormBox>
  );
}
