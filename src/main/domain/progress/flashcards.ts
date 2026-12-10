// flashcards.ts – The flashcard boxes (Leitner system, flashcards.json): right = one box further (at most the
// sixth), wrong = back to the first box. How many days a word rests depends on its box.
export type Card = { box: number; last: string | null };
export type Cards = Record<string, Card>;
export type DaysBetween = (from: string, to: string) => number;

export const REST_DAYS = [0, 1, 2, 3, 5, 8];

export function cardAfter(cards: Cards, wordId: string, correct: boolean, today: string): Cards {
  const card = cards[wordId] || { box: 0, last: null };
  return { ...cards, [wordId]: { box: correct ? Math.min(5, card.box + 1) : 0, last: today } };
}

export const isDue = (card: Card | undefined, today: string, daysBetween: DaysBetween): boolean =>
  !card || !card.last || daysBetween(card.last, today) >= REST_DAYS[card.box];

// The words to practise now: first the due words from low boxes, then new words, then the rest.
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
