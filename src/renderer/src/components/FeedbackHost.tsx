import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { FeedbackKind, FeedbackSource } from '../../../shared/views/feedback.ts';
import { FeedbackDialog, type FeedbackStart } from '../dialogs/FeedbackDialog.tsx';
import { ibis } from '../store.tsx';
import { Modal } from './Modal.tsx';
import { ErrorText } from './ui.styled.tsx';

export type OpenFeedback = (
  what: { kind: FeedbackKind; title?: string; logKeys?: string[] } | { draftId: string },
) => void;

const FeedbackContext = createContext<OpenFeedback>(() => {});
export const useOpenFeedback = () => useContext(FeedbackContext);

// Why two frames: a menu that was just clicked must be gone before the screenshot is taken.
const nextPaint = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

const sourceId = (source: FeedbackSource) => ('captureId' in source ? source.captureId : source.feedbackId);

const dialogKey = (start: FeedbackStart) =>
  'draft' in start ? `draft:${sourceId(start.draft.source)}` : `${start.kind}:${sourceId(start.preview.source)}`;

type Props = { page: () => string; direct: boolean; onSettings: () => void; children: ReactNode };

export function FeedbackHost({ page, direct, onSettings, children }: Props) {
  const [start, setStart] = useState<FeedbackStart | null>(null);
  const [error, setError] = useState('');
  const opening = useRef(false);
  const settings = useRef(onSettings);
  const pageNow = useRef(page);
  useEffect(() => {
    settings.current = onSettings;
    pageNow.current = page;
  });

  const openNow = useCallback(async (what: Parameters<OpenFeedback>[0]) => {
    if (opening.current) return;
    opening.current = true;
    setError('');
    try {
      if ('draftId' in what) {
        const draft = await ibis.feedbackDraft(what.draftId);
        if (failed(draft)) setError(draft.error);
        else setStart({ draft });
        return;
      }
      await nextPaint();
      const preview = await ibis.prepareFeedback(pageNow.current(), what.logKeys);
      if (failed(preview)) setError(preview.error);
      else setStart({ preview, kind: what.kind, title: what.title });
    } finally {
      opening.current = false;
    }
  }, []);

  const open = useCallback<OpenFeedback>((what) => void openNow(what), [openNow]);

  useEffect(
    () =>
      ibis.onMenu((action) => {
        if (action === 'settings') settings.current();
        if (action === 'feedback:bug') open({ kind: 'bug' });
        if (action === 'feedback:idea') open({ kind: 'idea' });
      }),
    [open],
  );

  return (
    <FeedbackContext.Provider value={open}>
      {children}
      {error && (
        <Modal title="Feedback" onClose={() => setError('')}>
          <ErrorText role="alert">{error}</ErrorText>
        </Modal>
      )}
      {start && <FeedbackDialog key={dialogKey(start)} start={start} direct={direct} onClose={() => setStart(null)} />}
    </FeedbackContext.Provider>
  );
}
