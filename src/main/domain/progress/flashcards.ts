export type Card = { box: number; last: string | null; session?: string };
export type Cards = Record<string, Card>;
export type DaysBetween = (from: string, to: string) => number;

export const REST_DAYS = [0, 1, 2, 3, 5, 8];

export function cardAfter(cards: Cards, wordId: string, correct: boolean, today: string, session?: string): Cards {
  const card = cards[wordId] || { box: 0, last: null };
  const box = correct ? Math.min(5, card.box + 1) : 0;
  return { ...cards, [wordId]: { box, last: today, ...(session ? { session } : {}) } };
}

export const isDue = (card: Card | undefined, today: string, daysBetween: DaysBetween): boolean =>
  !card || !card.last || daysBetween(card.last, today) >= REST_DAYS[card.box];

export function dueWords<W extends { id: string }>(
  words: W[],
  cards: Cards,
  today: string,
  count: number,
  daysBetween: DaysBetween,
): W[] {
  const box = (w: W) => (cards[w.id] ? cards[w.id].box : -1);
  const due = words
    .filter((w) => cards[w.id] && isDue(cards[w.id], today, daysBetween))
    .sort((a, b) => box(a) - box(b));
  const fresh = words.filter((w) => !cards[w.id]);
  const rest = words
    .filter((w) => cards[w.id] && !isDue(cards[w.id], today, daysBetween))
    .sort((a, b) => box(a) - box(b));
  return [...due, ...fresh, ...rest].slice(0, count);
}

// Why box 2: a word answered right twice in a row, on two different days, counts as known.
export const KNOWN_BOX = 2;

export const isKnown = (card: Card | undefined): boolean => (card?.box ?? 0) >= KNOWN_BOX;
