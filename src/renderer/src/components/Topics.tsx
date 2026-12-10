// Topics.tsx – The topics (topics.json) of goals and plan steps.
//   <TopicChips goal={goal} />                     the goal's topics, each a link to its page
//   <TopicPicker subject={id} value={ids} fresh={…} … />  choose the topics of a goal, or name new ones (form); the picks of every subject are kept
//   useTopicsOf(ids, subject)                       the picks that count: the live topics of this subject
//   useTopic(id)                                    the live topic an id stands for (merged ids lead on)
//   <ScopePath subject={s} scope={ids} whole />     where something practises: «Fach › Thema, Thema» or «Fach · ganzes Fach»
//   scopeHref(subject, scope)                       where new exercises for a scope are made: its topic page, else the subject
import { Fragment, useEffect, useId, useRef, useState } from 'react';

import type { Goal } from '../../../shared/views/goals.ts';
import type { Subject } from '../../../shared/views/kids.ts';
import type { Topic } from '../../../shared/views/topics.ts';
import { canonicalTopic, MAX_GOAL_TOPICS, sameName } from '../../../shared/views/topics.ts';
import { useKid } from '../store.tsx';
import { Combobox, type ComboChoice } from './Combobox.tsx';
import { Icon, Plus, X } from './Icon.tsx';
import { ChipLink, Chips, PickedChip, PickerHead, PickerLabel, SuggestChip, TopicField } from './Topics.styled.tsx';
import { Dot, Muted, Stack } from './ui.styled.tsx';

export function useTopic(id: string | undefined, subject?: string): Topic | undefined {
  const { allTopics } = useKid();
  const topic = canonicalTopic(allTopics, id);
  return topic && (!subject || topic.subject === subject) ? topic : undefined;
}

// The goal's live topics, in its order, without doubles (two may have been merged into one).
export function useGoalTopics(goal: Goal): Topic[] {
  const { allTopics } = useKid();
  const found = (goal.topicIds ?? [])
    .map((id) => canonicalTopic(allTopics, id))
    .filter((t): t is Topic => !!t && t.subject === goal.subject);
  return found.filter((t, i) => found.findIndex((u) => u.id === t.id) === i);
}

// Where a step, a goal or a practice practises (its scope, shared/topics.ts practiceScope): the one line for the
// step card and the practice page, so the same step reads the same everywhere. whole: say «ganzes Fach» for none.
export function ScopePath({ subject, scope, whole }: { subject: Subject; scope: string[]; whole?: boolean }) {
  const { allTopics } = useKid();
  const topics = scope.map((id) => allTopics.find((t) => t.id === id)).filter((t): t is Topic => !!t);
  return (
    <>
      <Dot $color={subject.color} />
      {subject.name}
      {topics.length ? (
        <>
          {' '}
          ›{' '}
          {topics.map((t, i) => (
            <Fragment key={t.id}>
              {i ? ', ' : ''}
              <a href={`#subjects/${t.subject}/${t.id}`}>{t.name}</a>
            </Fragment>
          ))}
        </>
      ) : whole ? (
        ' · ganzes Fach'
      ) : null}
    </>
  );
}
export const scopeHref = (subject: string, scope: string[]): string =>
  `#subjects/${subject}${scope.length === 1 ? '/' + scope[0] : ''}`;

// A goal without topics practises the whole subject: the card says so, as the practice page does.
export function TopicChips({ goal, color }: { goal: Goal; color: string }) {
  const topics = useGoalTopics(goal);
  if (!topics.length) return <Muted $small>Ganzes Fach</Muted>;
  return (
    <Chips aria-label="Themen">
      {topics.map((t) => (
        <ChipLink key={t.id} href={`#subjects/${t.subject}/${t.id}`}>
          <Dot $color={color} />
          {t.name}
        </ChipLink>
      ))}
    </Chips>
  );
}

// The picks that count for a goal of this subject. A form keeps the picks of every subject, so choosing another
// subject by mistake and going back loses nothing; only these are saved.
export function useTopicsOf(ids: string[], subject: string): string[] {
  const { allTopics } = useKid();
  // a picked id merged meanwhile counts as the topic it went into
  return [
    ...new Set(
      ids
        .map((id) => canonicalTopic(allTopics, id))
        .filter((t) => t?.subject === subject)
        .map((t) => t!.id),
    ),
  ];
}

// A topic the kid named in the goal form that does not exist yet. It is made when the goal is saved (goals.ts).
export type NewTopic = { subject: string; name: string };
export const newTopicsOf = (fresh: NewTopic[], subject: string): string[] =>
  fresh.filter((n) => n.subject === subject).map((n) => n.name);
// Saving waits while the topic field still holds text the kid has not chosen: it is neither lost nor taken silently.
export const unchosen = (typing: string): string =>
  typing ? `Im Themenfeld steht noch «${typing}». Drück Enter, damit es dazukommt, oder lösch den Text.` : '';

// The topics of a goal, like a tag field: the chosen ones stand as chips in the field, and right after them the kid
// types: an existing topic from the list, or the name of a new one (like the material approval). Below, the
// subject's other topics wait as suggestions; one click adds them. New names stay in the form until the goal is saved.
// typing: text in the field that is not chosen yet. The form does not save while there is some (unchosen).
export function TopicPicker({
  subject,
  value,
  onChange,
  fresh,
  onFresh,
  onTyping,
}: {
  subject: string;
  value: string[];
  onChange: (ids: string[]) => void;
  fresh: NewTopic[];
  onFresh: (fresh: NewTopic[]) => void;
  onTyping: (text: string) => void;
}) {
  const { topics, allTopics } = useKid();
  const label = useId();
  const box = useRef<HTMLDivElement>(null);
  const [field, setField] = useState(0); // a new key empties the place to type after each choice
  const own = topics
    .filter((t) => t.subject === subject)
    .sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name, 'de') : a.status === 'active' ? -1 : 1));
  const picked = useTopicsOf(value, subject);
  const chosen = picked.map((id) => own.find((t) => t.id === id)).filter((t): t is Topic => !!t);
  const others = own.filter((t) => !picked.includes(t.id));
  const names = newTopicsOf(fresh, subject);
  const count = chosen.length + names.length;
  const full = count >= MAX_GOAL_TOPICS; // more are not saved (goals.ts)
  const focusField = () => box.current?.querySelector('input')?.focus();
  const add = (id: string) => {
    if (!full && !picked.includes(id)) onChange([...value, id]);
  };
  // an old id of a merged topic counts as the topic it went into, as for the chips (useTopicsOf)
  const remove = (id: string) => {
    onChange(value.filter((x) => canonicalTopic(allTopics, x)?.id !== id));
    focusField();
  };
  // A typed name is first matched with the subject's topics, the chosen ones too (shared/topics.ts, sameName):
  // only a name the subject does not have yet becomes a new topic.
  const [typing, setTyping] = useState('');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tell the parent only when the text changes, not when it passes a new callback
  useEffect(() => onTyping(typing), [typing]);
  useEffect(() => {
    setField((n) => n + 1);
    setTyping('');
  }, [subject]); // another subject: the field starts empty
  // The field is emptied only when the name was taken (or is there already); a full goal keeps the text.
  const choose = ({ id, name }: ComboChoice) => {
    const known = id ?? own.find((t) => sameName(t.name, name))?.id;
    const there = known ? picked.includes(known) : names.some((n) => sameName(n, name));
    if (full && !there) return;
    if (known) add(known);
    else if (!there) onFresh([...fresh, { subject, name }]);
    setField((n) => n + 1);
    setTyping('');
    requestAnimationFrame(focusField); // keep typing: the next topic goes right after
  };
  const drop = (name: string) => {
    onFresh(fresh.filter((n) => !(n.subject === subject && n.name === name)));
    focusField();
  };
  return (
    <div role="group" aria-labelledby={label}>
      <PickerHead>
        <PickerLabel id={label}>Themen</PickerLabel>
        {count > 0 && (
          <Muted $small aria-live="polite">
            {count} von {MAX_GOAL_TOPICS}
          </Muted>
        )}
      </PickerHead>
      <Stack $gap="var(--space-2)">
        <TopicField
          ref={box}
          onClick={(e) => {
            if (e.target === e.currentTarget) focusField();
          }}
        >
          {chosen.map((t) => (
            <PickedChip key={t.id}>
              {t.name}
              <button type="button" aria-label={`«${t.name}» entfernen`} onClick={() => remove(t.id)}>
                <Icon of={X} size={14} />
              </button>
            </PickedChip>
          ))}
          {names.map((n) => (
            <PickedChip key={'new:' + n} $new title="Neues Thema: Ibis Tutor legt es beim Speichern an.">
              {n}
              <small>neu</small>
              <button type="button" aria-label={`Neues Thema «${n}» entfernen`} onClick={() => drop(n)}>
                <Icon of={X} size={14} />
              </button>
            </PickedChip>
          ))}
          {/* the field stays when the goal is full: text typed in it can still be cleared (never stuck) */}
          <Combobox
            key={field}
            bare
            aria-label="Thema hinzufügen"
            value=""
            text=""
            newLabel="neues Thema"
            onTyped={setTyping}
            known={[...chosen.map((t) => t.name), ...names]}
            placeholder={
              full
                ? 'Mehr Themen gehen nicht'
                : count
                  ? 'Noch ein Thema …'
                  : own.length
                    ? 'Thema wählen oder neu eingeben …'
                    : 'Name eines neuen Themas …'
            }
            options={full ? [] : others.map((t) => ({ value: t.id, label: t.name }))}
            onChange={choose}
          />
        </TopicField>
        {others.length > 0 && (
          <Chips aria-label="Weitere Themen dieses Fachs">
            {others.map((t) => (
              <SuggestChip key={t.id} type="button" disabled={full} onClick={() => add(t.id)}>
                <Icon of={Plus} size={14} />
                {t.name}
              </SuggestChip>
            ))}
          </Chips>
        )}
        {typing ? (
          <Muted $small aria-live="polite">
            {full ? (
              `Mehr als ${MAX_GOAL_TOPICS} Themen gehen nicht. Lösch «${typing}» oder nimm oben ein Thema weg.`
            ) : (
              <>
                Drück Enter, dann kommt «{typing}» dazu
                {own.some((t) => sameName(t.name, typing)) ? '' : ' (neues Thema)'}. Oder lösch den Text.
              </>
            )}
          </Muted>
        ) : (
          !count && <Muted $small>Ohne Thema übt das Ziel das ganze Fach.</Muted>
        )}
      </Stack>
    </div>
  );
}
