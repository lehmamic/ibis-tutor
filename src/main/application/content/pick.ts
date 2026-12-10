import type { Task, Word } from '../../domain/content/types.ts';

export function wordTask(word: Word): Task {
  return {
    id: 'word-' + word.id,
    subject: word.subject,
    topic: 'Lernkartei',
    level: 0,
    kind: 'word',
    wordId: word.id,
    question: ['Wie heisst das? ', { big: word.question }],
    solutions: word.answer.split('|'),
    explain: word.question + ' = ' + word.answer.split('|').join(' oder '),
    hint: 'Es beginnt mit «' + word.answer.slice(0, 2) + '…».',
  };
}

export function pickTasks(tasks: Task[], level: number, count: number, random = Math.random): Task[] {
  const weight = (t: Task) => (t.level === level ? 3 : Math.abs(t.level - level) === 1 ? 1.5 : 0.3);
  const weightedShuffle = tasks.map((t) => ({ t, key: random() ** (1 / weight(t)) }));
  return weightedShuffle
    .sort((a, b) => b.key - a.key)
    .slice(0, count)
    .map((x) => x.t);
}
