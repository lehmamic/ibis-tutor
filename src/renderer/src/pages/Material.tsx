// Material.tsx – Upload photos or PDFs, or type topics and examples. Claude reads them in the background,
// finds subject and topics itself (you can correct them) and makes words and exercises.
// Files uploaded together are one material (e.g. the pages of a chapter): Ibis reads them together, and they are
// approved and sorted into a subject and topic once.
// Opened from a subject or topic page (#material/<subject>/<topic>), the upload goes there: Ibis keeps it.
// Everything first goes to the inbox. Only after a parent approves it, it shows up for practising (adults: right away).
import { useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { MATERIAL_ACCEPT } from '../../../shared/contracts/material.ts';
import { Icon, Layers, Upload, X } from '../components/Icon.tsx';
import { InboxList } from '../components/InboxList.tsx';
import {
  Button,
  ButtonLabel,
  Dot,
  ErrorText,
  Field,
  Muted,
  Notice,
  Row,
  Sheet,
  Stack,
} from '../components/ui.styled.tsx';
import { uploadFiles } from '../lib/uploadMaterial.ts';
import { uploadPlace } from '../lib/uploadPlace.ts';
import { goTo, ibis, useAdults, useKid } from '../store.tsx';
import { DropZone } from './pages.styled.tsx';

export function Material({ subjectId, topicId }: { subjectId?: string; topicId?: string }) {
  const { profile, subjects, allTopics, inbox: allJobs, reload } = useKid();
  const adults = useAdults();
  const inbox = allJobs.filter((j) => j.kind !== 'worksheet-check'); // returned worksheets are shown with the plan
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState('');

  // Where the upload goes: the subject (and topic) of the page it came from, if they are still there.
  const where = uploadPlace(subjects, allTopics, subjectId, topicId);
  const subject = where?.subject,
    place = where?.topic,
    context = where?.context;

  async function upload(list: FileList | File[]) {
    const files = Array.from(list);
    if (!files.length) return;
    if (busy) return setError('Warte, bis das Hochladen fertig ist, dann lade die weiteren Dateien hoch.');
    setError('');
    setBusy(true);
    try {
      const r = await uploadFiles(profile.id, files, context);
      if (r.error) setError(r.error); // an empty answer keeps a warning about files dropped meanwhile
    } finally {
      setBusy(false);
      void reload();
    }
  }

  async function sendText() {
    const r = await ibis.addMaterialText(profile.id, text, context);
    if (failed(r)) return setError(r.error);
    setError('');
    setText('');
    void reload();
  }

  return (
    <Stack>
      {subject && (
        <a href={'#subjects/' + subject.id + (place ? '/' + place.id : '')}>← {place?.name ?? subject.name}</a>
      )}
      <h1>Material</h1>
      <Sheet>
        {subject && (
          <Notice>
            <Icon of={Layers} />
            <span>
              Kommt zu <Dot $color={subject.color} />
              <b>
                {subject.name}
                {place ? ' › ' + place.name : ''}
              </b>
              . Ibis ordnet es nicht selbst ein.
            </span>
            <Button type="button" $small $variant="quiet" onClick={() => goTo('material')}>
              <Icon of={X} size={16} /> Ibis soll es einordnen
            </Button>
          </Notice>
        )}
        <DropZone
          $over={over}
          aria-busy={busy}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void upload(e.dataTransfer.files);
          }}
        >
          <Icon of={Upload} size={36} />
          <h3>{busy ? 'Wird hochgeladen …' : 'Fotos oder PDF hierher ziehen'}</h3>
          <Muted $small>
            Lehrmittelseiten, Wörterlisten, ausgefüllte Arbeitsblätter. Was du zusammen hochlädst, ist ein Material:
            Ibis liest alle Seiten zusammen{subject ? '' : ', erkennt Fach und Thema selbst'} und macht Wörter und
            Übungen daraus.
          </Muted>
          <ButtonLabel>Dateien wählen</ButtonLabel>
          <input
            type="file"
            accept={MATERIAL_ACCEPT}
            multiple
            hidden
            disabled={busy}
            onChange={(e) => {
              if (e.target.files) void upload(e.target.files);
              e.target.value = '';
            }}
          />
        </DropZone>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendText();
          }}
        >
          <Stack $gap="8px">
            <Field>
              Oder schreib auf, was du lernen musst
              <textarea
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={4000}
                placeholder="z.B. Dezimalzahlen: Stellenwerte bis Tausendstel, Beispiel 3.456 = 3 E + 4 z + 5 h + 6 t"
              />
            </Field>
            <Row>
              <Button type="submit" $small disabled={text.trim().length < 10}>
                An Ibis schicken
              </Button>
            </Row>
          </Stack>
        </form>
        {error && <ErrorText role="alert">{error}</ErrorText>}
      </Sheet>

      <Sheet>
        <h2>Eingang</h2>
        <Muted $small>
          {adults
            ? 'Was Claude erstellt, kommt hierher und ist gleich zum Üben bereit.'
            : 'Was Claude erstellt, kommt zuerst hierher. Erst wenn Papa oder Mama es freigibt, kannst du damit üben.'}
        </Muted>
        <InboxList jobs={inbox} empty="Noch leer." />
      </Sheet>
    </Stack>
  );
}
