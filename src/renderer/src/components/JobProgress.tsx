import { useEffect, useState } from 'react';

import type { InboxJob, JobProgressView, StepState } from '../../../shared/views/material.ts';
import { clockText, currentText, expectedText, kindOf, resumedText, stepText } from '../lib/jobTexts.ts';
import { CircleCheck, CircleDashed, Hourglass, Icon, LoaderCircle, RotateCcw, Timer, X } from './Icon.tsx';
import { Status, StepList } from './JobProgress.styled.tsx';
import { Button, Muted, Notice, Stack } from './ui.styled.tsx';

const TICK_MS = 1000;

const STEP_ICON: Record<StepState, typeof CircleCheck> = {
  done: CircleCheck,
  running: LoaderCircle,
  next: CircleDashed,
};

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function JobProgress({
  job,
  progress,
  onCancel,
}: {
  job: InboxJob;
  progress: JobProgressView;
  onCancel?: () => void;
}) {
  const now = useNow();
  const kind = kindOf(job);
  const elapsed = now - Date.parse(progress.startedAt);
  const slow = elapsed > progress.slowAfterMs;
  const resumed = resumedText(kind, progress);
  return (
    <Stack $gap="var(--space-1-5)">
      <StepList aria-label="Schritte">
        {progress.steps.map(({ step, state }) => (
          <li key={step} data-state={state}>
            <Icon of={STEP_ICON[state]} size={14} />
            {stepText(kind, step, state === 'running' ? progress : undefined)}
          </li>
        ))}
      </StepList>
      <Status>
        <span role="status" aria-atomic="true">
          Claude {currentText(kind, progress)}
        </span>
        <span>
          <Icon of={Timer} size={14} /> <time aria-label="verstrichene Zeit">{clockText(elapsed)}</time>
        </span>
        <Muted $small>{expectedText(progress.expected)}</Muted>
        {onCancel && (
          <Button $small $variant="ghost" onClick={onCancel}>
            <Icon of={X} size={14} /> Abbrechen
          </Button>
        )}
      </Status>
      {resumed && (
        <Muted $small>
          <Icon of={RotateCcw} size={14} /> {resumed}
        </Muted>
      )}
      {slow && (
        <Notice $tone="warm" role="status">
          <Icon of={Hourglass} size={16} />
          <span>Das dauert länger als üblich. Claude arbeitet noch, du kannst ruhig etwas anderes machen.</span>
        </Notice>
      )}
    </Stack>
  );
}
