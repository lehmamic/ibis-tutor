import { useCallback, useEffect, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import type { SheetItemState, WorksheetResultItem, WorksheetResultView } from '../../../../shared/views/worksheets.ts';
import { onSheetResultRequest } from '../../lib/sheetResultRequest.ts';
import { missingText } from '../../lib/sheetState.ts';
import { goTo, ibis, useKid } from '../../store.tsx';
import { Camera, CircleCheck, CircleHelp, CircleX, FileText, Icon, Lightbulb, TriangleAlert } from '../Icon.tsx';
import { Modal } from '../Modal.tsx';
import { Button, ErrorText, Muted, Notice, Row, Stack } from '../ui.styled.tsx';
import { ReturnDialog } from './ReturnDialog.tsx';
import { Badge, Items, Photos, Summary, Verdict } from './worksheets.styled.tsx';

const VERDICT: Record<SheetItemState, { icon: typeof CircleCheck; text: string }> = {
  right: { icon: CircleCheck, text: 'richtig' },
  wrong: { icon: CircleX, text: 'falsch' },
  unsure: { icon: CircleHelp, text: 'unklar' },
  missing: { icon: Camera, text: 'fehlt auf dem Foto' },
};

function Reading({ sheetId, n, onDone }: { sheetId: string; n: number; onDone: () => void }) {
  const { profile, reload } = useKid();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const check = async () => {
    const r = await ibis.correctWorksheetReading(profile.id, sheetId, n, text);
    if (failed(r)) return setError(r.error);
    void reload();
    onDone();
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void check();
      }}
    >
      <Row>
        <input
          aria-label={`Was steht bei Aufgabe ${n} auf deinem Blatt?`}
          placeholder="Was steht auf deinem Blatt?"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" $small $variant="ghost" disabled={!text.trim()}>
          Prüfen
        </Button>
      </Row>
      {error && (
        <ErrorText role="alert">
          <Icon of={TriangleAlert} size={14} /> {error}
        </ErrorText>
      )}
    </form>
  );
}

function ResultItem({ sheetId, item, onChange }: { sheetId: string; item: WorksheetResultItem; onChange: () => void }) {
  const verdict = VERDICT[item.state];
  const open = item.state === 'unsure' || item.state === 'missing';
  return (
    <li>
      <Badge $state={item.state} aria-hidden="true">
        {item.n}
      </Badge>
      <div>
        <b>
          Aufgabe {item.n}: {item.question}
        </b>
        {item.read && <span>Du hast geschrieben: «{item.read}»</span>}
        {item.solution && item.state !== 'right' && <span>Richtig wäre: «{item.solution}»</span>}
        <Verdict $state={item.state}>
          <Icon of={verdict.icon} size={16} /> {verdict.text}
          {item.tag ? ` · ${item.tag}` : ''}
        </Verdict>
        {item.note && (
          <Muted $small>
            <Icon of={Lightbulb} size={14} /> {item.note}
          </Muted>
        )}
        {item.step && <Muted $small>Ibis hat gesehen: {item.step}</Muted>}
        {open && <Reading sheetId={sheetId} n={item.n} onDone={onChange} />}
      </div>
    </li>
  );
}

function SheetResult({
  result,
  onClose,
  onChange,
}: {
  result: WorksheetResultView;
  onClose: () => void;
  onChange: () => void;
}) {
  const { profile } = useKid();
  const [adding, setAdding] = useState(false);
  const open = result.unsure.length - result.missing.length;
  return (
    <Modal title={`Blatt ${result.code} · ${result.title}`} onClose={onClose}>
      <Summary>
        <strong>
          {result.right} von {result.total} richtig
        </strong>
        {result.sure.length > 0 && <span>Sicher bei: {result.sure.join(', ')}</span>}
        {result.practise.length > 0 && <span>Noch üben: {result.practise.join(', ')}</span>}
        {open > 0 && (
          <Muted $small>
            {open === 1 ? 'Eine Aufgabe ist unklar' : `${open} Aufgaben sind unklar`}: schreib unten, was auf dem Blatt
            steht.
          </Muted>
        )}
      </Summary>
      {result.missing.length > 0 && (
        <Notice $tone="warm">
          <Icon of={Camera} size={16} />
          <Stack $gap="var(--space-2)">
            <span>{missingText(result.missing)} Vielleicht fehlt eine Seite?</span>
            {result.canAddPhotos && (
              <Button $small $variant="ghost" onClick={() => setAdding(true)}>
                <Icon of={Camera} size={16} /> Foto nachreichen
              </Button>
            )}
          </Stack>
        </Notice>
      )}
      <Items aria-label="Aufgaben">
        {result.items.map((item) => (
          <ResultItem key={item.n} sheetId={result.id} item={item} onChange={onChange} />
        ))}
      </Items>
      {result.photos.length > 0 && (
        <Stack $gap="var(--space-2)">
          <b>Deine Fotos</b>
          <Photos>
            {result.photos.map((p) => (
              <button
                key={p.page}
                type="button"
                aria-label={`Foto Seite ${p.page} öffnen`}
                onClick={() => void ibis.openWorksheet(profile.id, result.id, { part: 'scan', page: p.page })}
              >
                {p.picture ? (
                  <img src={p.picture} alt={`Foto Seite ${p.page}`} />
                ) : (
                  <span>
                    <Icon of={FileText} /> Seite {p.page}
                  </span>
                )}
              </button>
            ))}
          </Photos>
        </Stack>
      )}
      {adding && (
        <ReturnDialog
          sheet={result}
          adding
          onClose={(sent) => {
            setAdding(false);
            if (sent) onClose();
          }}
        />
      )}
    </Modal>
  );
}

export function SheetResultHost() {
  const { profile, inbox, worksheets } = useKid();
  const [shown, setShown] = useState<WorksheetResultView | null>(null);
  const load = useCallback(
    async (sheetId: string) => {
      const r = await ibis.worksheetResult(profile.id, sheetId);
      if (!failed(r)) return setShown(r);
      setShown(null);
      const sheet = worksheets.find((w) => w.id === sheetId);
      if (sheet)
        goTo(sheet.currentTopicId ? `subjects/${sheet.subject}/${sheet.currentTopicId}` : `subjects/${sheet.subject}`);
    },
    [profile.id, worksheets],
  );
  useEffect(
    () =>
      onSheetResultRequest((request) => {
        const sheetId = 'sheetId' in request ? request.sheetId : inbox.find((j) => j.id === request.jobId)?.worksheetId;
        if (sheetId) void load(sheetId);
      }),
    [inbox, load],
  );
  if (!shown) return null;
  return <SheetResult result={shown} onClose={() => setShown(null)} onChange={() => void load(shown.id)} />;
}
