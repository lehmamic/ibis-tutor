import fs from 'node:fs/promises';
import path from 'node:path';

import type { Session } from '../src/main/domain/kids/types.ts';
import { FlashcardBox } from '../src/main/domain/methods/FlashcardBox.ts';
import { LearningStates } from '../src/main/domain/methods/LearningStates.ts';
import { levelFromStars, oldLevelFromStars } from '../src/main/domain/progress/level.ts';
import { rewardOf } from '../src/main/domain/progress/rewards.ts';
import { daysBetween } from '../src/shared/contracts/dates.ts';

const DAYS_PER_WEEK = 7;
const OLD_FIRST_TRY = 15;
const OLD_MAX_SESSION_STARS = 500;

const usage = 'Usage: node scripts/simulate-rewards.ts <copy of a data folder>. Prints only numbers, never content.';

async function sessionsOf(folder: string): Promise<Session[]> {
  const dir = path.join(folder, 'sessions');
  const names = (await fs.readdir(dir).catch(() => [])).filter((n) => n.endsWith('.json'));
  const sessions: Session[] = [];
  for (const name of names) {
    const s = JSON.parse(await fs.readFile(path.join(dir, name), 'utf8').catch(() => 'null')) as Session | null;
    if (s && typeof s.date === 'string' && Array.isArray(s.tasks)) sessions.push(s);
  }
  return sessions.sort((a, b) => a.date.localeCompare(b.date));
}

function replay(sessions: Session[]) {
  const method = new FlashcardBox(daysBetween);
  const learning = LearningStates.restore('replay', {});
  const first = sessions[0].date.slice(0, 10);
  const weeks = new Map<number, { practices: number; old: number; now: number }>();
  let oldTotal = 0;
  let newTotal = 0;
  sessions.forEach((s, n) => {
    const today = s.date.slice(0, 10);
    const answers = s.tasks.flatMap((t) => {
      const itemId = t.taskId ?? t.wordId;
      return itemId ? [{ itemId, correct: t.correct }] : [];
    });
    const items = [...new Set(answers.map((a) => a.itemId))].map((id) => ({ id, kind: 'word' as const, level: 1 }));
    const progress = learning.record({ answers, topics: [{ method, items }], today, session: `replay-${n}` });
    const right = s.tasks.filter((t) => t.correct).length;
    const oldStars = Math.min(OLD_MAX_SESSION_STARS, Number(s.stars) || right * OLD_FIRST_TRY);
    const newStars = rewardOf({ firstTry: right, secondTry: 0, progress, stepsDone: s.stepId ? 1 : 0 }).total;
    oldTotal += oldStars;
    newTotal += newStars;
    const week = Math.floor(daysBetween(first, today) / DAYS_PER_WEEK);
    const row = weeks.get(week) ?? { practices: 0, old: 0, now: 0 };
    row.practices++;
    row.old = oldTotal;
    row.now = newTotal;
    weeks.set(week, row);
  });
  return weeks;
}

const folder = process.argv[2];
if (!folder) {
  process.stderr.write(usage + '\n');
  process.exit(1);
}
const kids = await fs.readdir(path.join(folder, 'kids')).catch(() => [] as string[]);
let shown = 0;
for (const kid of kids) {
  const sessions = await sessionsOf(path.join(folder, 'kids', kid));
  if (!sessions.length) continue;
  shown++;
  process.stdout.write(`\nLearner ${shown}: ${sessions.length} practices\n`);
  process.stdout.write('week  practices  old stars  old level  new stars  new level\n');
  for (const [week, row] of replay(sessions))
    process.stdout.write(
      [week + 1, row.practices, row.old, oldLevelFromStars(row.old), row.now, levelFromStars(row.now).level]
        .map((x, i) => String(x).padStart(i ? 10 : 4))
        .join(' ') + '\n',
    );
}
if (!shown) process.stdout.write('No sessions found. ' + usage + '\n');
