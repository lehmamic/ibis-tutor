export const WEEK_BADGE = '7 Tage am Stück';
export const ALL_RIGHT_BADGE = 'Alles richtig';
export const WORDS_BADGE = '10 Wörter sicher';
export const TOPIC_BADGE = 'Thema sicher';
export const BLOCK_BADGE = 'Stolperstein besiegt';
export const EXAM_BADGE = 'Prüfung vorbereitet';

export const SECURE_WORDS_FOR_BADGE = 10;
export const WEEK_DAYS = 7;

export type BadgeFacts = {
  streak: number;
  total: number;
  correct: number;
  secureWords?: number;
  securedTopics?: number;
  overcomeBlocks?: number;
  examPrepared?: boolean;
};

export function earnedBadges(facts: BadgeFacts): string[] {
  const earned: [string, boolean][] = [
    [WEEK_BADGE, facts.streak >= WEEK_DAYS],
    [ALL_RIGHT_BADGE, facts.total > 0 && facts.correct === facts.total],
    [WORDS_BADGE, (facts.secureWords ?? 0) >= SECURE_WORDS_FOR_BADGE],
    [TOPIC_BADGE, (facts.securedTopics ?? 0) > 0],
    [BLOCK_BADGE, (facts.overcomeBlocks ?? 0) > 0],
    [EXAM_BADGE, facts.examPrepared === true],
  ];
  return earned.filter(([, yes]) => yes).map(([badge]) => badge);
}
