import { useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { MATERIAL_ACCEPT, MAX_MATERIAL_TEXT, MIN_MATERIAL_TEXT } from '../../../shared/contracts/material.ts';
import { HomeworkUpload } from '../components/HomeworkUpload.tsx';
import { Icon, Layers, Link, Upload, X } from '../components/Icon.tsx';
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
  const { profile, subjects, topicOf, inbox: allJobs, reload } = useKid();
  const adults = useAdults();
  const inbox = allJobs.filter((j) => j.kind !== 'worksheet-check');
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [link, setLink] = useState('');

  const where = uploadPlace(subjects, topicOf, subjectId, topicId);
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
      // Why: an empty answer keeps a warning about files dropped meanwhile
      if (r.error) setError(r.error);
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

  async function sendLink() {
    if (!context) return;
    const r = await ibis.addMaterialLink(profile.id, link, context);
    if (failed(r)) return setError(r.error);
    setError('');
    setLink('');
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
                maxLength={MAX_MATERIAL_TEXT}
                placeholder="z.B. Dezimalzahlen: Stellenwerte bis Tausendstel, Beispiel 3.456 = 3 E + 4 z + 5 h + 6 t"
              />
            </Field>
            <Row>
              <Button type="submit" $small disabled={text.trim().length < MIN_MATERIAL_TEXT}>
                An Ibis schicken
              </Button>
            </Row>
          </Stack>
        </form>
        {subject && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendLink();
            }}
          >
            <Stack $gap="8px">
              <Field>
                Adresse einer Webseite hinzufügen (nur Eltern)
                <input
                  type="url"
                  inputMode="url"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://…"
                />
              </Field>
              <Muted $small>Ibis prüft die Seite. Sie wartet danach im Eingang auf die Freigabe.</Muted>
              <Row>
                <Button type="submit" $small $variant="ghost" disabled={!link.trim().startsWith('https://')}>
                  <Icon of={Link} size={16} /> Seite vorschlagen
                </Button>
              </Row>
            </Stack>
          </form>
        )}
        {error && <ErrorText role="alert">{error}</ErrorText>}
      </Sheet>

      <HomeworkUpload context={context} />

      <Sheet>
        <h2>Eingang</h2>
        <Muted $small>
          {adults
            ? 'Was Ibis erstellt, kommt hierher und ist gleich zum Üben bereit.'
            : 'Was Ibis erstellt, kommt zuerst hierher. Erst wenn Papa oder Mama es freigibt, kannst du damit üben.'}
        </Muted>
        <InboxList jobs={inbox} empty="Noch leer." />
      </Sheet>
    </Stack>
  );
}
