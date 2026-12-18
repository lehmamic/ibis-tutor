import { StartPracticeCommand } from '../../src/main/application/practice/commands/StartPractice.ts';
import { heardWordTask } from '../../src/main/domain/content/pick.ts';
import type { Task, Word } from '../../src/main/domain/content/types.ts';
import type { LanguageProfile } from '../../src/main/domain/languages/types.ts';
import { TODAY } from './goals.ts';
import { practiceWithPlan } from './practice.ts';

const KID = 'kim';

export const FRENCH: LanguageProfile = { tag: 'fr-FR', name: 'Französisch', script: 'Latn', letters: ['é', 'è', 'ê'] };

export const heardWord = (id: string, question: string, answer: string, topicId = 'tp-a'): Word => ({
  id,
  subject: 'fr',
  question,
  answer,
  questionLang: 'de-CH',
  answerLang: 'fr-FR',
  topicId,
});

export const listeningQuestion = (id: string, over: Partial<Task> = {}): Task => ({
  id,
  subject: 'fr',
  topic: 'Hörverstehen',
  level: 1,
  kind: 'word',
  question: ['Wer spricht?'],
  solutions: ['Lou'],
  explain: '',
  hint: '',
  topicId: 'tp-a',
  listen: {
    lang: 'fr-FR',
    textId: 'l1',
    title: 'Au bois',
    questions: 2,
    lines: [{ speaker: 'Lou', text: 'Il pleut.' }],
  },
  ...over,
});

const practised = { box: 2, streak: 0, last: TODAY };

export function listeningWorld({ listening = true }: { listening?: boolean } = {}) {
  const w = practiceWithPlan();
  const words = [heardWord('w1', 'der Wald', 'la forêt'), heardWord('w2', 'der See', 'le lac')];
  w.record.content = {
    subjects: [{ id: 'fr', name: 'Französisch', languages: [FRENCH], ...(listening ? { listening } : {}) }],
    words,
    tasks: [],
    states: { w1: practised, w2: practised },
  };
  return {
    ...w,
    dictation: (word = words[0]) => heardWordTask(word, 'hear-write', [FRENCH], words)!,
    startByEar: () =>
      w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'flashcards', topicId: 'tp-a' }),
  };
}
