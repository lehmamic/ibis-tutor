import { useState } from 'react';

import type { WorksheetListItem } from '../../../../shared/views/worksheets.ts';
import { openSheetResult } from '../../lib/sheetResultRequest.ts';
import { missingText, SHEET_STEPS, sheetState, stateLabel, stepIndex } from '../../lib/sheetState.ts';
import { ibis, useKid } from '../../store.tsx';
import { Camera, ClipboardCheck, Eye, FileText, Icon, ImageUp, Printer, ScrollText, Trash2 } from '../Icon.tsx';
import { JobProgress } from '../JobProgress.tsx';
import { Menu, type MenuItem } from '../Menu.tsx';
import { Button, Muted, Notice, Pill } from '../ui.styled.tsx';
import { RemoveSheetDialog } from './RemoveSheetDialog.tsx';
import { ReturnDialog } from './ReturnDialog.tsx';
import { Actions, Card, CardHead, Code, Stepper } from './worksheets.styled.tsx';

export function SheetCard({ sheet }: { sheet: WorksheetListItem }) {
  const { profile, inbox, reload } = useKid();
  const [dialog, setDialog] = useState<'' | 'return' | 'add' | 'remove'>('');
  const state = sheetState(sheet);
  const at = stepIndex(state);
  const job = inbox.find((j) => j.worksheetId === sheet.id && j.status === 'running');
  const open = (part: 'sheet' | 'solutions') => async () => {
    await ibis.openWorksheet(profile.id, sheet.id, { part });
    if (part === 'sheet') void reload();
  };
  const result = () => openSheetResult({ sheetId: sheet.id });
  const items: MenuItem[] = [
    { label: state === 'created' ? 'Drucken' : 'Nochmals drucken', icon: Printer, onSelect: open('sheet') },
    { label: 'Lösungsblatt drucken', icon: ScrollText, onSelect: open('solutions') },
    ...(state === 'checked' && sheet.missing.length
      ? [{ label: 'Fotos nachreichen', icon: ImageUp, onSelect: () => setDialog('add') }]
      : []),
    ...(state === 'reading' ? [] : [{ label: 'Entfernen', icon: Trash2, onSelect: () => setDialog('remove') }]),
  ];
  return (
    <Card id={'sheet-' + sheet.id} data-focus={sheet.id}>
      <CardHead>
        <Icon of={sheet.test ? ClipboardCheck : FileText} />
        <div>
          <b>{sheet.title}</b>
          <Muted $small>
            <Code>{sheet.code}</Code> · {new Date(sheet.created).toLocaleDateString('de-CH')}
            {sheet.test ? ' · Probeprüfung' : ''}
          </Muted>
        </div>
        <Menu label={`Mehr zu Blatt ${sheet.code}`} items={items} />
      </CardHead>
      <Stepper aria-label={`Stand: ${stateLabel(state)}`}>
        {SHEET_STEPS.map((step, i) => (
          <li key={step.state} data-state={i < at ? 'done' : i === at ? 'current' : 'next'}>
            <i />
            <span>{step.label}</span>
          </li>
        ))}
      </Stepper>
      {state === 'reading' &&
        (job?.progress ? (
          <JobProgress job={job} progress={job.progress} />
        ) : (
          <Muted $small role="status">
            Ibis liest dein Blatt …
          </Muted>
        ))}
      {state === 'checked' && sheet.missing.length > 0 && (
        <Notice $tone="warm">
          <Icon of={Camera} size={16} />
          <span>{missingText(sheet.missing)} Reich ein Foto nach oder schreib die Antworten im Ergebnis ein.</span>
        </Notice>
      )}
      <Actions>
        {state === 'checked' && sheet.score && (
          <Pill $tone={sheet.score.right === sheet.score.total ? 'good' : undefined}>
            {sheet.score.right} von {sheet.score.total} richtig
          </Pill>
        )}
        {state === 'created' && (
          <Button $small onClick={open('sheet')}>
            <Icon of={Printer} size={16} /> Drucken
          </Button>
        )}
        {(state === 'created' || state === 'printed') && (
          <Button $small $variant={state === 'created' ? 'ghost' : undefined} onClick={() => setDialog('return')}>
            <Icon of={Camera} size={16} /> Zurückgeben
          </Button>
        )}
        {state === 'checked' && (
          <Button $small onClick={result}>
            <Icon of={Eye} size={16} /> Ergebnis ansehen
          </Button>
        )}
      </Actions>
      {(dialog === 'return' || dialog === 'add') && (
        <ReturnDialog sheet={sheet} adding={dialog === 'add'} onClose={() => setDialog('')} />
      )}
      {dialog === 'remove' && <RemoveSheetDialog sheet={sheet} onClose={() => setDialog('')} />}
    </Card>
  );
}
