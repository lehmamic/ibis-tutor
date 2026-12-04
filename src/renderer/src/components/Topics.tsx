// Topics.tsx – The topics (topics.json) of goals and plan steps.
//   <TopicChips goal={goal} />                     the goal's topics, each a link to its page
//   <TopicPicker subject={id} value={ids} … />      choose the topics of a goal (form); the picks of every subject are kept
//   useTopicsOf(ids, subject)                       the picks that count: the live topics of this subject
//   useTopic(id)                                    the live topic an id stands for (merged ids lead on)
import { useId } from "react";
import { MAX_GOAL_TOPICS, canonicalTopic } from "../../../shared/topics.ts";
import type { Goal, Topic } from "../../../shared/types.ts";
import { useKid } from "../store.tsx";
import { Dot, Muted } from "./ui.styled.tsx";
import { Check, Icon } from "./Icon.tsx";
import { ChipLink, ChipToggle, Chips, PickerLabel } from "./Topics.styled.tsx";

export function useTopic(id: string | undefined, subject?: string): Topic | undefined {
  const { allTopics } = useKid();
  const topic = canonicalTopic(allTopics, id);
  return topic && (!subject || topic.subject === subject) ? topic : undefined;
}

// The goal's live topics, in its order, without doubles (two may have been merged into one).
export function useGoalTopics(goal: Goal): Topic[] {
  const { allTopics } = useKid();
  const found = (goal.topicIds ?? []).map((id) => canonicalTopic(allTopics, id)).filter((t): t is Topic => !!t && t.subject === goal.subject);
  return found.filter((t, i) => found.findIndex((u) => u.id === t.id) === i);
}

export function TopicChips({ goal, color }: { goal: Goal; color: string }) {
  const topics = useGoalTopics(goal);
  if (!topics.length) return null;
  return (
    <Chips aria-label="Themen">
      {topics.map((t) => <ChipLink key={t.id} href={`#subjects/${t.subject}/${t.id}`}><Dot $color={color} />{t.name}</ChipLink>)}
    </Chips>
  );
}

// The picks that count for a goal of this subject. A form keeps the picks of every subject, so choosing another
// subject by mistake and going back loses nothing; only these are saved.
export function useTopicsOf(ids: string[], subject: string): string[] {
  const { allTopics } = useKid();
  // a picked id merged meanwhile counts as the topic it went into
  return [...new Set(ids.map((id) => canonicalTopic(allTopics, id)).filter((t) => t?.subject === subject).map((t) => t!.id))];
}

export function TopicPicker({ subject, value, onChange }: { subject: string; value: string[]; onChange: (ids: string[]) => void }) {
  const { topics } = useKid();
  const label = useId();
  const own = topics.filter((t) => t.subject === subject).sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name, "de") : a.status === "active" ? -1 : 1));
  const picked = useTopicsOf(value, subject);
  const full = picked.length >= MAX_GOAL_TOPICS; // more are not saved (goals.ts)
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : full ? value : [...value, id]);
  return (
    <div role="group" aria-labelledby={label}>
      <PickerLabel id={label}>Themen</PickerLabel>
      {own.length ? (
        <Chips>
          {own.map((t) => (
            <ChipToggle key={t.id} type="button" aria-pressed={value.includes(t.id)} disabled={full && !value.includes(t.id)} onClick={() => toggle(t.id)}>
              {value.includes(t.id) && <Icon of={Check} size={14} />}{t.name}
            </ChipToggle>
          ))}
        </Chips>
      ) : <Muted $small>Dieses Fach hat noch keine Themen. Lade Material hoch, dann ordnet Ibis es einem Thema zu, oder leg auf der Fachseite eines an.</Muted>}
    </div>
  );
}
