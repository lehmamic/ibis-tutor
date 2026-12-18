import { useCallback, useEffect, useRef, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import { pretty } from '../../../../shared/contracts/dates.ts';
import type {
  SheetFeedbackView,
  SheetItemState,
  SheetNextView,
  WorksheetResultItem,
  WorksheetResultView,
} from '../../../../shared/views/worksheets.ts';
import { onSheetResultRequest } from '../../lib/sheetResultRequest.ts';
import { missingText } from '../../lib/sheetState.ts';
import { goTo, ibis, useKid } from '../../store.tsx';
import {
  Camera,
  CircleCheck,
  CircleHelp,
  CircleX,
  FileText,
  Icon,
  Lightbulb,
  LoaderCircle,
  MessageSquareWarning,
  TriangleAlert,
} from '../Icon.tsx';
import { Modal } from '../Modal.tsx';
import { SchoolWay } from '../SchoolWay.tsx';
import { Button, ErrorText, Muted, Notice, Row, Stack } from '../ui.styled.tsx';
import { ReturnDialog } from './ReturnDialog.tsx';
import { SheetFeedbackDialog } from './SheetFeedbackDialog.tsx';
import { Badge, Items, Photos, Summary, SummaryLines, Verdict } from './worksheets.styled.tsx';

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

function Given({ feedback }: { feedback: SheetFeedbackView[] }) {
  return feedback.map((f) => (
    <Muted $small key={f.id}>
      <Icon of={MessageSquareWarning} size={14} /> Deine Rückmeldung: {f.label}
      {f.text && ` («${f.text}»)`}
    </Muted>
  ));
}

function nextText({ mistakes, step }: SheetNextView): string {
  const first =
    mistakes === 0
      ? 'Alles geschafft, nichts zu wiederholen.'
      : mistakes === 1
        ? 'Die falsche Aufgabe kommt beim Üben wieder dran.'
        : `Die ${mistakes} falschen Aufgaben kommen beim Üben wieder dran.`;
  return step ? `${first} In deinem Plan: «${step.title}» am ${pretty(step.date)}.` : first;
}

function ResultSummary({ result }: { result: WorksheetResultView }) {
  const open = result.unsure.length - result.missing.length;
  return (
    <Summary>
      <strong>
        {result.right} von {result.total} richtig
      </strong>
      <SummaryLines>
        {result.sure.length > 0 && (
          <div>
            <dt>Das sitzt</dt>
            <dd>{result.sure.join(', ')}</dd>
          </div>
        )}
        {result.practise.length > 0 && (
          <div>
            <dt>Das wackelt noch</dt>
            <dd>
              {result.practise.join(', ')}
              {result.blocks.length > 0 && `. Stolperstein: ${result.blocks.join(', ')}`}
            </dd>
          </div>
        )}
        <div>
          <dt>Als Nächstes</dt>
          <dd>{nextText(result.next)}</dd>
        </div>
      </SummaryLines>
      {result.insight === 'pending' && (
        <Muted $small role="status">
          <Icon of={LoaderCircle} size={14} /> Ibis schaut noch, wo es bei den falschen Aufgaben geklemmt hat …
        </Muted>
      )}
      {open > 0 && (
        <Muted $small>
          {open === 1 ? 'Eine Aufgabe ist unklar' : `${open} Aufgaben sind unklar`}: schreib unten, was auf dem Blatt
          steht.
        </Muted>
      )}
    </Summary>
  );
}

function ResultItem({
  sheetId,
  item,
  feedback,
  onChange,
  onFeedback,
}: {
  sheetId: string;
  item: WorksheetResultItem;
  feedback: SheetFeedbackView[];
  onChange: () => void;
  onFeedback: () => void;
}) {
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
          {item.mistake?.text ? ` · ${item.mistake.text}` : ''}
        </Verdict>
        {item.note && (
          <Muted $small>
            <Icon of={Lightbulb} size={14} /> {item.note}
          </Muted>
        )}
        {item.mistake?.step && <span>Hier ging es schief: {item.mistake.step}</span>}
        {item.mistake?.correction && <span>So geht es: {item.mistake.correction}</span>}
        <SchoolWay way={item.schoolWay} />
        <Given feedback={feedback} />
        {open && <Reading sheetId={sheetId} n={item.n} onDone={onChange} />}
        <Row>
          <Button
            type="button"
            $small
            $variant="quiet"
            aria-label={`Passte etwas nicht bei Aufgabe ${item.n}?`}
            onClick={onFeedback}
          >
            <Icon of={MessageSquareWarning} size={16} /> Passte etwas nicht?
          </Button>
        </Row>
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
  const [about, setAbout] = useState<{ n?: number } | null>(null);
  const [thanks, setThanks] = useState('');
  return (
    <Modal title={`Blatt ${result.code} · ${result.title}`} onClose={onClose}>
      <ResultSummary result={result} />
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
          <ResultItem
            key={item.n}
            sheetId={result.id}
            item={item}
            feedback={result.feedback.filter((f) => f.n === item.n)}
            onChange={onChange}
            onFeedback={() => setAbout({ n: item.n })}
          />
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
      <Stack $gap="var(--space-2)">
        <Given feedback={result.feedback.filter((f) => f.n === undefined)} />
        <Row>
          <Button type="button" $small $variant="ghost" onClick={() => setAbout({})}>
            <Icon of={MessageSquareWarning} size={16} /> Rückmeldung zum ganzen Blatt
          </Button>
        </Row>
        <Muted $small role="status">
          {thanks}
        </Muted>
      </Stack>
      {about && (
        <SheetFeedbackDialog
          sheet={result}
          n={about.n}
          onClose={(said) => {
            setAbout(null);
            if (!said) return;
            setThanks(said);
            onChange();
          }}
        />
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
  const wantedId = useRef<string | null>(null);
  const load = useCallback(
    async (sheetId: string) => {
      const r = await ibis.worksheetResult(profile.id, sheetId);
      if (wantedId.current !== sheetId) return;
      if (!failed(r)) return setShown(r);
      wantedId.current = null;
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
        if (!sheetId) return;
        wantedId.current = sheetId;
        void load(sheetId);
      }),
    [inbox, load],
  );
  const shownId = shown?.id;
  useEffect(() => {
    if (shownId) void load(shownId);
  }, [shownId, inbox, load]);
  const close = () => {
    wantedId.current = null;
    setShown(null);
  };
  if (!shown) return null;
  return <SheetResult result={shown} onClose={close} onChange={() => void load(shown.id)} />;
}
