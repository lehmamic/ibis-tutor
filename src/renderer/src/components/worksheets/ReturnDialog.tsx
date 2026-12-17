import { type DragEvent, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import { ibis, useKid } from '../../store.tsx';
import { ArrowDown, ArrowUp, Camera, Icon, Send, TriangleAlert, X } from '../Icon.tsx';
import { IconButton } from '../Menu.tsx';
import { Modal } from '../Modal.tsx';
import { Button, ErrorText, Muted, Spread } from '../ui.styled.tsx';
import { Drop, Pages, PickerInput } from './worksheets.styled.tsx';

export const SHEET_PHOTOS = 4;
const ACCEPT = 'image/*,.pdf,.heic';
const FILE = /\.(jpe?g|png|heic|heif|webp|pdf)$/i;

const moved = <T,>(list: readonly T[], from: number, to: number): T[] => {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

export function ReturnDialog({
  sheet,
  adding = false,
  onClose,
}: {
  sheet: { id: string; code: string };
  adding?: boolean;
  onClose: (sent: boolean) => void;
}) {
  const { profile, reload } = useKid();
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const add = (picked: readonly File[]) => {
    const usable = picked.filter((f) => FILE.test(f.name));
    setError(usable.length < picked.length ? 'Nur Fotos (JPG, PNG, HEIC) oder PDF.' : '');
    setFiles((now) => {
      const all = [...now, ...usable];
      if (all.length > SHEET_PHOTOS) setError(`Höchstens ${SHEET_PHOTOS} Fotos, eins pro Seite.`);
      return all.slice(0, SHEET_PHOTOS);
    });
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    add([...e.dataTransfer.files]);
  };
  const send = async () => {
    setBusy(true);
    const photos = await Promise.all(files.map(async (f) => ({ name: f.name, bytes: await f.arrayBuffer() })));
    const r = adding
      ? await ibis.addWorksheetPhotos(profile.id, sheet.id, photos)
      : await ibis.returnWorksheet(profile.id, sheet.id, photos);
    setBusy(false);
    if (failed(r)) return setError(r.error);
    void reload();
    onClose(true);
  };
  const title = adding ? `Fotos nachreichen · Blatt ${sheet.code}` : `Blatt ${sheet.code} zurückgeben`;
  return (
    <Modal title={title} onClose={() => onClose(false)}>
      <Muted $small>
        {adding
          ? 'Fotografiere die Seite mit den fehlenden Aufgaben. Ibis liest nur diese Aufgaben.'
          : 'Fotografiere jede Seite. Die Reihenfolge hier ist die Reihenfolge der Seiten.'}
      </Muted>
      <Drop
        $over={over}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <Icon of={Camera} size={28} />
        <b>Fotos hierher ziehen oder auswählen</b>
        <Muted $small>JPG, PNG, HEIC oder PDF</Muted>
        <PickerInput
          type="file"
          accept={ACCEPT}
          multiple
          onChange={(e) => {
            add([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
      </Drop>
      {files.length > 0 && (
        <Pages aria-label="Seiten">
          {files.map((f, i) => (
            <li key={f.name + i}>
              <b>Seite {i + 1}</b>
              <span>{f.name}</span>
              <IconButton
                type="button"
                disabled={i === 0}
                aria-label={`Seite ${i + 1} nach oben`}
                onClick={() => setFiles(moved(files, i, i - 1))}
              >
                <Icon of={ArrowUp} size={16} />
              </IconButton>
              <IconButton
                type="button"
                disabled={i === files.length - 1}
                aria-label={`Seite ${i + 1} nach unten`}
                onClick={() => setFiles(moved(files, i, i + 1))}
              >
                <Icon of={ArrowDown} size={16} />
              </IconButton>
              <IconButton
                type="button"
                aria-label={`Seite ${i + 1} entfernen`}
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
              >
                <Icon of={X} size={16} />
              </IconButton>
            </li>
          ))}
        </Pages>
      )}
      {error && (
        <ErrorText role="alert">
          <Icon of={TriangleAlert} size={14} /> {error}
        </ErrorText>
      )}
      <Spread>
        <Muted $small>
          {files.length} von {SHEET_PHOTOS} Seiten
        </Muted>
        <Button type="button" disabled={!files.length || busy} onClick={() => void send()}>
          <Icon of={Send} size={18} /> {busy ? 'Wird gesendet …' : adding ? 'Nachreichen' : 'Zurückgeben'}
        </Button>
      </Spread>
    </Modal>
  );
}
