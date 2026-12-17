import { useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import type { WorksheetListItem } from '../../../../shared/views/worksheets.ts';
import { ibis, useKid } from '../../store.tsx';
import { Icon, Trash2, TriangleAlert } from '../Icon.tsx';
import { Modal } from '../Modal.tsx';
import { Button, ErrorText, Row } from '../ui.styled.tsx';
import { DangerButton } from './worksheets.styled.tsx';

export function RemoveSheetDialog({ sheet, onClose }: { sheet: WorksheetListItem; onClose: () => void }) {
  const { profile, reload } = useKid();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    const r = await ibis.removeWorksheet(profile.id, sheet.id);
    setBusy(false);
    if (failed(r)) return setError(r.error);
    void reload();
    onClose();
  };
  return (
    <Modal title={`Blatt ${sheet.code} entfernen?`} onClose={onClose}>
      <p>
        {sheet.status === 'checked'
          ? 'Das Blatt, seine PDFs und deine Fotos werden gelöscht. Was du gelernt hast, bleibt: Sterne, Übung und Lernstand.'
          : 'Das Blatt und seine PDFs werden gelöscht.'}
      </p>
      {error && (
        <ErrorText role="alert">
          <Icon of={TriangleAlert} size={14} /> {error}
        </ErrorText>
      )}
      <Row>
        <Button type="button" $variant="ghost" onClick={onClose}>
          Abbrechen
        </Button>
        <DangerButton type="button" disabled={busy} onClick={() => void remove()}>
          <Icon of={Trash2} size={18} /> Entfernen
        </DangerButton>
      </Row>
    </Modal>
  );
}
