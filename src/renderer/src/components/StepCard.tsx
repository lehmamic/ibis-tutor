// StepCard.tsx – One step of the plan as one compact row: what it is, and the button to start it.
//   practice, review, flashcards → «Mit Ibis» or «Allein» (practice and review also «Auf Papier» in the … menu)
//   worksheet or «Auf Papier»    → make the sheet, open it, give it back as a photo
//   practice test                → choose «Auf Papier» or «Am Bildschirm»
//   homework                     → just tick it off
// The round button ticks the step off. Rare actions (skip, move, print) sit in the … menu.
// The meta line names subject and the step's scope («Mathe › Brüche, Dezimalzahlen», ScopePath), as the practice page.
// What the step practises is folded («Darum geht es (3)») and opens with a click.
// Ticking off, skipping and moving a step also tells Ibis (UpdatePlanStep, src/main/application/goals).
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { daysBetween, inDays, pretty, today } from '../../../shared/contracts/dates.ts';
import { ALONE_KINDS } from '../../../shared/contracts/plan.ts';
import { type PlanStep, type StepKind } from '../../../shared/views/goals.ts';
import { practiceScope, type ScopeUse, scopeWays } from '../../../shared/views/topics.ts';
import { startTutor } from '../pages/Tutor.tsx';
import { goTo, ibis, useKid } from '../store.tsx';
import { DatePicker } from './DatePicker.tsx';
import { Fold } from './Fold.tsx';
import {
  AlarmClock,
  CalendarClock,
  CalendarDays,
  Check,
  ClipboardCheck,
  Clock,
  FileText,
  Icon,
  Layers,
  Monitor,
  Paperclip,
  PencilLine,
  Printer,
  RotateCcw,
  SkipForward,
  Sparkles,
  TriangleAlert,
} from './Icon.tsx';
import { Menu, type MenuItem } from './Menu.tsx';
import { ReturnButton } from './ReturnButton.tsx';
import { Card, Done, FocusList, Layout, Main, Meta, Move, Round, Side, Tile } from './StepCard.styled.tsx';
import { TopicPath } from './Topics.styled.tsx';
import { scopeHref, ScopePath } from './Topics.tsx';
import { Button, Muted, Pill } from './ui.styled.tsx';

export const STEP: Record<StepKind, { icon: LucideIcon; label: string }> = {
  practice: { icon: PencilLine, label: 'Üben' },
  review: { icon: RotateCcw, label: 'Wiederholen' },
  flashcards: { icon: Layers, label: 'Lernkartei' },
  worksheet: { icon: FileText, label: 'Arbeitsblatt' },
  practiceTest: { icon: ClipboardCheck, label: 'Probeprüfung' },
  homework: { icon: Paperclip, label: 'Hausaufgabe' },
};

// Plan steps and topics often come from a pasted list: «- Schritte», «• Runden». Drop the bullet, we draw our own.
export const tidy = (text: string) => text.replace(/^\s*(?:[-–•*]\s+)+/, '').trim();

export function StepCard({
  step,
  showDate = false,
  editable = false,
  focus = false,
}: {
  step: PlanStep;
  showDate?: boolean;
  editable?: boolean;
  focus?: boolean;
}) {
  const { profile, subjects, worksheets, reload, allTopics, goals, tasks, words } = useKid();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const subject = subjects.find((s) => s.id === step.subject);
  const done = step.status === 'done';
  const sheet = worksheets.find((w) => w.stepId === step.id);
  const late = step.status === 'open' && daysBetween(step.date, today()) > 0;

  // Run an action, show its error, and load the data again.
  const run = (work: () => Promise<unknown>) => async () => {
    setBusy(true);
    try {
      const r = await work();
      setError(r && failed(r) ? r.error : typeof r === 'string' ? r : '');
    } catch {
      setError('Das hat nicht geklappt. Versuch es nochmals.');
    } finally {
      setBusy(false);
      void reload();
    }
  };
  const update = (change: Parameters<typeof ibis.updateStep>[2]) =>
    run(() => ibis.updateStep(profile.id, step.id, change));
  const onPaper =
    step.kind === 'worksheet' || (step.medium === 'paper' && step.kind !== 'flashcards' && step.kind !== 'homework');
  // The step's scope (shared/topics.ts): its topic, else its goal's topics. The card never widens it by itself:
  // when a way the card offers has too little in the scope (scopeEnough, the same rule as the start and the sheet),
  // it says so and offers «Diesmal ganzes Fach». That click (wide) widens only the ways that are too thin (wideFor):
  // a practice test whose topic is too thin for a sheet still runs on screen inside its topic.
  const scope = practiceScope(
    allTopics,
    step,
    goals.find((g) => g.id === step.goalId),
  );
  const names = scope
    .map((id) => allTopics.find((t) => t.id === id)?.name)
    .filter(Boolean)
    .join(', ');
  const [wide, setWide] = useState(false);
  const onScreen: ScopeUse = step.kind === 'flashcards' ? 'flashcards' : 'screen';
  const canPrint =
    !done && step.status !== 'skipped' && !onPaper && (step.kind === 'practice' || step.kind === 'review'); // «Auf Papier machen» in the menu
  // Every way the card offers, the menu included, so no way can fail on a thin scope without the card saying so.
  const ways: ScopeUse[] =
    step.kind === 'homework'
      ? []
      : onPaper
        ? ['sheet']
        : step.kind === 'practiceTest'
          ? step.medium === 'screen'
            ? ['screen']
            : ['sheet', 'screen']
          : [onScreen, ...(canPrint ? ['sheet' as const] : [])];
  const check = scopeWays(
    allTopics,
    step.subject,
    scope,
    Object.fromEntries(ways.map((u) => [u, u])) as Record<ScopeUse, ScopeUse>,
    tasks,
    words,
  );
  const thin = ways.filter((u) => check[u].thin); // the ways with too little
  const widen = thin.filter((u) => check[u].widen); // … where the whole subject has enough (else no button that fails)
  const wideFor = (use: ScopeUse) => wide && widen.includes(use);
  const onlySheet = thin.length === 1 && thin[0] === 'sheet';
  const wideSheetOnly = widen.length === 1 && widen[0] === 'sheet'; // after the click: says what was widened, not what is thin
  const withIbis = (mode: 'learn' | 'test' = 'learn') =>
    run(() =>
      startTutor(
        profile.id,
        step.subject,
        step.id,
        mode,
        undefined,
        wideFor(mode === 'test' ? 'screen' : onScreen),
      ).then((e) => e || ''),
    );
  const makeSheet = run(() => ibis.createWorksheet(profile.id, { stepId: step.id, wholeSubject: wideFor('sheet') }));
  // «Auf Papier»: the step is done on a printed sheet. The sheet stays linked to the step.
  const [making, setMaking] = useState(false); // the sheet for «Auf Papier» is being made
  const toPaper = run(async () => {
    setMaking(true);
    try {
      const made = await ibis.createWorksheet(profile.id, { stepId: step.id, wholeSubject: wideFor('sheet') });
      return failed(made) ? made : await ibis.updateStep(profile.id, step.id, { medium: 'paper' });
    } finally {
      setMaking(false);
    }
  });
  const open = !done && step.status !== 'skipped';
  const focusItems = [...new Set(step.focus.map(tidy).filter(Boolean))];
  const [moving, setMoving] = useState(false);
  // «Verschieben»: the keyboard focus goes to the date field that just appeared (after the menu gave it back)
  const moveBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) setMoving(false);
  }, [open]); // ticked off or skipped: nothing to move any more
  useEffect(() => {
    if (!moving) return;
    const t = setTimeout(() => moveBox.current?.querySelector<HTMLButtonElement>('button')?.focus());
    return () => clearTimeout(t);
  }, [moving]);
  const canTick = open || (done && editable);

  const start =
    open &&
    (making ? (
      <Pill>
        <Icon of={Printer} size={14} /> Blatt wird erstellt …
      </Pill>
    ) : (
      <>
        {ALONE_KINDS.includes(step.kind) && !onPaper && (
          <>
            <Button disabled={busy} onClick={withIbis()}>
              <Icon of={Sparkles} size={18} /> Mit Ibis
            </Button>
            <Button $variant="ghost" onClick={() => goTo(`practice/${step.subject}/${step.id}`)}>
              Allein
            </Button>
          </>
        )}
        {onPaper &&
          (!sheet ? (
            <Button disabled={busy} onClick={makeSheet}>
              <Icon of={Printer} size={18} /> {busy ? 'Wird erstellt …' : 'Blatt erstellen'}
            </Button>
          ) : sheet.status === 'created' ? (
            <>
              <Button
                $variant="ghost"
                aria-label={`Blatt ${sheet.code} öffnen`}
                onClick={() => ibis.openWorksheet(profile.id, sheet.id)}
              >
                <Icon of={FileText} size={18} /> {sheet.code}
              </Button>
              <ReturnButton sheetId={sheet.id} small={false} />
            </>
          ) : (
            <Pill>{sheet.status === 'returned' ? 'Ibis prüft dein Blatt …' : 'geprüft'}</Pill>
          ))}
        {step.kind === 'practiceTest' && !step.medium && (
          <>
            <Button disabled={busy} onClick={toPaper}>
              <Icon of={FileText} size={18} /> Auf Papier
            </Button>
            <Button
              disabled={busy}
              $variant="ghost"
              onClick={run(async () => {
                await ibis.updateStep(profile.id, step.id, { medium: 'screen' });
                return startTutor(profile.id, step.subject, step.id, 'test', undefined, wideFor('screen'));
              })}
            >
              <Icon of={Monitor} size={18} /> Am Bildschirm
            </Button>
          </>
        )}
        {step.kind === 'practiceTest' && step.medium === 'screen' && (
          <Button disabled={busy} onClick={withIbis('test')}>
            Probeprüfung starten
          </Button>
        )}
      </>
    ));

  const more: MenuItem[] = [
    ...(canPrint ? [{ label: 'Auf Papier machen', icon: Printer, onSelect: toPaper, disabled: busy }] : []),
    ...(!open && sheet
      ? [
          {
            label: `Blatt ${sheet.code} öffnen`,
            icon: FileText,
            onSelect: () => ibis.openWorksheet(profile.id, sheet.id),
          },
        ]
      : []),
    ...(editable && open
      ? [
          { label: 'Verschieben', icon: CalendarClock, onSelect: () => setMoving(true) },
          { label: 'Überspringen', icon: SkipForward, onSelect: update({ status: 'skipped' }) },
        ]
      : []),
    ...(editable && !open ? [{ label: 'Wieder öffnen', icon: RotateCcw, onSelect: update({ status: 'open' }) }] : []),
  ];

  return (
    <Card $color={subject?.color || 'var(--line)'} $done={!open} $focus={focus} data-done={done} data-focus={step.id}>
      <Layout>
        <Tile $color={subject?.color || 'var(--blue)'}>
          <Icon of={done ? Check : STEP[step.kind].icon} size={20} />
        </Tile>
        <Main>
          <h3>{step.title}</h3>
          <Meta>
            {subject && (
              <TopicPath>
                <ScopePath
                  subject={subject}
                  scope={scope}
                  whole={step.kind !== 'homework'} /* homework practises nothing */
                />
              </TopicPath>
            )}
            {STEP[step.kind].label !== step.title && (
              <span>
                <Icon of={STEP[step.kind].icon} size={14} />
                {STEP[step.kind].label}
              </span>
            )}
            <span>
              <Icon of={Clock} size={14} />
              {step.minutes} Min.
            </span>
            {(showDate || late) && (
              <span data-late={late}>
                <Icon of={late ? AlarmClock : CalendarDays} size={14} />
                {late ? 'nachholen · ' : ''}
                {pretty(step.date)} ({inDays(daysBetween(today(), step.date))})
              </span>
            )}
            {step.result && (
              <Pill $tone="good">
                {step.result.right} von {step.result.total} richtig
              </Pill>
            )}
            {step.status === 'skipped' && <Pill $tone="past">übersprungen</Pill>}
          </Meta>
          {focusItems.length > 0 && (
            <Fold label="Darum geht es" count={focusItems.length}>
              <FocusList $color={subject?.color || 'var(--blue)'}>
                {focusItems.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </FocusList>
            </Fold>
          )}
          {moving && (
            <Move ref={moveBox}>
              <Muted $small>Verschieben auf</Muted>
              <DatePicker
                aria-label="Verschieben auf"
                value={step.date}
                min={today()}
                onChange={(date) => {
                  setMoving(false);
                  void update({ date })();
                }}
                small
                auto
              />
              <Button $small $variant="quiet" onClick={() => setMoving(false)}>
                Abbrechen
              </Button>
            </Move>
          )}
          {open &&
            thin.length > 0 &&
            !sheet &&
            (wide ? (
              <Muted $small role="status">
                {wideSheetOnly ? 'Ein Blatt nimmt diesmal das ganze Fach.' : 'Diesmal übst du das ganze Fach.'}{' '}
                <Button $small $variant="quiet" onClick={() => setWide(false)}>
                  Doch nicht
                </Button>
              </Muted>
            ) : (
              <Muted $small role="note">
                <Icon of={TriangleAlert} size={14} /> Zu «{names}» gibt es noch{' '}
                {onlySheet
                  ? 'zu wenig für ein Blatt'
                  : thin.includes('flashcards')
                    ? 'keine Wörter für die Lernkartei'
                    : 'nichts zum Üben'}
                . <a href={scopeHref(step.subject, scope)}>Neue Übungen machen lassen</a>
                {widen.length > 0 && (
                  <>
                    {' '}
                    oder{' '}
                    <Button $small $variant="quiet" onClick={() => setWide(true)}>
                      {wideSheetOnly ? 'Blatt übers ganze Fach' : 'Diesmal ganzes Fach'}
                    </Button>
                  </>
                )}
              </Muted>
            ))}
          {error && (
            <Muted $small role="alert">
              <Icon of={TriangleAlert} size={14} /> {error}
            </Muted>
          )}
        </Main>
        {(start || canTick || more.length > 0) && (
          <Side>
            {start}
            <Round>
              {canTick && (
                <Done
                  type="button"
                  disabled={busy}
                  aria-pressed={done}
                  aria-label="Erledigt"
                  title={done ? 'Erledigt (Klick öffnet wieder)' : 'Erledigt'}
                  onClick={update({ status: done ? 'open' : 'done' })}
                >
                  <Icon of={Check} size={18} />
                </Done>
              )}
              {more.length > 0 && <Menu label={'Mehr zu ' + step.title} items={more} />}
            </Round>
          </Side>
        )}
      </Layout>
    </Card>
  );
}
