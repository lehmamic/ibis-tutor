import type { MaterialResult, SheetMistake } from '../../../shared/views/material.ts';
import {
  checkNote,
  listeningTexts,
  questionText,
  type ReviewItem,
  reviewOrder,
  type ReviewText,
} from '../lib/taskReview.ts';
import { Fold } from './Fold.tsx';
import { TranscriptLines } from './ListenPanel.tsx';
import { SpeakButton } from './SpeakButton.tsx';
import { ReviewList } from './TaskReview.styled.tsx';
import { Stack } from './ui.styled.tsx';

type Props = { result: MaterialResult; unchecked?: number[]; subjectId?: string };

export function TaskReview({ result, unchecked, subjectId }: Props) {
  const items = reviewOrder(result.tasks, unchecked).filter((i) => !i.task.listen);
  const texts = listeningTexts(result.tasks);
  const unsure = items.filter((i) => i.task.reading === 'unsure');
  const rest = items.filter((i) => i.task.reading !== 'unsure');
  return (
    <div>
      {unsure.length > 0 && (
        <Fold label="Unsicher gelesene Übungen: bitte mit dem Blatt vergleichen" count={unsure.length} open>
          <Tasks items={unsure} subjectId={subjectId} />
        </Fold>
      )}
      {result.mistakes && (
        <Fold label="Fehler auf dem Blatt" count={result.mistakes.length} open>
          <Mistakes mistakes={result.mistakes} />
        </Fold>
      )}
      {texts.length > 0 && (
        <Fold label="Texte zum Hören" count={texts.length} open>
          <Stack>
            {texts.map((text) => (
              <ListeningText key={text.id} text={text} subjectId={subjectId} />
            ))}
          </Stack>
        </Fold>
      )}
      {rest.length > 0 && (
        <Fold
          label={unsure.length ? 'Weitere Übungen' : 'Übungen ansehen'}
          count={rest.length}
          open={rest.some((i) => i.unchecked)}
        >
          <Tasks items={rest} subjectId={subjectId} />
        </Fold>
      )}
    </div>
  );
}

function Mistakes({ mistakes }: { mistakes: SheetMistake[] }) {
  return (
    <ReviewList>
      {mistakes.map((m, i) => (
        <li key={i}>
          {m.question} <strong>→ {m.given || 'leer'}</strong>
          <small>
            Erster Fehler: {m.step}
            {m.correction ? ` · Richtig wäre: ${m.correction}` : ''}
          </small>
        </li>
      ))}
    </ReviewList>
  );
}

function ListeningText({ text, subjectId }: { text: ReviewText; subjectId?: string }) {
  return (
    <div>
      <strong>{text.listen.title ?? 'Text'}</strong>
      <TranscriptLines text={text.listen} subjectId={subjectId} />
      <ReviewList>
        {text.tasks.map((task, i) => (
          <li key={i}>
            {questionText(task.question)} <strong>→ {task.solutions[0]}</strong>
          </li>
        ))}
      </ReviewList>
    </div>
  );
}

function Tasks({ items, subjectId }: { items: ReviewItem[]; subjectId?: string }) {
  return (
    <ReviewList>
      {items.map(({ task, unchecked }, i) => (
        <li key={i} data-unsure={task.reading === 'unsure'}>
          {questionText(task.question)} <strong>→ {task.solutions[0]}</strong>
          <SpeakButton lang={task.answerLang} lines={[{ text: task.solutions[0] ?? '' }]} subjectId={subjectId} />
          <small>{doubts(task, unchecked)}</small>
        </li>
      ))}
    </ReviewList>
  );
}

const READ_AS = { unsure: 'unsicher gelesen', inferred: 'erschlossen' } as const;

function doubts(task: ReviewItem['task'], unchecked: boolean): string {
  const reading = task.reading && task.reading !== 'clear' ? READ_AS[task.reading] : '';
  return [reading && (task.readingNote ? `${reading}: ${task.readingNote}` : reading), checkNote(task, unchecked)]
    .filter(Boolean)
    .join(' · ');
}
