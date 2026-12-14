import type { Task, Word } from './types.ts';

export function wordTask(word: Word): Task {
  return {
    id: 'word-' + word.id,
    subject: word.subject,
    topic: 'Karteikasten',
    level: 0,
    kind: 'word',
    wordId: word.id,
    question: ['Wie heisst das? ', { big: word.question }],
    solutions: word.answer.split('|'),
    explain: word.question + ' = ' + word.answer.split('|').join(' oder '),
    hint: 'Es beginnt mit «' + word.answer.slice(0, 2) + '…».',
    ...(word.topicId ? { topicId: word.topicId } : {}),
  };
}
