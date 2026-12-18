import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import {
  addDays,
  inDays,
  MONTHS,
  pretty,
  toDate,
  today,
  WEEKDAYS,
  weekOrder,
} from '../../../shared/contracts/dates.ts';
import { type Appointment, type Goal } from '../../../shared/views/goals.ts';
import type { PlanGoalView, PlanStepView, ReadinessView } from '../../../shared/views/plan.ts';
import { DatePicker } from '../components/DatePicker.tsx';
import {
  CalendarOff,
  Check,
  CircleCheck,
  ClipboardCheck,
  FileText,
  Icon,
  Layers,
  Paperclip,
  PartyPopper,
  Pencil,
  Plus,
  Printer,
  Target,
  Trash2,
  TriangleAlert,
  X,
} from '../components/Icon.tsx';
import { Modal } from '../components/Modal.tsx';
import { Readiness, useReadiness } from '../components/Readiness.tsx';
import { ReturnButton } from '../components/ReturnButton.tsx';
import { Select } from '../components/Select.tsx';
import { STEP, StepCard } from '../components/StepCard.tsx';
import {
  type NewTopic,
  newTopicsOf,
  scopeHref,
  TopicChips,
  TopicPicker,
  unchosen,
  useGoalTopics,
  useTopicsOf,
} from '../components/Topics.tsx';
import {
  Bar,
  Button,
  Dot,
  Field,
  FieldGroup,
  Grid,
  Muted,
  Pill,
  Row,
  Sheet,
  Spread,
  Stack,
} from '../components/ui.styled.tsx';
import { openSheetResult } from '../lib/sheetResultRequest.ts';
import { sheetLine, sheetState } from '../lib/sheetState.ts';
import { scrollToFocus } from '../scrollToFocus.ts';
import { goTo, ibis, useHashRoute, useKid, useWeekStart } from '../store.tsx';
import {
  DateBadge,
  Day,
  GoalCardBox,
  GoalGrid,
  ListRow,
  PlanHead,
  SheetRow,
  SheetsHead,
  Slot,
  Timeline,
  Week,
  WeekHead,
} from './pages.styled.tsx';
import { Switch } from './parents/parents.styled.tsx';

export function Plan() {
  const { profile, goals, planView } = useKid();
  const [, focus] = useHashRoute();
  const [dialog, setDialog] = useState<'' | 'goal' | 'homework' | 'free'>('');
  const active = goals
    .filter((g) => g.status === 'active')
    .sort((a, b) => (a.targetDate || '9').localeCompare(b.targetDate || '9'));
  const finished = goals.filter((g) => g.status !== 'active');
  const { homework, freeSteps: homeworkSteps } = planView;
  const readiness = useReadiness();
  const close = () => setDialog('');

  return (
    <Stack>
      <PlanHead>
        <div>
          <h1>Lernplan</h1>
          <Muted $small>Lieber oft und kurz als einmal lang. Höchstens {profile.maxMinutes} Min. pro Tag.</Muted>
        </div>
        <Row>
          <Button onClick={() => setDialog('goal')}>
            <Icon of={Plus} size={18} /> Ziel
          </Button>
          <Button $variant="ghost" onClick={() => setDialog('homework')}>
            <Icon of={Paperclip} size={18} /> Hausaufgabe
          </Button>
          <Button $variant="ghost" onClick={() => setDialog('free')}>
            <Icon of={CalendarOff} size={18} /> Freie Tage
          </Button>
        </Row>
      </PlanHead>
      <Calendar />
      {!active.length && (
        <Sheet>
          <Muted>Noch kein Ziel. Trag oben mit «Ziel» eine Prüfung oder ein Vorhaben ein, oder sag es Ibis.</Muted>
        </Sheet>
      )}
      <GoalGrid>
        {active.map((g) => (
          <GoalCard key={g.id} goal={g} withSteps focus={focus} readiness={readiness[g.id]} />
        ))}
        {(homeworkSteps.length > 0 || homework.length > 0) && (
          <Sheet>
            <h2>Hausaufgaben</h2>
            {homeworkSteps.map((s) => (
              <StepCard key={s.id} step={s} showDate editable focus={focus === s.id} />
            ))}
            {homework.map((a) => (
              <AppointmentRow key={a.id} a={a} />
            ))}
          </Sheet>
        )}
      </GoalGrid>
      {finished.length > 0 && (
        <details>
          <summary>Abgeschlossene Ziele ({finished.length})</summary>
          <Stack $gap="var(--space-3)">
            {finished.map((g) => (
              <GoalCard key={g.id} goal={g} />
            ))}
          </Stack>
        </details>
      )}
      {dialog === 'goal' && (
        <Modal title="Neues Ziel" onClose={close}>
          <NewGoal onDone={close} />
        </Modal>
      )}
      {dialog === 'homework' && (
        <Modal title="Hausaufgabe eintragen" onClose={close}>
          <NewHomework onDone={close} />
        </Modal>
      )}
      {dialog === 'free' && (
        <Modal title="Freie Tage" onClose={close}>
          <FreeDays />
        </Modal>
      )}
    </Stack>
  );
}

export function GoalCard({
  goal,
  withSteps = false,
  focus,
  readiness,
}: {
  goal: PlanGoalView;
  withSteps?: boolean;
  focus?: string;
  readiness?: ReadinessView;
}) {
  const { subjects, plan, worksheets } = useKid();
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState('');
  const subject = subjects.find((s) => s.id === goal.subject);
  const steps = plan.filter((s) => s.goalId === goal.id).sort((a, b) => a.date.localeCompare(b.date));
  const { done, total } = goal.progress;
  const sheets = worksheets.filter((w) => w.goalId === goal.id);
  const shown = steps.filter((s) => showDone || s.status === 'open');
  const [allSheets, setAllSheets] = useState(false);
  const shownSheets = allSheets ? sheets : sheets.filter((w) => w.open || w.id === focus);

  return (
    <GoalCardBox $color={subject?.color || 'var(--line)'} data-focus={goal.id}>
      <Spread>
        <div>
          <h2>
            <Icon of={goal.kind === 'exam' ? ClipboardCheck : Target} size={24} />
            {goal.title}
          </h2>
          <Muted $small>
            {subject && (
              <>
                <Dot $color={subject.color} />
                {subject.name} ·{' '}
              </>
            )}
            {goal.targetDate && goal.inDays !== undefined
              ? `${pretty(goal.targetDate)} (${inDays(goal.inDays)})`
              : 'ohne Termin'}
          </Muted>
        </div>
        <Row>
          <Pill $tone={goal.status === 'active' ? (done === total && total ? 'good' : undefined) : 'past'}>
            {done} von {total} Schritten
          </Pill>
          {withSteps && goal.status === 'active' && !editing && (
            <Button
              $small
              $variant="ghost"
              onClick={() => {
                setEditing(true);
                setSaved('');
              }}
            >
              <Icon of={Pencil} size={16} /> Bearbeiten
            </Button>
          )}
        </Row>
      </Spread>
      {editing && (
        <EditGoal
          goal={goal}
          onDone={(msg) => {
            setEditing(false);
            setSaved(msg);
          }}
        />
      )}
      {saved && (
        <Muted $small role="status">
          <Icon of={Check} size={14} /> {saved}
        </Muted>
      )}
      <Bar percent={total ? (100 * done) / total : 0} color={subject?.color} />
      {readiness && goal.status === 'active' && (
        <Readiness readiness={readiness} kind={goal.kind} color={subject?.color} />
      )}
      <TopicChips goal={goal} color={subject?.color || 'var(--blue)'} />
      <GoalScopeLines goal={goal} />
      {withSteps && (
        <>
          <Timeline aria-label={'Schritte für ' + goal.title}>
            {shown.map((s) => (
              <li key={s.id}>
                <StepCard step={s} showDate editable focus={focus === s.id} />
              </li>
            ))}
            {!shown.length && (
              <li>
                <Muted>
                  <Icon of={PartyPopper} size={18} /> Alle Schritte erledigt.
                </Muted>
              </li>
            )}
          </Timeline>
          {steps.some((s) => s.status !== 'open') && (
            <div>
              <Button $small $variant="quiet" onClick={() => setShowDone(!showDone)}>
                {showDone ? 'Erledigte ausblenden' : 'Erledigte zeigen'}
              </Button>
            </div>
          )}
          {(sheets.length > 0 || goal.status === 'active') && (
            <Stack $gap="var(--space-1)">
              <SheetsHead>
                <h3>Arbeitsblätter</h3>
                {goal.status === 'active' && <NewSheet goal={goal} />}
              </SheetsHead>
              {shownSheets.map((w) => (
                <WorksheetRow key={w.id} id={w.id} compact />
              ))}
              {(allSheets || sheets.length > shownSheets.length) && (
                <div>
                  <Button $small $variant="quiet" onClick={() => setAllSheets(!allSheets)}>
                    {allSheets
                      ? 'Nur offene Blätter'
                      : `Geprüfte Blätter zeigen (${sheets.length - shownSheets.length})`}
                  </Button>
                </div>
              )}
            </Stack>
          )}
        </>
      )}
    </GoalCardBox>
  );
}

function NewSheet({ goal }: { goal: Goal }) {
  const { profile, reload, allTopics, scopes } = useKid();
  const topics = useGoalTopics(goal);
  const [choice, setChoice] = useState('');
  const [wide, setWide] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setWide(false), [choice]);
  const options = [
    { value: '', label: topics.length === 1 ? topics[0].name : 'Gemischt' },
    ...(topics.length > 1 ? topics.map((t) => ({ value: t.id, label: t.name })) : []),
  ];
  const area = choice ? scopes.topics[choice] : scopes.goals[goal.id];
  const scope = area?.topicIds ?? [];
  const way = area?.ways.sheet ?? { enough: false, thin: false, widen: false };
  const names = scope
    .map((id) => allTopics.find((t) => t.id === id)?.name)
    .filter(Boolean)
    .join(', ');
  const whole = wide && way.widen;
  const make = async () => {
    setBusy(true);
    // Why: a widened sheet belongs to the subject, not the goal, as a widened practice counts for no goal
    const r = await ibis.createWorksheet(
      profile.id,
      whole ? { subjectId: goal.subject } : { goalId: goal.id, ...(choice ? { topicId: choice } : {}) },
    );
    setBusy(false);
    setError(failed(r) ? r.error : '');
    if (!failed(r)) setWide(false);
    void reload();
  };
  return (
    <Stack $gap="var(--space-1-5)">
      <Row>
        {options.length > 1 && (
          <Select
            aria-label="Thema des Arbeitsblatts"
            value={choice}
            onChange={setChoice}
            small
            auto
            options={options}
          />
        )}
        <Button $small disabled={busy || (way.thin && !whole)} onClick={make}>
          <Icon of={Printer} size={16} /> {busy ? 'Wird erstellt …' : 'Neues Blatt'}
        </Button>
      </Row>
      {way.thin &&
        (whole ? (
          <Muted $small role="status">
            Ein Blatt nimmt diesmal das ganze Fach.{' '}
            <Button $small $variant="quiet" onClick={() => setWide(false)}>
              Doch nicht
            </Button>
          </Muted>
        ) : (
          <Muted $small role="note">
            <Icon of={TriangleAlert} size={14} /> Zu «{names}» gibt es noch zu wenig für ein Blatt.{' '}
            <a href={scopeHref(goal.subject, scope)}>Neue Übungen machen lassen</a>
            {way.widen && (
              <>
                {' '}
                oder{' '}
                <Button $small $variant="quiet" onClick={() => setWide(true)}>
                  Blatt übers ganze Fach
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
    </Stack>
  );
}

export function WorksheetRow({ id, compact = false }: { id: string; compact?: boolean }) {
  const { profile, worksheets, plan, reload } = useKid();
  const w = worksheets.find((x) => x.id === id)!;
  const step = w.stepId ? plan.find((s) => s.id === w.stepId) : undefined;
  const state = sheetState(w);
  const folder = w.currentTopicId ? `#subjects/${w.subject}/${w.currentTopicId}` : `#subjects/${w.subject}`;
  return (
    <SheetRow data-focus={w.id}>
      <Icon of={w.test ? ClipboardCheck : FileText} size={20} />
      <div>
        <b>{w.title}</b>
        <Muted $small>
          Blatt {w.code} · {new Date(w.created).toLocaleDateString('de-CH')}
          {step && !compact ? ` · für «${step.title}»` : ''} · {sheetLine(w)} · <a href={folder}>in der Mappe</a>
        </Muted>
      </div>
      <Row>
        {state === 'checked' ? (
          <Button $small $variant="ghost" onClick={() => openSheetResult({ sheetId: w.id })}>
            Ergebnis ansehen
          </Button>
        ) : (
          <Button
            $small
            $variant="ghost"
            onClick={async () => {
              await ibis.openWorksheet(profile.id, w.id);
              void reload();
            }}
          >
            Öffnen
          </Button>
        )}
        {(state === 'created' || state === 'printed') && (
          <ReturnButton sheetId={w.id} label={compact ? 'Zurückgeben' : undefined} />
        )}
      </Row>
    </SheetRow>
  );
}

const counted = (words: number, tasks: number) =>
  [words && `${words} ${words === 1 ? 'Wort' : 'Wörter'}`, tasks && `${tasks} ${tasks === 1 ? 'Aufgabe' : 'Aufgaben'}`]
    .filter(Boolean)
    .join(', ') || 'nichts zum Üben';

function GoalScopeLines({ goal }: { goal: PlanGoalView }) {
  const { scopes } = useKid();
  const limit = goal.scope.limit;
  const area = scopes.goals[goal.id];
  if (!limit && !goal.aim) return null;
  return (
    <Stack $gap="var(--space-1)">
      {goal.aim && (
        <Muted $small>
          <Icon of={CircleCheck} size={14} /> {goal.kind === 'exam' ? 'Prüfungsziel' : 'Ziel'}: {goal.aim}
        </Muted>
      )}
      {limit && (
        <Row>
          <Muted $small>
            <Icon of={Layers} size={14} /> Eingrenzung: {limit.text}
            {!goal.limitOpen && area ? ` · ${counted(area.words, area.tasks)}` : ''}
          </Muted>
          {goal.limitOpen && (
            <Pill $tone="warn" role="status">
              <Icon of={TriangleAlert} size={12} /> Ibis prüft die Eingrenzung noch
            </Pill>
          )}
        </Row>
      )}
    </Stack>
  );
}

// Why only with a subject that has it: the parents decide there whether the child practises by ear at all.
function ListeningField({ subject, on, onChange }: { subject: string; on: boolean; onChange: (on: boolean) => void }) {
  const { subjects } = useKid();
  if (!subjects.find((s) => s.id === subject)?.listening) return null;
  return (
    <Switch>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
      Auch mit den Ohren üben: Diktat und Hörverstehen
    </Switch>
  );
}

function ScopeFields({
  kind,
  limit,
  aim,
  onLimit,
  onAim,
}: {
  kind: 'exam' | 'topic';
  limit: string;
  aim: string;
  onLimit: (v: string) => void;
  onAim: (v: string) => void;
}) {
  return (
    <>
      <Field>
        Eingrenzung (freiwillig)
        <input
          value={limit}
          maxLength={200}
          onChange={(e) => onLimit(e.target.value)}
          placeholder={kind === 'exam' ? 'z.B. nur Wörter S. 10–11' : 'z.B. nur Stellenwerte'}
        />
        <Muted $small>Was genau dazugehört, in deinen Worten. Ibis zeigt dir, was das ist, und fragt dich.</Muted>
      </Field>
      <Field>
        {kind === 'exam' ? 'Prüfungsziel (freiwillig)' : 'Ziel in einem Satz (freiwillig)'}
        <input
          value={aim}
          maxLength={160}
          onChange={(e) => onAim(e.target.value)}
          placeholder="z.B. Ich kann alle Wörter von S. 10–11 richtig schreiben."
        />
        <Muted $small>Ibis kann dir einen Satz vorschlagen.</Muted>
      </Field>
    </>
  );
}

function EditGoal({ goal, onDone }: { goal: Goal; onDone: (message: string) => void }) {
  const { profile, subjects, reload } = useKid();
  const [title, setTitle] = useState(goal.title);
  const [date, setDate] = useState(goal.targetDate ?? '');
  const [subject, setSubject] = useState(goal.subject);
  const [limit, setLimit] = useState(goal.scope.limit?.text ?? '');
  const [aim, setAim] = useState(goal.aim ?? '');
  const current = useGoalTopics(goal);
  const [opened] = useState(() => current.map((t) => t.id));
  const [topicIds, setTopicIds] = useState(opened);
  const [fresh, setFresh] = useState<NewTopic[]>([]);
  const [typing, setTyping] = useState('');
  const chosen = useTopicsOf(topicIds, subject);
  const newTopics = newTopicsOf(fresh, subject);
  // Why: topics go only when changed here (both sides resolved now), so a topic added or merged meanwhile stays.
  const openedNow = useTopicsOf(opened, goal.subject);
  const subjectChanged = subject !== goal.subject;
  const topicsChanged = subjectChanged || chosen.join() !== openedNow.join() || newTopics.length > 0;
  const [listening, setListening] = useState(goal.scope.listening ?? false);
  const hasListening = !!subjects.find((s) => s.id === subject)?.listening;
  // Why again for a new subject: a goal that moves drops its listening unless the form sends it.
  const sendsListening = subjectChanged ? listening && hasListening : listening !== (goal.scope.listening ?? false);
  const limitChanged = limit.trim() !== (goal.scope.limit?.text ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (typing) return setError(unchosen(typing));
        const dateChanged = date !== (goal.targetDate ?? '');
        // Why: the date is only sent (and checked) when it changed, so a goal due today can still get a new title
        const r = await ibis.updateGoal(profile.id, goal.id, {
          title,
          ...(dateChanged ? { date } : {}),
          subject,
          aim: aim.trim(),
          ...(topicsChanged || limitChanged || sendsListening
            ? {
                scope: {
                  ...(topicsChanged ? { topicIds: chosen } : {}),
                  ...(limitChanged ? { limit: { text: limit.trim() } } : {}),
                  ...(sendsListening ? { listening } : {}),
                },
                newTopics,
              }
            : {}),
        });
        if (failed(r)) return setError(r.error);
        await reload();
        onDone(dateChanged ? 'Gespeichert. Ibis passt den Plan an das neue Datum an.' : 'Gespeichert.');
      }}
    >
      <Stack $gap="var(--space-2-5)">
        <Grid $min="160px">
          <Field>
            Titel
            <input value={title} onChange={(e) => setTitle(e.target.value)} required />
          </Field>
          <Field>
            {goal.kind === 'exam' ? 'Datum der Prüfung' : 'Fertig bis (freiwillig)'}
            <DatePicker
              required={goal.kind === 'exam'}
              clearable={goal.kind !== 'exam'}
              min={addDays(today(), 1)}
              keep={goal.targetDate}
              value={date}
              onChange={setDate}
            />
          </Field>
          <Field>
            Fach
            <Select
              value={subject}
              onChange={setSubject}
              options={subjects.map((s) => ({ value: s.id, label: s.name }))}
            />
          </Field>
        </Grid>
        <TopicPicker
          subject={subject}
          value={topicIds}
          onChange={setTopicIds}
          fresh={fresh}
          onFresh={setFresh}
          onTyping={setTyping}
        />
        <ListeningField subject={subject} on={listening} onChange={setListening} />
        <ScopeFields kind={goal.kind} limit={limit} aim={aim} onLimit={setLimit} onAim={setAim} />
        <Row>
          <Button type="submit" $small>
            Speichern
          </Button>
          <Button type="button" $small $variant="ghost" onClick={() => onDone('')}>
            Abbrechen
          </Button>
          <span style={{ flex: 1 }} />
          {!confirmDelete ? (
            <Button type="button" $small $variant="quiet" onClick={() => setConfirmDelete(true)}>
              <Icon of={Trash2} size={16} /> Ziel löschen
            </Button>
          ) : (
            <Button
              type="button"
              $small
              onClick={async () => {
                const r = await ibis.dropGoal(profile.id, goal.id);
                if (failed(r)) return setError(r.error);
                await reload();
                onDone('Gelöscht.');
              }}
            >
              Wirklich löschen?
            </Button>
          )}
        </Row>
        {error && (
          <p role="alert" style={{ color: 'var(--bad)' }}>
            {error}
          </p>
        )}
      </Stack>
    </form>
  );
}

function Calendar() {
  const { profile, subjects, goals, planView, allTopics, scopes } = useKid();
  const topicOf = (s: PlanStepView) =>
    (scopes.steps[s.id]?.topicIds ?? [])
      .map((id) => allTopics.find((t) => t.id === id)?.name)
      .filter(Boolean)
      .join(', ') || undefined;
  const { calendar: days, today: todayView } = planView;
  const now = todayView.date;
  const color = (id: string) => subjects.find((s) => s.id === id)?.color || 'var(--muted)';
  const open = (id: string) => {
    const route = 'plan/' + id;
    goTo(route);
    scrollToFocus(route, id);
  };
  return (
    <Sheet aria-label="Kalender">
      <Spread>
        <h2>Kalender</h2>
        <Muted $small>Diese und nächste Woche · durchgestrichen = erledigt</Muted>
      </Spread>
      <WeekHead aria-hidden="true">
        {days.slice(0, 7).map((d) => (
          <span key={d.date}>{WEEKDAYS[toDate(d.date).getDay()]}</span>
        ))}
      </WeekHead>
      <Week>
        {days.map(({ date, steps, minutes, limit, examGoalIds, homework: due }) => {
          const free = profile.freeDays.includes(toDate(date).getDay());
          const exams = goals.filter((g) => examGoalIds.includes(g.id));
          return (
            <Day
              key={date}
              $today={date === now}
              $free={free}
              $past={date < now}
              aria-label={`${pretty(date)}${free ? ', frei' : ''}`}
            >
              <Spread>
                <h3>{toDate(date).getDate()}.</h3>
                <Muted $small>
                  {free
                    ? 'frei'
                    : limit === 0
                      ? 'keine Zeit'
                      : minutes
                        ? minutes + '′' + (limit ? ' / ' + limit + '′' : '')
                        : limit
                          ? 'Zeit: ' + limit + '′'
                          : ''}
                </Muted>
              </Spread>
              {exams.map((g) => (
                <Slot key={g.id} type="button" $color={color(g.subject)} $exam onClick={() => open(g.id)}>
                  <b>
                    <Icon of={ClipboardCheck} size={14} /> {g.title}
                  </b>
                </Slot>
              ))}
              {due.map((a) => (
                <Pill key={a.id}>
                  <Icon of={Paperclip} size={12} /> {a.title}
                </Pill>
              ))}
              {steps.map((s) => (
                <Slot
                  key={s.id}
                  type="button"
                  $color={color(s.subject)}
                  data-done={s.status === 'done'}
                  onClick={() => open(s.id)}
                  title={[s.title, topicOf(s)].filter(Boolean).join(' · ')}
                >
                  <b>
                    <Icon of={s.status === 'done' ? Check : STEP[s.kind].icon} size={14} /> {s.title}
                  </b>
                  {s.minutes}′
                </Slot>
              ))}
            </Day>
          );
        })}
      </Week>
    </Sheet>
  );
}

function NewGoal({ onDone }: { onDone: () => void }) {
  const { profile, subjects, reload } = useKid();
  const [kind, setKind] = useState<'exam' | 'topic'>('exam');
  const [listening, setListening] = useState(true);
  const [subject, setSubject] = useState(subjects[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(addDays(today(), 7));
  const [limit, setLimit] = useState('');
  const [aim, setAim] = useState('');
  const [topicIds, setTopicIds] = useState<string[]>([]);
  const [fresh, setFresh] = useState<NewTopic[]>([]);
  const [typing, setTyping] = useState('');
  const hasListening = !!subjects.find((s) => s.id === subject)?.listening;
  const chosen = useTopicsOf(topicIds, subject);
  const [error, setError] = useState('');
  return (
    <Stack $gap="var(--space-2-5)">
      <Muted $small>Ibis macht einen ersten Plan und fragt dich dann, ob ihr ihn zusammen anpasst.</Muted>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (typing) return setError(unchosen(typing));
          const r = await ibis.addGoal(profile.id, {
            kind,
            subject,
            title: title.trim() || (kind === 'exam' ? 'Prüfung' : 'Vorhaben'),
            date: kind === 'exam' || date ? date : undefined,
            aim: aim.trim(),
            scope: {
              topicIds: chosen,
              ...(limit.trim() ? { limit: { text: limit.trim() } } : {}),
              ...(listening && hasListening ? { listening } : {}),
            },
            newTopics: newTopicsOf(fresh, subject),
          });
          if (failed(r)) return setError(r.error);
          setError('');
          setTitle('');
          setLimit('');
          setAim('');
          setTopicIds([]);
          setFresh([]);
          void reload();
          onDone();
        }}
      >
        <Stack $gap="var(--space-2-5)">
          <Row role="radiogroup" aria-label="Art">
            <Button
              type="button"
              $small
              $variant={kind === 'exam' ? undefined : 'ghost'}
              aria-pressed={kind === 'exam'}
              onClick={() => setKind('exam')}
            >
              <Icon of={ClipboardCheck} size={16} /> Prüfung
            </Button>
            <Button
              type="button"
              $small
              $variant={kind === 'topic' ? undefined : 'ghost'}
              aria-pressed={kind === 'topic'}
              onClick={() => setKind('topic')}
            >
              <Icon of={Target} size={16} /> Vorhaben
            </Button>
          </Row>
          <Grid $min="160px">
            <Field>
              Fach
              <Select
                value={subject}
                onChange={setSubject}
                options={subjects.map((s) => ({ value: s.id, label: s.name }))}
              />
            </Field>
            <Field>
              {kind === 'exam' ? 'Datum der Prüfung' : 'Fertig bis (freiwillig)'}
              <DatePicker
                required={kind === 'exam'}
                clearable={kind !== 'exam'}
                min={addDays(today(), 1)}
                value={date}
                onChange={setDate}
              />
            </Field>
          </Grid>
          <Field>
            Titel
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={kind === 'exam' ? 'z.B. Test Unité 2' : 'z.B. Dezimalzahlen'}
            />
          </Field>
          <TopicPicker
            subject={subject}
            value={topicIds}
            onChange={setTopicIds}
            fresh={fresh}
            onFresh={setFresh}
            onTyping={setTyping}
          />
          <ListeningField subject={subject} on={listening} onChange={setListening} />
          <ScopeFields kind={kind} limit={limit} aim={aim} onLimit={setLimit} onAim={setAim} />
          <div>
            <Button type="submit" disabled={!subject}>
              Eintragen
            </Button>
          </div>
          {error && (
            <p role="alert" style={{ color: 'var(--bad)' }}>
              {error}
            </p>
          )}
        </Stack>
      </form>
    </Stack>
  );
}

function NewHomework({ onDone }: { onDone: () => void }) {
  const { profile, subjects, reload } = useKid();
  const [subject, setSubject] = useState(subjects[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(addDays(today(), 2));
  const [error, setError] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await ibis.addAppointment(profile.id, {
          type: 'homework',
          subject,
          title: title.trim() || 'Hausaufgabe',
          date,
          minutes: 15,
        });
        if (failed(r)) return setError(r.error);
        setError('');
        setTitle('');
        void reload();
        onDone();
      }}
    >
      <Grid $min="140px">
        <Field>
          Fach
          <Select
            value={subject}
            onChange={setSubject}
            options={subjects.map((s) => ({ value: s.id, label: s.name }))}
          />
        </Field>
        <Field>
          Abgabe
          <DatePicker required min={addDays(today(), 1)} value={date} onChange={setDate} />
        </Field>
        <Field style={{ gridColumn: '1 / -1' }}>
          Was?
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z.B. S. 31, Nr. 1–4" />
        </Field>
        <div>
          <Button type="submit" $small disabled={!subject}>
            Eintragen
          </Button>
        </div>
        {error && (
          <p role="alert" style={{ color: 'var(--bad)' }}>
            {error}
          </p>
        )}
      </Grid>
    </form>
  );
}

export function AppointmentRow({ a }: { a: Appointment }) {
  const { profile, subjects, reload } = useKid();
  const d = toDate(a.date);
  const subject = subjects.find((s) => s.id === a.subject);
  return (
    <ListRow $columns="52px 1fr auto">
      <DateBadge>
        <b>{d.getDate()}</b>
        <span>{MONTHS[d.getMonth()]}</span>
      </DateBadge>
      <div>
        <h3>
          {subject && <Dot $color={subject.color} />}
          {a.title}
        </h3>
        <Muted $small>
          {subject?.name} · {pretty(a.date)}
        </Muted>
      </div>
      <Button
        $small
        $variant="quiet"
        aria-label={'Löschen: ' + a.title}
        onClick={async () => {
          await ibis.deleteAppointment(profile.id, a.id);
          void reload();
        }}
      >
        <Icon of={X} size={16} />
      </Button>
    </ListRow>
  );
}

function FreeDays() {
  const { profile, setProfile } = useKid();
  const first = useWeekStart();
  async function toggle(day: number) {
    const freeDays = profile.freeDays.includes(day)
      ? profile.freeDays.filter((d) => d !== day)
      : [...profile.freeDays, day];
    const updated = await ibis.updateKid(profile.id, { freeDays });
    if (!failed(updated)) setProfile(updated);
  }
  return (
    <FieldGroup>
      <Muted $small>An diesen Tagen plant Ibis nichts. Die Minuten pro Tag stellen deine Eltern ein.</Muted>
      <Row>
        {weekOrder(first).map((d) => (
          <Button
            key={d}
            $small
            $variant={profile.freeDays.includes(d) ? undefined : 'ghost'}
            aria-pressed={profile.freeDays.includes(d)}
            onClick={() => toggle(d)}
          >
            {WEEKDAYS[d]}
          </Button>
        ))}
      </Row>
    </FieldGroup>
  );
}
