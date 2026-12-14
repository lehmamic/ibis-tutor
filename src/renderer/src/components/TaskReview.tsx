import type { MaterialResult, SheetMistake } from '../../../shared/views/material.ts';
import { checkText, questionText, type ReviewItem, reviewOrder } from '../lib/taskReview.ts';
import { Fold } from './Fold.tsx';
import { ReviewList } from './TaskReview.styled.tsx';

export function TaskReview({ result, unchecked }: { result: MaterialResult; unchecked?: number[] }) {
  const items = reviewOrder(result.tasks, unchecked);
  const unsure = items.filter((i) => i.task.reading === 'unsure');
  const rest = items.filter((i) => i.task.reading !== 'unsure');
  return (
    <div>
      {unsure.length > 0 && (
        <Fold label="Unsicher gelesene Übungen: bitte mit dem Blatt vergleichen" count={unsure.length} open>
          <Tasks items={unsure} />
        </Fold>
      )}
      {result.mistakes && (
        <Fold label="Fehler auf dem Blatt" count={result.mistakes.length} open>
          <Mistakes mistakes={result.mistakes} />
        </Fold>
      )}
      {rest.length > 0 && (
        <Fold
          label={unsure.length ? 'Weitere Übungen' : 'Übungen ansehen'}
          count={rest.length}
          open={rest.some((i) => i.unchecked)}
        >
          <Tasks items={rest} />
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

function Tasks({ items }: { items: ReviewItem[] }) {
  return (
    <ReviewList>
      {items.map(({ task, unchecked }, i) => (
        <li key={i} data-unsure={task.reading === 'unsure'}>
          {questionText(task.question)} <strong>→ {task.solutions[0]}</strong>
          <small>{doubts(task, unchecked)}</small>
        </li>
      ))}
    </ReviewList>
  );
}

const READ_AS = { unsure: 'unsicher gelesen', inferred: 'erschlossen' } as const;

function doubts(task: ReviewItem['task'], unchecked: boolean): string {
  const reading = task.reading && task.reading !== 'clear' ? READ_AS[task.reading] : '';
  return [
    reading && (task.readingNote ? `${reading}: ${task.readingNote}` : reading),
    (task.check || unchecked) &&
      (task.check ? `Lösung geprüft: ${checkText(task.check)}` : `Lösung ${checkText(undefined)}`),
  ]
    .filter(Boolean)
    .join(' · ');
}
