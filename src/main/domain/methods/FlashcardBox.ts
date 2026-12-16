import type { BoxSummary, LearningMethod } from './LearningMethod.ts';
import { countsForStreak, FIRST_BOX } from './streakRule.ts';
import type { DaysBetween, ItemState, ItemStates, LearningItem, RoundPick, RoundReason } from './types.ts';

export const REST_DAYS: Readonly<Record<number, number>> = { 1: 0, 2: 1, 3: 3, 4: 7, 5: 14 };
export const SECURE_BOX = 5;
export const RIGHT_IN_A_ROW = 3;
const BOXES = Array.from({ length: SECURE_BOX }, (_, i) => FIRST_BOX + i);

type Card = { item: LearningItem; state: ItemState | undefined; box: number; due: boolean };

const NEW_CARD: ItemState = { box: FIRST_BOX, streak: 0, last: null };

const longestAgo = (a: Card, b: Card) => (a.state?.last ?? '').localeCompare(b.state?.last ?? '');
const missedFirst = (a: Card, b: Card) => Number(!!b.state?.missed) - Number(!!a.state?.missed);
const lowestBox = (a: Card, b: Card) => a.box - b.box;
const easyFirst = (a: Card, b: Card) => a.item.level - b.item.level;

const inFirstBox = (a: Card, b: Card) => missedFirst(a, b) || longestAgo(a, b) || easyFirst(a, b);
const inLaterBoxes = (a: Card, b: Card) => lowestBox(a, b) || longestAgo(a, b) || easyFirst(a, b);

const firstBoxReason = ({ state }: Card): RoundReason =>
  !state ? 'never practised' : state.missed ? 'again after a mistake' : 'due';

export class FlashcardBox implements LearningMethod {
  readonly id = 'flashcards';
  readonly name = 'Karteikasten';
  readonly #daysBetween: DaysBetween;

  constructor(daysBetween: DaysBetween) {
    this.#daysBetween = daysBetween;
  }

  next(items: readonly LearningItem[], states: ItemStates, ask: { today: string; count: number }): RoundPick[] {
    const cards = items.map((item) => this.#card(item, states, ask.today));
    const first = cards.filter((c) => c.box === FIRST_BOX).sort(inFirstBox);
    const later = cards.filter((c) => c.box !== FIRST_BOX).sort(inLaterBoxes);
    const pick = (reason: RoundReason) => (c: Card) => ({ id: c.item.id, reason });
    return [
      ...first.map((c) => ({ id: c.item.id, reason: firstBoxReason(c) })),
      ...later.filter((c) => c.due).map(pick('due')),
      ...later.filter((c) => !c.due).map(pick('filled up')),
    ].slice(0, ask.count);
  }

  afterAnswer(state: ItemState | undefined, { correct, today }: { correct: boolean; today: string }): ItemState {
    const { box, streak, counted } = state ?? NEW_CARD;
    if (!correct) return { box: FIRST_BOX, streak: 0, last: today, missed: true };
    if (!countsForStreak({ box, counted }, today)) return { box, streak, last: today, counted };
    const right = Math.min(RIGHT_IN_A_ROW, streak + 1);
    const movesOn = right === RIGHT_IN_A_ROW && box < SECURE_BOX;
    return movesOn
      ? { box: box + 1, streak: 0, last: today, counted: today }
      : { box, streak: right, last: today, counted: today };
  }

  summary(items: readonly LearningItem[], states: ItemStates, today: string): BoxSummary {
    const practised = items.map((item) => this.#card(item, states, today)).filter((c) => c.state);
    return {
      total: items.length,
      practised: practised.length,
      due: practised.filter((c) => c.due).length,
      secure: practised.filter((c) => c.box === SECURE_BOX).length,
      dueSecure: practised.filter((c) => c.box === SECURE_BOX && c.due).length,
      boxes: BOXES.map((box) => practised.filter((c) => c.box === box).length),
    };
  }

  #card(item: LearningItem, states: ItemStates, today: string): Card {
    const state = states[item.id];
    const box = state?.box ?? FIRST_BOX;
    const due = !state?.last || this.#daysBetween(state.last, today) >= REST_DAYS[box];
    return { item, state, box, due };
  }
}
