import { useEffect, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import type { TemplateView } from '../../../../shared/views/material.ts';
import { ibis } from '../../store.tsx';
import { Camera, Icon, MessageSquareWarning, TriangleAlert } from '../Icon.tsx';
import { Button, ButtonLabel, Muted, Row } from '../ui.styled.tsx';
import { Crop, Pair, Report } from './FigureFeedback.styled.tsx';
import { Representation } from './Representation.tsx';

export function OriginalCrop({ kidId, taskId }: { kidId: string; taskId: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    void ibis.taskOriginal(kidId, taskId).then((r) => {
      if (!gone) setSrc(failed(r) ? null : r);
    });
    return () => {
      gone = true;
    };
  }, [kidId, taskId]);
  if (!src) return null;
  return <OriginalImage src={src} />;
}

export function OriginalImage({ src }: { src: string }) {
  return (
    <Crop>
      <img src={src} alt="Die Übung, wie sie im Heft steht" />
      <figcaption>aus dem Heft</figcaption>
    </Crop>
  );
}

export function TracedNote() {
  return <Muted $small>nachgezeichnet</Muted>;
}

export function MismatchButton({ kidId, taskId, by }: { kidId: string; taskId: string; by: 'kid' | 'parents' }) {
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState('');

  async function send() {
    setState('busy');
    const upload = photo ? [{ name: photo.name, bytes: await photo.arrayBuffer() }] : undefined;
    const r = await ibis.reportMismatch(kidId, taskId, by, upload);
    if (failed(r)) {
      setError(r.error);
      setState('idle');
      return;
    }
    setError('');
    setState('sent');
  }

  if (state === 'sent') return <Muted $small>Danke! Ibis schaut sich die Darstellung nochmals an.</Muted>;
  if (!open)
    return (
      <Row>
        <Button type="button" $small $variant="quiet" onClick={() => setOpen(true)}>
          <Icon of={MessageSquareWarning} size={16} /> Sieht anders aus als in der Schule
        </Button>
      </Row>
    );
  return (
    <Report>
      <Muted $small>Wenn du willst, schick ein Foto mit, wie es in der Schule aussieht.</Muted>
      <Row>
        <label>
          <ButtonLabel $small $variant="ghost">
            <Icon of={Camera} size={16} /> {photo ? photo.name : 'Foto dazu (freiwillig)'}
          </ButtonLabel>
          <input type="file" accept="image/*,.heic" hidden onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
        </label>
        <Button type="button" $small disabled={state === 'busy'} onClick={() => void send()}>
          Senden
        </Button>
        <Button type="button" $small $variant="quiet" onClick={() => setOpen(false)}>
          Abbrechen
        </Button>
      </Row>
      {error && (
        <Muted $small role="alert">
          <Icon of={TriangleAlert} size={14} /> {error}
        </Muted>
      )}
    </Report>
  );
}

export function TemplatePair({ template }: { template: TemplateView }) {
  return (
    <Report>
      <Muted $small>
        Neue Darstellung «{template.name}» (Version {template.version}): links das Original, rechts die Nachbildung.
      </Muted>
      <Pair>
        {template.original ? (
          <OriginalImage src={template.original} />
        ) : (
          <Muted $small>Kein Original-Ausschnitt.</Muted>
        )}
        {template.replica ? (
          <Representation scene={template.replica} locked />
        ) : (
          <Muted $small>Keine Nachbildung.</Muted>
        )}
      </Pair>
    </Report>
  );
}
