import type { BatchFileView, FileState, InboxJob } from '../../../shared/views/material.ts';

export type Tone = 'warn' | 'good' | 'bad' | 'past';
export type StatusMark = 'busy' | 'wait' | 'done' | 'fail' | 'past';
export type JobStatusView = { label: string; tone?: Tone; mark: StatusMark };

export const FILES_SHOWN_OPEN = 4;

const STATUS: Record<InboxJob['status'], JobStatusView> = {
  running: { label: 'Ibis liest …', tone: 'warn', mark: 'busy' },
  waiting: { label: 'wartet auf Freigabe', mark: 'wait' },
  approved: { label: 'freigegeben', tone: 'good', mark: 'done' },
  rejected: { label: 'verworfen', tone: 'past', mark: 'past' },
  failed: { label: 'hat nicht geklappt', tone: 'bad', mark: 'fail' },
};

const ADULT_STATUS: Partial<typeof STATUS> = {
  waiting: { label: 'wird übernommen', mark: 'busy' },
  approved: { label: 'bereit zum Üben', tone: 'good', mark: 'done' },
};

const HOMEWORK_READY: JobStatusView = { label: 'Ibis kann dir helfen', tone: 'good', mark: 'done' };

const FILE_STATE_ORDER: FileState[] = ['read', 'reading', 'waiting', 'problem'];

export const FILE_STATE_TEXT: Record<FileState, string> = {
  waiting: 'wartend',
  reading: 'wird gelesen',
  read: 'gelesen',
  problem: 'Problem',
};

const FILE_STATE_PLURAL: Partial<Record<FileState, string>> = { problem: 'Probleme' };

export function jobStatus(job: InboxJob, adults: boolean): JobStatusView {
  if (job.homework?.reading && (job.status === 'approved' || (job.status === 'waiting' && !adults)))
    return HOMEWORK_READY;
  return (adults && ADULT_STATUS[job.status]) || STATUS[job.status];
}

export function splitInbox(jobs: InboxJob[]): { open: InboxJob[]; settled: InboxJob[] } {
  return {
    open: jobs.filter((job) => job.actions.attention),
    settled: jobs.filter((job) => !job.actions.attention),
  };
}

export function countOf(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function jobSummary(job: InboxJob, fileCount: number): string {
  const exercises = job.homework?.reading?.tasks.length ?? 0;
  const parts = [
    fileCount > 1 ? countOf(fileCount, 'Datei', 'Dateien') : '',
    exercises ? countOf(exercises, 'Aufgabe', 'Aufgaben') : '',
    job.result?.tasks.length ? countOf(job.result.tasks.length, 'Übung', 'Übungen') : '',
    job.result?.words.length ? countOf(job.result.words.length, 'Wort', 'Wörter') : '',
  ];
  return parts.filter(Boolean).join(' · ');
}

export function fileSummary(files: BatchFileView[]): string {
  const counts = FILE_STATE_ORDER.map((state) => {
    const n = files.filter((f) => f.state === state).length;
    return n ? `${n} ${n > 1 ? (FILE_STATE_PLURAL[state] ?? FILE_STATE_TEXT[state]) : FILE_STATE_TEXT[state]}` : '';
  });
  return [countOf(files.length, 'Datei', 'Dateien'), ...counts].filter(Boolean).join(' · ');
}

export function pinnedFile(job: InboxJob, view: BatchFileView): boolean {
  return view.state === 'problem' || isFixable(job, view);
}

// Why every file of a failed batch: the run and its file states are gone, so any file may be the broken one.
export function isFixable(job: InboxJob, view: BatchFileView): boolean {
  return !!job.materialId && job.actions.fixFiles && (view.state === 'problem' || job.status === 'failed');
}

export function filesStartOpen(files: BatchFileView[]): boolean {
  return files.length <= FILES_SHOWN_OPEN || files.some((f) => f.state === 'reading' || f.state === 'problem');
}
