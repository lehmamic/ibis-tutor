import { useEffect, useState } from 'react';

import type { JobEndNoteView } from '../../../shared/views/material.ts';
import { endText } from '../lib/jobTexts.ts';
import { ibis } from '../store.tsx';
import { CircleCheck, Icon, TriangleAlert, X } from './Icon.tsx';
import { Toast } from './JobEndNotice.styled.tsx';
import { Button, Row, Stack } from './ui.styled.tsx';

// Why longer than a plain toast: it carries a button, and the kid may look away while the job ends.
const SHOW_MS = 12_000;

export function JobEndNotice({ onOpen }: { onOpen: (note: JobEndNoteView) => void }) {
  const [note, setNote] = useState<JobEndNoteView | null>(null);
  useEffect(() => ibis.onJobEnded(setNote), []);
  useEffect(() => ibis.onJobOpen(onOpen), [onOpen]);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [note]);
  if (!note) return null;
  return (
    <Toast role="status" aria-atomic="true" data-outcome={note.outcome}>
      <Icon of={note.outcome === 'done' ? CircleCheck : TriangleAlert} size={18} />
      <Stack $gap="var(--space-1-5)">
        <span>
          <b>{endText(note)}</b>
          <small>{note.title}</small>
        </span>
        <Row>
          <Button
            $small
            onClick={() => {
              setNote(null);
              onOpen(note);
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
