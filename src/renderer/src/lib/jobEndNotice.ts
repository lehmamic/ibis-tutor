import type { JobEndNoteView } from '../../../shared/views/material.ts';

export type NoticeView = { kind: 'learner'; learner: string } | { kind: 'parents' } | { kind: 'none' };

export type NoticeTarget = { page: 'material' } | { sheetOfJob: string } | { parentsTab: 'approvals' };

export function noticeTarget(view: NoticeView, note: JobEndNoteView): NoticeTarget | null {
  if (view.kind === 'none') return null;
  if (view.kind === 'parents') return note.kind === 'worksheet-check' ? null : { parentsTab: 'approvals' };
  if (note.kidId !== view.learner) return null;
  return note.kind === 'worksheet-check' ? { sheetOfJob: note.jobId } : { page: 'material' };
}
