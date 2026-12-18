import type { TopicItems } from './itemGroups.ts';
import { type LearningPhase, topicPhase } from './phase.ts';
import type { ItemStates, LearningItem, MethodSummary, RoundPick } from './types.ts';

export type RoundEntry = RoundPick & { method: { id: string; name: string }; phase: LearningPhase; topicId?: string };

export type RoundAsk = {
  today: string;
  count: number;
  recent?: readonly string[];
  focused?: ReadonlySet<string>;
  known?: ReadonlySet<string>;
  ratedKnown?: ReadonlySet<string>;
  blocked?: ReadonlySet<string>;
  unfit?: ReadonlySet<string>;
  finalPass?: boolean;
};

export type TopicPhase = { group: TopicItems; phase: LearningPhase; summary: MethodSummary };

export const REPEAT_GAP = 3;
export const OVERVIEW_MISTAKE_EVERY = 3;

export const topicPhases = (groups: readonly TopicItems[], states: ItemStates, today: string): TopicPhase[] =>
  groups.map((group) => {
    const summary = group.method.summary(group.items, states, today);
    return { group, phase: topicPhase(summary), summary };
  });

// Why: a word the child never practised in writing is no word it could recognise by ear.
const ready = (items: readonly LearningItem[], states: ItemStates): LearningItem[] =>
  items.filter((i) => !i.heardWordId || !!states[i.heardWordId]);

export function buildRound(groups: readonly TopicItems[], states: ItemStates, ask: RoundAsk): RoundEntry[] {
  if (ask.finalPass) return finalPassRound(groups, states, ask);
  const known = new Set([...(ask.known ?? []), ...(ask.unfit ?? [])]);
  const later = new Set<string>();
  const turns = topicPhases(groups, states, ask.today).map(({ group, phase, summary }) => {
    const { method, topic } = group;
    const items = ready(group.items, states);
    const picks = knownLater(method.next(items, states, { today: ask.today, count: items.length }), known);
    const ordered =
      phase === 'overview' ? overviewOrder(picks) : phase === 'consolidate' ? blockedFirst(picks, ask.blocked) : picks;
    const entries = ordered.map((pick): RoundEntry => ({
      ...pick,
      method: { id: method.id, name: method.name },
      phase,
      ...(topic ? { topicId: topic.id } : {}),
    }));
    if (topic && !summary.practised && ask.ratedKnown?.has(topic.id)) entries.forEach((e) => later.add(e.id));
    return entries;
  });
  return withGap(wantedFirst(inTurns(turns), ask.focused, later), ask.recent ?? []).slice(0, ask.count);
}

// Why least recently practised first, ignoring phase and prior knowledge: consecutive final-pass steps then cover the
// whole scope once, without storing which items an earlier part already had.
function finalPassRound(groups: readonly TopicItems[], states: ItemStates, ask: RoundAsk): RoundEntry[] {
  const lastOf = (id: string) => states[id]?.last ?? '';
  const turns = topicPhases(groups, states, ask.today).map(({ group, phase }) => {
    const { method, topic } = group;
    const items = ready(group.items, states);
    const picks = method.next(items, states, { today: ask.today, count: items.length });
    const reasons = new Map(picks.map((p) => [p.id, p.reason]));
    return items
      .map((i): RoundPick => ({ id: i.id, reason: reasons.get(i.id) ?? 'filled up' }))
      .sort((a, b) => lastOf(a.id).localeCompare(lastOf(b.id)))
      .map((pick): RoundEntry => ({
        ...pick,
        method: { id: method.id, name: method.name },
        phase,
        ...(topic ? { topicId: topic.id } : {}),
      }));
  });
  return withGap(inTurns(turns), ask.recent ?? []).slice(0, ask.count);
}

// Why a missed item only now and then: the overview comes first, so the whole topic is seen once soon.
function overviewOrder(picks: readonly RoundPick[]): RoundPick[] {
  const fresh = picks.filter((p) => p.reason === 'never practised');
  const missed = picks.filter((p) => p.reason === 'again after a mistake');
  const rest = picks.filter((p) => p.reason !== 'never practised' && p.reason !== 'again after a mistake');
  const order: RoundPick[] = [];
  let next = 0;
  fresh.forEach((pick, i) => {
    order.push(pick);
    if ((i + 1) % OVERVIEW_MISTAKE_EVERY === 0 && next < missed.length) order.push(missed[next++]);
  });
  return [...order, ...missed.slice(next), ...rest];
}

// Why only in the consolidate phase: the overview shows the whole topic first, and a held topic has no blocks left.
// Why filled-up items stay last: they are not due, a block does not make them due.
function blockedFirst(picks: readonly RoundPick[], blocked: ReadonlySet<string> = new Set()): RoundPick[] {
  const first = (p: RoundPick) => blocked.has(p.id) && p.reason !== 'filled up';
  return [...picks.filter(first), ...picks.filter((p) => !first(p))];
}

// Why after the others of the same reason and never dropped: prior knowledge comes less often, but not never.
function knownLater(picks: readonly RoundPick[], known: ReadonlySet<string>): RoundPick[] {
  const lastOther = new Map<string, number>();
  picks.forEach((p, i) => {
    if (!known.has(p.id)) lastOther.set(p.reason, i);
  });
  const waiting = new Map<string, RoundPick[]>();
  const order: RoundPick[] = [];
  picks.forEach((p, i) => {
    const holdUntil = lastOther.get(p.reason) ?? -1;
    if (known.has(p.id) && holdUntil > i) waiting.set(p.reason, [...(waiting.get(p.reason) ?? []), p]);
    else order.push(p);
    if (!known.has(p.id) && holdUntil === i) order.push(...(waiting.get(p.reason) ?? []));
  });
  return order;
}

// Why filled-up items stay last even in the focus: else the same few focused items would come first in every round.
// Why a topic rated «kann ich» without answers waits: the self-rating counts until the first answers show more.
function wantedFirst(
  entries: readonly RoundEntry[],
  focused: ReadonlySet<string> = new Set(),
  later: ReadonlySet<string> = new Set(),
): RoundEntry[] {
  const turn = (e: RoundEntry) =>
    (e.reason === 'filled up' ? 4 : later.has(e.id) ? 2 : 0) + (focused.has(e.id) ? 0 : 1);
  return [...entries].sort((a, b) => turn(a) - turn(b));
}

function inTurns<T>(lists: readonly (readonly T[])[]): T[] {
  const longest = Math.max(0, ...lists.map((l) => l.length));
  return Array.from({ length: longest }, (_, i) => lists.flatMap((l) => l.slice(i, i + 1))).flat();
}

function withGap(entries: readonly RoundEntry[], recent: readonly string[]): RoundEntry[] {
  const earliest = (id: string) => {
    const shownAt = recent.lastIndexOf(id);
    return shownAt < 0 ? 0 : REPEAT_GAP - (recent.length - 1 - shownAt);
  };
  const waiting = [...entries];
  const round: RoundEntry[] = [];
  while (waiting.length) {
    const ready = waiting.findIndex((e) => earliest(e.id) <= round.length);
    round.push(...waiting.splice(Math.max(0, ready), 1));
  }
  return round;
}
