import type { MethodItems } from './itemGroups.ts';
import type { ItemStates, RoundPick } from './types.ts';

export type RoundEntry = RoundPick & { method: { id: string; name: string } };

export type RoundAsk = {
  today: string;
  count: number;
  recent?: readonly string[];
  focused?: ReadonlySet<string>;
};

export const REPEAT_GAP = 3;

export function buildRound(groups: readonly MethodItems[], states: ItemStates, ask: RoundAsk): RoundEntry[] {
  const picks = groups.map(({ method, items }) =>
    method
      .next(items, states, { today: ask.today, count: items.length })
      .map((pick): RoundEntry => ({ ...pick, method: { id: method.id, name: method.name } })),
  );
  return withGap(wantedFirst(inTurns(picks), ask.focused), ask.recent ?? []).slice(0, ask.count);
}

// Why filled-up items stay last even in the focus: else the same few focused items would come first in every round.
function wantedFirst(entries: readonly RoundEntry[], focused: ReadonlySet<string> = new Set()): RoundEntry[] {
  const turn = (e: RoundEntry) => (e.reason === 'filled up' ? 2 : 0) + (focused.has(e.id) ? 0 : 1);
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
