import type { JobHomework } from '../../../shared/views/material.ts';
import { Exercise, Exercises } from './HomeworkReading.styled.tsx';
import { Icon, TriangleAlert } from './Icon.tsx';
import { Muted, Pill } from './ui.styled.tsx';

export function HomeworkReading({ homework: { ask, reading } }: { homework: JobHomework }) {
  return (
    <>
      {ask && <p>Da komme ich nicht weiter: «{ask}»</p>}
      {reading && (
        <details>
          <summary>Was Ibis gelesen hat</summary>
          <Exercises>
            {reading.tasks.map((task, i) => (
              <Exercise key={i}>
                <b>{task.n}</b>
                <span>{task.question}</span>
                {task.work && <Muted $small>Du hast geschrieben: {task.work}</Muted>}
                {task.reading === 'unsure' && (
                  <Pill $tone="warn">
                    <Icon of={TriangleAlert} size={14} /> unsicher gelesen
                    {task.readingNote ? ': ' + task.readingNote : ''}
                  </Pill>
                )}
              </Exercise>
            ))}
          </Exercises>
        </details>
      )}
    </>
  );
}
