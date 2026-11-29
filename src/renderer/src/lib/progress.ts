// progress.ts – Stars, levels, difficulty and the flashcard boxes.

import type { Cards, Session } from "../../../shared/types.ts";

// Stars: 15 if right on the first try, 8 on the second. Every 400 stars = one level up.
export const starsFor = (attempt: number): number => (attempt === 1 ? 15 : attempt === 2 ? 8 : 0);
export const levelFromStars = (stars: number): { level: number; rest: number } => ({ level: Math.floor((stars || 0) / 400) + 1, rest: (stars || 0) % 400 });

// Difficulty (1–5) adapts: 2 right in a row → harder, 2 wrong in a row → easier.
export function nextDifficulty(level: number, lastTwo: boolean[]): { level: number; up?: boolean; down?: boolean } {
  if (lastTwo.length === 2 && lastTwo.every(Boolean)) return { level: Math.min(5, level + 1), up: level < 5 };
  if (lastTwo.length === 2 && lastTwo.every((x) => !x)) return { level: Math.max(1, level - 1), down: level > 1 };
  return { level };
}

// Flashcards with 6 boxes (Leitner system): right = one box further, wrong = back to the first box.
// How many days a word rests depends on its box.
export const REST_DAYS = [0, 1, 2, 3, 5, 8];

export function updateCard(cards: Cards, wordId: string, correct: boolean, today: string): Cards {
  const card = cards[wordId] || { box: 0, last: null };
  return { ...cards, [wordId]: { box: correct ? Math.min(5, card.box + 1) : 0, last: today } };
}

export function dueWords<W extends { id: string }>(words: W[], cards: Cards, today: string, count: number, daysBetween: (a: string, b: string) => number): W[] {
  const isDue = (w: W) => { const c = cards[w.id]; return !c || !c.last || daysBetween(c.last, today) >= REST_DAYS[c.box]; };
  const box = (w: W) => (cards[w.id] ? cards[w.id].box : -1);
  // first: due words from low boxes, then new words, then the rest
  const due = words.filter((w) => cards[w.id] && isDue(w)).sort((a, b) => box(a) - box(b));
  const fresh = words.filter((w) => !cards[w.id]);
  const rest = words.filter((w) => cards[w.id] && !isDue(w)).sort((a, b) => box(a) - box(b));
  return [...due, ...fresh, ...rest].slice(0, count);
}

// Stumbling blocks: the most common kinds of mistakes in the recent sessions.
export function stumblingBlocks(sessions: Session[], subjectId: string): { tag: string; n: number }[] {
  const count: Record<string, number> = {};
  for (const s of sessions)
    if (s.subject === subjectId)
      for (const t of s.tasks || []) if (!t.correct && t.tag) count[t.tag] = (count[t.tag] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([tag, n]) => ({ tag, n }));
}
