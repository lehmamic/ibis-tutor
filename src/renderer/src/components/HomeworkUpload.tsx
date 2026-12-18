import { useRef, useState } from 'react';

import type { MaterialContext } from '../../../shared/contracts/inputs.ts';
import { MATERIAL_ACCEPT, MAX_HOMEWORK_ASK } from '../../../shared/contracts/material.ts';
import { uploadFiles } from '../lib/uploadMaterial.ts';
import { useKid } from '../store.tsx';
import { Icon, ImageUp } from './Icon.tsx';
import { Button, ErrorText, Field, Muted, Row, Sheet, Stack } from './ui.styled.tsx';

export function HomeworkUpload({ context }: { context?: MaterialContext }) {
  const { profile, reload } = useKid();
  const picker = useRef<HTMLInputElement>(null);
  const [ask, setAsk] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function upload(files: File[]) {
    if (!files.length) return;
    setError('');
    setBusy(true);
    try {
      const sent = await uploadFiles(profile.id, files, context, { ask });
      if (sent.error) setError(sent.error);
      if (sent.sent.length) setAsk('');
    } finally {
      setBusy(false);
      void reload();
    }
  }

  return (
    <Sheet>
      <h2>Hausaufgabe zeigen</h2>
      <Stack $gap="var(--space-3)">
        <Muted $small>
          Du kommst bei einer Mathe-Hausaufgabe nicht weiter? Mach ein Foto davon. Ibis hilft dir beim nächsten Schritt.
          Lösen tust du sie selbst.
        </Muted>
        <Field>
          Wo kommst du nicht weiter?
          <textarea
            rows={2}
            value={ask}
            onChange={(e) => setAsk(e.target.value)}
            maxLength={MAX_HOMEWORK_ASK}
            placeholder="z.B. Bei Nummer 3 weiss ich nicht, wie ich anfangen soll."
          />
        </Field>
        <Row>
          <Button type="button" disabled={busy} aria-busy={busy} onClick={() => picker.current?.click()}>
            <Icon of={ImageUp} size={18} /> {busy ? 'Wird hochgeladen …' : 'Foto wählen und zeigen'}
          </Button>
          <input
            ref={picker}
            type="file"
            accept={MATERIAL_ACCEPT}
            multiple
            hidden
            onChange={(e) => {
              void upload(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
        </Row>
        {error && <ErrorText role="alert">{error}</ErrorText>}
      </Stack>
    </Sheet>
  );
}
