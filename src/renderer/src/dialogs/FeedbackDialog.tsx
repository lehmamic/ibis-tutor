import { useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type {
  FeedbackDraftView,
  FeedbackKind,
  FeedbackPreview,
  SentFeedback,
  TechDetail,
  TechDetailKey,
} from '../../../shared/views/feedback.ts';
import { Fold } from '../components/Fold.tsx';
import { Copy, ExternalLink, FolderOpen, Icon, Images, Send, Trash2, TriangleAlert } from '../components/Icon.tsx';
import { Modal } from '../components/Modal.tsx';
import { Button, ErrorText, Field, FieldGroup, Muted, Notice, Row, Stack } from '../components/ui.styled.tsx';
import { Segmented } from '../pages/parents/parents.styled.tsx';
import { ibis } from '../store.tsx';
import { Attachments, Check, Details, Kinds, LogText, Shot } from './FeedbackDialog.styled.tsx';

export type FeedbackStart =
  { preview: FeedbackPreview; kind: FeedbackKind; title?: string } | { draft: FeedbackDraftView };

const KINDS: { value: FeedbackKind; label: string }[] = [
  { value: 'bug', label: 'Fehler' },
  { value: 'idea', label: 'Wunsch' },
  { value: 'question', label: 'Frage' },
];

const DETAIL_LABELS: Record<TechDetailKey, string> = {
  app: 'App-Version',
  os: 'macOS',
  claude: 'Agent von Ibis',
  page: 'Seite der App',
  channel: 'Kanal',
};
const CHANNELS: Record<string, string> = { stable: 'Stabil', prerelease: 'Vorabversionen' };
const detailValue = (d: TechDetail) => (d.key === 'channel' ? (CHANNELS[d.value] ?? d.value) : d.value);

const attachmentsFor = (kind: FeedbackKind) => kind === 'bug';

type Props = { start: FeedbackStart; direct: boolean; onClose: () => void };

export function FeedbackDialog({ start, direct, onClose }: Props) {
  const draft = 'draft' in start ? start.draft : null;
  const preview: FeedbackPreview = draft ?? (start as { preview: FeedbackPreview }).preview;
  const firstKind = draft ? draft.text.kind : (start as { kind: FeedbackKind }).kind;
  const [kind, setKind] = useState<FeedbackKind>(firstKind);
  const [text, setText] = useState({
    title: draft?.text.title ?? ('title' in start ? start.title : undefined) ?? '',
    description: draft?.text.description ?? '',
    steps: draft?.text.steps ?? '',
    actual: draft?.text.actual ?? '',
    expected: draft?.text.expected ?? '',
  });
  const [screenshot, setScreenshot] = useState(draft ? draft.choices.screenshot : attachmentsFor(firstKind));
  const [log, setLog] = useState(draft ? draft.choices.log : attachmentsFor(firstKind));
  const [touched, setTouched] = useState(!!draft);
  const [details, setDetails] = useState<TechDetailKey[]>(
    draft ? draft.choices.details : preview.details.map((d) => d.key),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SentFeedback | 'handedOver' | null>(null);

  const chooseKind = (next: FeedbackKind) => {
    setKind(next);
    if (touched) return;
    setScreenshot(attachmentsFor(next));
    setLog(attachmentsFor(next));
  };
  const toggleDetail = (key: TechDetailKey) =>
    setDetails((now) => (now.includes(key) ? now.filter((k) => k !== key) : [...now, key]));
  const input = () => ({
    ...preview.source,
    text: { kind, ...text },
    choices: { screenshot: screenshot && !!preview.screenshot, log: log && !!preview.log, details },
  });

  async function run<T>(work: () => Promise<T | { error: string }>, done: (value: T) => void) {
    setBusy(true);
    setError('');
    const answer = await work();
    setBusy(false);
    if (failed(answer)) setError(answer.error);
    else done(answer as T);
  }
  const send = () => run(() => ibis.sendFeedback(input()), setResult);
  const handOver = () =>
    run(
      () => ibis.submitFeedback(input() as ReturnType<typeof input> & { captureId: string }),
      () => setResult('handedOver'),
    );
  const discard = () => run(() => ibis.discardFeedback(draft!.source.feedbackId), onClose);

  if (result === 'handedOver')
    return (
      <Modal title="Danke!" onClose={onClose}>
        <Muted>Deine Eltern sehen dein Feedback unter «Freigaben». Sie lesen es und schicken es weiter.</Muted>
        <Row>
          <Button autoFocus onClick={onClose}>
            Fertig
          </Button>
        </Row>
      </Modal>
    );
  if (result) return <SentView result={result} onClose={onClose} />;

  const title = draft ? 'Feedback vom Kind' : kind === 'bug' ? 'Fehler melden' : 'Feedback geben';
  return (
    <Modal title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void (direct ? send() : handOver());
        }}
      >
        <Stack $gap="var(--space-3)">
          <Notice $tone="warm" role="note">
            <Icon of={TriangleAlert} size={18} />
            <span>
              <b>Das Issue ist öffentlich.</b> Alle können es auf GitHub lesen. Schreib keine Namen, Antworten oder
              Fotos vom Kind hinein und schau dir das Bildschirmfoto an.
            </span>
          </Notice>
          <FieldGroup>
            <span id="feedback-kind">Art</span>
            <Kinds>
              <KindChoice value={kind} onChange={chooseKind} />
            </Kinds>
          </FieldGroup>
          <Field>
            Titel
            <input
              required
              autoFocus
              maxLength={200}
              value={text.title}
              onChange={(e) => setText({ ...text, title: e.target.value })}
            />
          </Field>
          <Field>
            Beschreibung
            <textarea
              rows={4}
              value={text.description}
              onChange={(e) => setText({ ...text, description: e.target.value })}
            />
          </Field>
          {kind === 'bug' && (
            <>
              <Field>
                Was hast du gemacht? (freiwillig)
                <textarea rows={2} value={text.steps} onChange={(e) => setText({ ...text, steps: e.target.value })} />
              </Field>
              <Field>
                Was ist passiert? (freiwillig)
                <textarea rows={2} value={text.actual} onChange={(e) => setText({ ...text, actual: e.target.value })} />
              </Field>
              <Field>
                Was hast du erwartet? (freiwillig)
                <textarea
                  rows={2}
                  value={text.expected}
                  onChange={(e) => setText({ ...text, expected: e.target.value })}
                />
              </Field>
            </>
          )}
          <Attachments>
            <legend>Anhänge</legend>
            {preview.screenshot ? (
              <Stack $gap="var(--space-1-5)">
                <Check>
                  <input
                    type="checkbox"
                    checked={screenshot}
                    onChange={(e) => {
                      setTouched(true);
                      setScreenshot(e.target.checked);
                    }}
                  />
                  Bildschirmfoto
                  <small>kommt über die Zwischenablage dazu{direct && ' (auf GitHub mit ⌘V einfügen)'}</small>
                </Check>
                <Shot src={preview.screenshot} alt="Bildschirmfoto der App" $off={!screenshot} />
              </Stack>
            ) : (
              <Muted $small>Kein Bildschirmfoto möglich.</Muted>
            )}
            {preview.log ? (
              <Stack $gap="var(--space-1-5)">
                <Check>
                  <input
                    type="checkbox"
                    checked={log}
                    onChange={(e) => {
                      setTouched(true);
                      setLog(e.target.checked);
                    }}
                  />
                  Log-Auszug
                  <small>letzte Fehler und Warnungen, Namen sind versteckt</small>
                </Check>
                <Fold label="Log ansehen" count={preview.log.split('\n').length}>
                  <LogText>{preview.log}</LogText>
                </Fold>
              </Stack>
            ) : (
              <Muted $small>Das Log ist leer.</Muted>
            )}
            <b>Technische Angaben</b>
            <Details>
              {preview.details.map((d) => (
                <Check key={d.key}>
                  <input type="checkbox" checked={details.includes(d.key)} onChange={() => toggleDetail(d.key)} />
                  {DETAIL_LABELS[d.key]}: <small>{detailValue(d)}</small>
                </Check>
              ))}
            </Details>
          </Attachments>
          {error && <ErrorText role="alert">{error}</ErrorText>}
          <Row>
            {direct ? (
              <Button type="submit" disabled={busy || !text.title.trim()}>
                <Icon of={ExternalLink} size={18} /> {busy ? 'Öffnet …' : 'Auf GitHub öffnen'}
              </Button>
            ) : (
              <Button type="submit" disabled={busy || !text.title.trim()}>
                <Icon of={Send} size={18} /> {busy ? 'Schickt …' : 'An die Eltern schicken'}
              </Button>
            )}
            {draft && direct && (
              <Button type="button" $variant="ghost" disabled={busy} onClick={() => void discard()}>
                <Icon of={Trash2} size={18} /> Verwerfen
              </Button>
            )}
            <Button type="button" $variant="quiet" onClick={onClose}>
              Abbrechen
            </Button>
          </Row>
          {direct && (
            <Muted $small>
              GitHub öffnet sich im Browser mit dem ganzen Text. Du prüfst ihn dort und schickst ihn selbst ab. Dafür
              braucht es ein GitHub-Konto.
            </Muted>
          )}
          {direct && screenshot && preview.screenshot && (
            <Muted $small>
              Das Bildschirmfoto kommt in die Zwischenablage. Füge es auf GitHub im Feld «Screenshot» mit ⌘V ein.
            </Muted>
          )}
        </Stack>
      </form>
    </Modal>
  );
}

function KindChoice({ value, onChange }: { value: FeedbackKind; onChange: (kind: FeedbackKind) => void }) {
  return (
    <Segmented role="radiogroup" aria-labelledby="feedback-kind">
      {KINDS.map((k, index) => (
        <button
          key={k.value}
          type="button"
          role="radio"
          aria-checked={k.value === value}
          tabIndex={k.value === value ? 0 : -1}
          onClick={() => onChange(k.value)}
          onKeyDown={(e) => {
            const step =
              e.key === 'ArrowRight' || e.key === 'ArrowDown'
                ? 1
                : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                  ? -1
                  : 0;
            if (!step) return;
            e.preventDefault();
            const next = (index + step + KINDS.length) % KINDS.length;
            onChange(KINDS[next].value);
            const group = e.currentTarget.parentElement;
            requestAnimationFrame(() => (group?.children[next] as HTMLElement | undefined)?.focus());
          }}
        >
          {k.label}
        </button>
      ))}
    </Segmented>
  );
}

function SentView({ result, onClose }: { result: SentFeedback; onClose: () => void }) {
  const [note, setNote] = useState('');
  const act = async (work: Promise<unknown>, done: string) => {
    const answer = await work;
    setNote(failed(answer) ? answer.error : done);
  };
  const id = result.feedbackId;
  return (
    <Modal title="Auf GitHub geöffnet" onClose={onClose}>
      <Muted>Prüfe den Text im Browser und schick das Issue dort ab.</Muted>
      {result.clipboard === 'image' && (
        <Notice>
          <Icon of={Images} size={18} />
          <span>Bild ist in der Zwischenablage: in GitHub mit ⌘V einfügen.</span>
        </Notice>
      )}
      {result.clipboard === 'text' && (
        <Notice $tone="warm">
          <Icon of={TriangleAlert} size={18} />
          <span>
            Der Text war zu lang für den Link. Er ist in der Zwischenablage: in GitHub die Beschreibung löschen und mit
            ⌘V einfügen.
          </span>
        </Notice>
      )}
      {result.overflow === 'attachmentsShortened' && (
        <Muted $small>Log oder technische Angaben sind im Issue gekürzt. Alles liegt als Datei bereit.</Muted>
      )}
      <Muted $small>Falls GitHub nicht lädt: Text kopieren und später einfügen.</Muted>
      <Row>
        <Button $variant="ghost" onClick={() => void act(ibis.copyFeedback(id, 'text'), 'Text kopiert.')}>
          <Icon of={Copy} size={18} /> Text kopieren
        </Button>
        {result.screenshot && (
          <Button $variant="ghost" onClick={() => void act(ibis.copyFeedback(id, 'image'), 'Bild kopiert.')}>
            <Icon of={Images} size={18} /> Bild kopieren
          </Button>
        )}
        <Button $variant="ghost" onClick={() => void act(ibis.showFeedbackFiles(id), '')}>
          <Icon of={FolderOpen} size={18} /> Im Finder zeigen
        </Button>
      </Row>
      {note && (
        <Muted $small role="status">
          {note}
        </Muted>
      )}
      <Row>
        <Button autoFocus onClick={onClose}>
          Fertig
        </Button>
      </Row>
    </Modal>
  );
}
