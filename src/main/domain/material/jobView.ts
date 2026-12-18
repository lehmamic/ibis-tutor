import { checkProblem, needsCheck } from '../content/mathContent.ts';
import { usableReading } from './homework.ts';
import { agentOf, readingFile, stepsOf } from './jobProgress.ts';
import { expectedDuration, slowAfterMs } from './jobTimings.ts';
import type { BatchFileView, Job, JobKind, JobProgressView, JobRun, JobTiming } from './types.ts';

export function progressView(kind: JobKind, run: JobRun, timings: JobTiming[]): JobProgressView {
  const expected = expectedDuration(kind, run.pages, timings);
  const steps = stepsOf(kind, run);
  const current = steps.indexOf(run.step);
  const file = readingFile(run);
  return {
    step: run.step,
    steps: steps.map((step, i) => ({ step, state: i < current ? 'done' : i === current ? 'running' : 'next' })),
    ...(file ? { file } : {}),
    files: run.files.length,
    pages: run.pages,
    startedAt: run.startedAt,
    ...(run.resumed ? { resumed: run.resumed } : {}),
    ...agentOf(run),
    expected,
    slowAfterMs: slowAfterMs(expected),
  };
}

// Why no state for a failed job: its run is gone, and a guessed state would be wrong.
export function batchFiles(job: Job, files: string[]): BatchFileView[] {
  const reading = usableReading(job);
  const result = reading ?? job.result;
  return files.map((file) => {
    const counts = {
      words: job.result?.words.filter((w) => w.file === file).length ?? 0,
      tasks: result?.tasks.filter((t) => t.file === file).length ?? 0,
    };
    const live = job.run?.files.find((f) => f.file === file);
    if (job.status === 'running') return { file, ...(live ?? { state: 'waiting' }), ...counts };
    const problem = result?.files?.find((f) => f.file === file)?.problem;
    if (problem) return { file, state: 'problem', reason: problem, ...counts };
    return { file, ...(result ? { state: 'read' } : {}), ...counts };
  });
}

// Why asked again here: a job may have been read before maths needed a check, or as another subject.
export function uncheckedTasks(job: Job): number[] {
  const subject = { id: job.subjectId, name: job.subject || job.suggestedSubject };
  return (job.result?.tasks ?? []).flatMap((t, i) => (needsCheck(subject, t.kind) && checkProblem(t) ? [i] : []));
}
