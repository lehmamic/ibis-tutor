import { useEffect, useRef, useState } from 'react';

import type { JobEndNoteView } from '../../../shared/views/material.ts';
import { type NoticeTarget, noticeTarget, type NoticeView } from '../lib/jobEndNotice.ts';
import { endText } from '../lib/jobTexts.ts';
import { ibis } from '../store.tsx';
import { CircleCheck, Icon, TriangleAlert, X } from './Icon.tsx';
import { Toast } from './JobEndNotice.styled.tsx';
import { Button, Row, Stack } from './ui.styled.tsx';

// Why longer than a plain toast: it carries a button, and the kid may look away while the job ends.
const SHOW_MS = 12_000;

type Props = { view: NoticeView; onOpen: (target: NoticeTarget) => void };

export function JobEndNotice({ view, onOpen }: Props) {
  const [note, setNote] = useState<JobEndNoteView | null>(null);
  const current = useRef({ view, onOpen });
  useEffect(() => {
    current.current = { view, onOpen };
  });
  useEffect(
    () =>
      ibis.onJobEnded((ended) => {
        if (noticeTarget(current.current.view, ended)) setNote(ended);
      }),
    [],
  );
  useEffect(
    () =>
      ibis.onJobOpen((opened) => {
        const target = noticeTarget(current.current.view, opened);
        if (target) current.current.onOpen(target);
      }),
    [],
  );
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [note]);
  const target = note && noticeTarget(view, note);
  if (!note || !target) return null;
  return (
    <Toast role="status" aria-atomic="true" data-outcome={note.outcome}>
      <Icon of={note.outcome === 'done' ? CircleCheck : TriangleAlert} size={18} />
      <Stack $gap="var(--space-1-5)">
        <b>{endText(note)}</b>
        <Row>
          <Button
            $small
            onClick={() => {
              setNote(null);
              onOpen(target);
            }}
          >
            Ansehen
          </Button>
          <Button $small $variant="quiet" aria-label="Schliessen" onClick={() => setNote(null)}>
            <Icon of={X} size={14} />
          </Button>
        </Row>
      </Stack>
    </Toast>
  );
}
