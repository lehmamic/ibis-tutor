import type { AgentId } from '../agents/types.ts';
import type { FileState, JobAgent, JobFileProgress, JobKind, JobOutcome, JobRun, JobStep, JobTiming } from './types.ts';

export type JobActivity =
  | { type: 'agent'; agent: AgentId; insteadOf?: AgentId }
  | { type: 'files'; files: string[]; pages: number }
  | { type: 'read' | 'readDone' | 'readFailed'; file: string }
  | { type: 'skill'; name: string }
  | { type: 'drawing' }
  | { type: 'answer' };

export const UNREADABLE = 'nicht lesbar';

const MATH_SKILL = /solve-math-rigorously/;

const STEP_ORDER: Record<JobStep, number> = {
  starting: 0,
  reading: 1,
  checkingMath: 2,
  checking: 2,
  drawing: 3,
  writing: 4,
};

const FINAL_STEP: Record<JobKind, JobStep> = {
  material: 'writing',
  exercises: 'writing',
  'worksheet-check': 'checking',
  'source-search': 'writing',
  source: 'writing',
  representation: 'writing',
  lesson: 'writing',
  reference: 'writing',
  'photo-reading': 'writing',
};

const WRITES = new Set<JobKind>(['lesson', 'reference']);

const READS_FILES = new Set<JobKind>(['material', 'worksheet-check', 'photo-reading']);

export const msBetween = (from: string, to: string): number => Math.max(0, Date.parse(to) - Date.parse(from));

const isFinished = (state: FileState) => state === 'read' || state === 'problem';

export function freshRun(now: string, before?: JobRun): JobRun {
  return {
    startedAt: now,
    step: 'starting',
    stepStartedAt: now,
    pages: before?.pages ?? 1,
    files: (before?.files ?? []).map((f) => ({ file: f.file, state: 'waiting' })),
    steps: [],
    ...(before ? { resumed: resumedAt(before) } : {}),
  };
}

function resumedAt(before: JobRun): NonNullable<JobRun['resumed']> {
  if (before.step === 'starting' && before.resumed) return before.resumed;
  const reading = before.files.findIndex((f) => f.state === 'reading');
  return { step: before.step, ...(before.step === 'reading' && reading >= 0 ? { file: reading + 1 } : {}) };
}

export function readingFile(run: JobRun): number | undefined {
  const index = run.files.findIndex((f) => f.state === 'reading');
  return index >= 0 ? index + 1 : undefined;
}

function moveTo(run: JobRun, step: JobStep, now: string): JobRun {
  if (STEP_ORDER[step] <= STEP_ORDER[run.step]) return run;
  return {
    ...run,
    step,
    stepStartedAt: now,
    steps: [...run.steps, { step: run.step, ms: msBetween(run.stepStartedAt, now) }],
  };
}

function withFile(run: JobRun, file: string, change: (f: JobFileProgress) => JobFileProgress | null): JobRun {
  let changed = false;
  const files = run.files.map((f) => {
    if (f.file !== file) return f;
    const next = change(f);
    if (!next) return f;
    changed = true;
    return next;
  });
  return changed ? { ...run, files } : run;
}

export const agentOf = ({ agent, insteadOf }: JobAgent): JobAgent => ({
  ...(agent ? { agent } : {}),
  ...(insteadOf ? { insteadOf } : {}),
});

function withAgent(run: JobRun, worker: JobAgent): JobRun {
  if (run.agent === worker.agent && run.insteadOf === worker.insteadOf) return run;
  const { agent: _agent, insteadOf: _insteadOf, ...rest } = run;
  return { ...rest, ...agentOf(worker) };
}

function answerCounts(kind: JobKind, run: JobRun): boolean {
  if (run.files.length) return run.files.every((f) => isFinished(f.state));
  return kind !== 'worksheet-check' || run.step !== 'starting';
}

// Why forward only: Claude may read a page again late, and the row must not jump back; a later successful read still clears a problem.
export function nextProgress(kind: JobKind, run: JobRun, activity: JobActivity, now: string): JobRun | null {
  const next = fold(kind, run, activity, now);
  return next === run ? null : next;
}

function fold(kind: JobKind, run: JobRun, activity: JobActivity, now: string): JobRun {
  switch (activity.type) {
    case 'agent':
      return withAgent(run, activity);
    case 'files':
      return {
        ...run,
        pages: Math.max(1, Math.floor(activity.pages)),
        files: activity.files.map((file) => ({ file, state: 'waiting' })),
      };
    case 'read': {
      if (!READS_FILES.has(kind)) return run;
      const reading = withFile(run, activity.file, (f) => (f.state === 'waiting' ? { ...f, state: 'reading' } : null));
      return moveTo(reading, 'reading', now);
    }
    case 'readDone':
      return withFile(run, activity.file, (f) =>
        f.state === 'reading' || f.state === 'problem' ? { file: f.file, state: 'read' } : null,
      );
    case 'readFailed':
      return withFile(run, activity.file, (f) =>
        f.state === 'problem' ? null : { file: f.file, state: 'problem', reason: UNREADABLE },
      );
    case 'skill':
      if (!MATH_SKILL.test(activity.name)) return run;
      if (kind === 'material' || WRITES.has(kind)) return moveTo(run, 'checkingMath', now);
      if (kind === 'worksheet-check') return moveTo(run, 'checking', now);
      return run;
    case 'drawing':
      return kind === 'material' || kind === 'representation' || WRITES.has(kind) ? moveTo(run, 'drawing', now) : run;
    case 'answer':
      return answerCounts(kind, run) ? moveTo(run, FINAL_STEP[kind], now) : run;
  }
}

export function stepsOf(kind: JobKind, run: JobRun): JobStep[] {
  if (kind === 'representation') return ['starting', 'drawing', 'writing'];
  const reached = (step: JobStep) => run.step === step || run.steps.some((s) => s.step === step);
  if (WRITES.has(kind))
    return [
      'starting',
      ...(reached('checkingMath') ? (['checkingMath'] as const) : []),
      ...(reached('drawing') ? (['drawing'] as const) : []),
      'writing',
    ];
  if (!READS_FILES.has(kind)) return ['starting', 'writing'];
  if (kind === 'worksheet-check') return ['starting', 'reading', 'checking'];
  return [
    'starting',
    ...(run.files.length || reached('reading') ? (['reading'] as const) : []),
    ...(reached('checkingMath') ? (['checkingMath'] as const) : []),
    ...(reached('drawing') ? (['drawing'] as const) : []),
    'writing',
  ];
}

export function closeRun(kind: JobKind, run: JobRun, outcome: JobOutcome, attempts: number, now: string): JobTiming {
  return {
    kind,
    pages: run.pages,
    files: run.files.length,
    totalMs: msBetween(run.startedAt, now),
    steps: [...run.steps, { step: run.step, ms: msBetween(run.stepStartedAt, now) }],
    outcome,
    attempts,
    finishedAt: now,
    ...agentOf(run),
  };
}
