import { useCallback, useEffect, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import type { FeedbackDraftItem, FeedbackKind } from '../../../../shared/views/feedback.ts';
import { useOpenFeedback } from '../../components/FeedbackHost.tsx';
import { ChevronRight, Icon, MessageSquareWarning } from '../../components/Icon.tsx';
import { Button, Muted, Pill, Row, Sheet, Spread, Stack } from '../../components/ui.styled.tsx';
import { ibis } from '../../store.tsx';

const KIND_LABELS: Record<FeedbackKind, string> = { bug: 'Fehler', idea: 'Wunsch', question: 'Frage' };

export function useFeedbackDrafts(): FeedbackDraftItem[] {
  const [drafts, setDrafts] = useState<FeedbackDraftItem[]>([]);
  const load = useCallback(async () => {
    const list = await ibis.feedbackDrafts();
    setDrafts(failed(list) ? [] : list);
  }, []);
  useEffect(() => {
    void load();
    return ibis.onNews((what) => {
      if (what === 'feedback') void load();
    });
  }, [load]);
  return drafts;
}

export function FeedbackDrafts() {
  const drafts = useFeedbackDrafts();
  const openFeedback = useOpenFeedback();
  if (!drafts.length) return null;
  return (
    <Sheet>
      <Stack $gap="var(--space-2-5)">
        <Row>
          <Icon of={MessageSquareWarning} />
          <h2>Feedback</h2>
        </Row>
        <Muted $small>
          Das Kind möchte etwas an der App melden. Lies es, ändere es wenn nötig und öffne es dann auf GitHub. Das Issue
          ist öffentlich.
        </Muted>
        {drafts.map((d) => (
          <Spread key={d.id}>
            <span>
              <Pill $tone={d.kind === 'bug' ? 'warn' : undefined}>{KIND_LABELS[d.kind]}</Pill> <b>{d.title}</b>{' '}
              <small>{new Date(d.createdAt).toLocaleDateString('de-CH')}</small>
            </span>
            <Button $variant="ghost" $small onClick={() => openFeedback({ draftId: d.id })}>
              Ansehen <Icon of={ChevronRight} size={16} />
            </Button>
          </Spread>
        ))}
      </Stack>
    </Sheet>
  );
}
