import { type FormEvent, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import type { WorksheetResultView } from '../../../../shared/views/worksheets.ts';
import type { SheetFeedbackReason } from '../../../../shared/views/workspace.ts';
import { ibis, useKid } from '../../store.tsx';
import { Camera, Icon, Send, TriangleAlert } from '../Icon.tsx';
import { Modal } from '../Modal.tsx';
import { Select } from '../Select.tsx';
import { Button, ButtonLabel, ErrorText, Field, Muted, Row, Stack } from '../ui.styled.tsx';
import { PickerInput, PickerLabel, Reason, Reasons } from './worksheets.styled.tsx';

const TEXT_LENGTH = 300;
const NO_FIGURE = '';

const textLabel = (reason: SheetFeedbackReason | undefined) =>
  reason === 'otherWay' ? 'Wie macht ihr es in der Schule?' : 'Was genau? (freiwillig)';

export function SheetFeedbackDialog({
  sheet,
  n,
  onClose,
}: {
  sheet: WorksheetResultView;
  n?: number;
  onClose: (thanks?: string) => void;
}) {
  const { profile, reload } = useKid();
  const [reason, setReason] = useState<SheetFeedbackReason>();
  const [text, setText] = useState('');
  const [figure, setFigure] = useState(NO_FIGURE);
  const [photo, setPhoto] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const figures = sheet.items.filter((i) => i.figure);
  const asksFigure = n === undefined && reason === 'looksDifferent' && figures.length > 0;
  const task = n ?? (asksFigure && figure ? Number(figure) : undefined);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason) return setError('Wähl zuerst aus, was nicht gepasst hat.');
    setBusy(true);
    const r = await ibis.giveSheetFeedback(profile.id, sheet.id, {
      ...(task === undefined ? {} : { n: task }),
      reason,
      text,
      ...(photo ? { photo: [{ name: photo.name, bytes: await photo.arrayBuffer() }] } : {}),
    });
    setBusy(false);
    if (failed(r)) return setError(r.error);
    void reload();
    onClose(r.revising ? 'Danke! Ibis überarbeitet die Darstellung.' : 'Danke! Ibis merkt es sich.');
  };

  return (
    <Modal
      title={n === undefined ? `Rückmeldung zu Blatt ${sheet.code}` : `Rückmeldung zu Aufgabe ${n}`}
      onClose={() => onClose()}
    >
      <form onSubmit={(e) => void send(e)}>
        <Stack>
          <Reasons>
            <legend>Was hat nicht gepasst?</legend>
            {sheet.feedbackChoices.map((c) => (
              <Reason key={c.reason}>
                <input
                  type="radio"
                  name="reason"
                  checked={reason === c.reason}
                  onChange={() => {
                    setReason(c.reason);
                    setError('');
                  }}
                />
                <span>{c.label}</span>
              </Reason>
            ))}
          </Reasons>
          {asksFigure && (
            <Field>
              Welche Abbildung?
              <Select
                value={figure}
                onChange={setFigure}
                options={[
                  { value: NO_FIGURE, label: 'Das ganze Blatt' },
                  ...figures.map((i) => ({ value: String(i.n), label: `Aufgabe ${i.n}: ${i.question}` })),
                ]}
              />
            </Field>
          )}
          <Field>
            {textLabel(reason)}
            <textarea
              rows={3}
              maxLength={TEXT_LENGTH}
              required={reason === 'otherWay'}
              placeholder={reason === 'otherWay' ? 'z. B. Wir zeigen es immer am Zahlenstrahl.' : undefined}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          <PickerLabel>
            <ButtonLabel $small $variant="ghost">
              <Icon of={Camera} size={16} /> {photo ? photo.name : 'Foto aus dem Heft (freiwillig)'}
            </ButtonLabel>
            <PickerInput type="file" accept="image/*,.heic" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </PickerLabel>
          <Muted $small>Deine Rückmeldung findest du später beim Thema. Dort kannst du sie ändern oder löschen.</Muted>
          {error && (
            <ErrorText role="alert">
              <Icon of={TriangleAlert} size={14} /> {error}
            </ErrorText>
          )}
          <Row>
            <Button type="submit" disabled={busy}>
              <Icon of={Send} size={18} /> {busy ? 'Wird gesendet …' : 'Senden'}
            </Button>
            <Button type="button" $variant="ghost" onClick={() => onClose()}>
              Abbrechen
            </Button>
          </Row>
        </Stack>
      </form>
    </Modal>
  );
}
