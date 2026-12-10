// Plan.tsx – «Lernplan»: your learning goals (exams and topics), the steps to each goal, homework,
// worksheets and your free days. Ibis plans with you; you can change everything by hand, too.
import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import {
  addDays,
  daysBetween,
  inDays,
  MONTHS,
  pretty,
  toDate,
  today,
  WEEKDAYS,
  weekOrder,
  weekStartOf,
} from '../../../shared/contracts/dates.ts';
import { type Appointment, type Goal, type PlanStep } from '../../../shared/views/goals.ts';
import { practiceScope, scopeWays } from '../../../shared/views/topics.ts';
import { DatePicker } from '../components/DatePicker.tsx';
import { Fold } from '../components/Fold.tsx';
import {
  CalendarOff,
  Check,
  ClipboardCheck,
  FileText,
  Icon,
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
import { ReturnButton } from '../components/ReturnButton.tsx';
import { Select } from '../components/Select.tsx';
import { FocusList } from '../components/StepCard.styled.tsx';
import { STEP, StepCard, tidy } from '../components/StepCard.tsx';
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

export function Plan() {
  const { profile, goals, plan, appointments } = useKid();
  const [, focus] = useHashRoute(); // #plan/<step or goal id>: Ibis points at something
  const [dialog, setDialog] = useState<'' | 'goal' | 'homework' | 'free'>('');
  const active = goals
    .filter((g) => g.status === 'active')
    .sort((a, b) => (a.targetDate || '9').localeCompare(b.targetDate || '9'));
  const finished = goals.filter((g) => g.status !== 'active');
  const homework = appointments
    .filter((a) => a.type === 'homework' && a.date >= today())
    .sort((a, b) => a.date.localeCompare(b.date));
  const homeworkSteps = plan.filter((s) => !s.goalId && s.status === 'open');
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
            <Icon of={Plus} size={18} /> Lernziel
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
          <Muted>Noch kein Lernziel. Trag oben mit «Lernziel» eine Prüfung oder ein Thema ein, oder sag es Ibis.</Muted>
        </Sheet>
      )}
      <GoalGrid>
        {active.map((g) => (
          <GoalCard key={g.id} goal={g} withSteps focus={focus} />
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
        <Modal title="Neues Lernziel" onClose={close}>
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

// ---------- One goal ----------
export function GoalCard({ goal, withSteps = false, focus }: { goal: Goal; withSteps?: boolean; focus?: string }) {
  const { subjects, plan, worksheets } = useKid();
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState('');
  const subject = subjects.find((s) => s.id === goal.subject);
  const steps = plan.filter((s) => s.goalId === goal.id).sort((a, b) => a.date.localeCompare(b.date));
  const counted = steps.filter((s) => s.status !== 'skipped');
  const done = counted.filter((s) => s.status === 'done').length;
  const sheets = worksheets.filter((w) => w.goalId === goal.id);
  const shown = steps.filter((s) => showDone || s.status === 'open');
  const topics = [...new Set(goal.topics.map(tidy).filter(Boolean))];
  const [allSheets, setAllSheets] = useState(false);
  // The sheet Ibis points at stays visible, even when it is checked
  const shownSheets = allSheets ? sheets : sheets.filter((w) => w.status !== 'checked' || w.id === focus);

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
            {goal.targetDate
              ? `${pretty(goal.targetDate)} (${inDays(daysBetween(today(), goal.targetDate))})`
              : 'ohne Termin'}
          </Muted>
        </div>
        <Row>
          <Pill
            $tone={goal.status === 'active' ? (done === counted.length && counted.length ? 'good' : undefined) : 'past'}
          >
            {done} von {counted.length} Schritten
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
      <Bar percent={counted.length ? (100 * done) / counted.length : 0} color={subject?.color} />
      <TopicChips goal={goal} color={subject?.color || 'var(--blue)'} />
      {topics.length > 0 && (
        <Fold label="Notizen" count={topics.length}>
          <FocusList $color={subject?.color || 'var(--blue)'}>
            {topics.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </FocusList>
        </Fold>
      )}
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

// A free sheet for the goal: one topic or mixed. When it comes back checked, it ticks off the next open step that practises the same.
// Too little for a sheet is said before the click, by the same rule and words as the step card (scopeWays).
function NewSheet({ goal }: { goal: Goal }) {
  const { profile, reload, allTopics, tasks, words } = useKid();
  const topics = useGoalTopics(goal);
  const [choice, setChoice] = useState(''); // "" mixed over the goal's topics, else one topic of the goal
  const [wide, setWide] = useState(false); // the kid chose a sheet over the whole subject this once
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setWide(false), [choice]);
  const options = [
    { value: '', label: topics.length === 1 ? topics[0].name : 'Gemischt' },
    ...(topics.length > 1 ? topics.map((t) => ({ value: t.id, label: t.name })) : []),
  ];
  const scope = choice ? [choice] : practiceScope(allTopics, undefined, goal); // the goal's scope, as the server makes the sheet
  const way = scopeWays(allTopics, goal.subject, scope, { sheet: 'sheet' }, tasks, words).sheet;
  const names = scope
    .map((id) => allTopics.find((t) => t.id === id)?.name)
    .filter(Boolean)
    .join(', ');
  const whole = wide && way.widen;
  const make = async () => {
    setBusy(true);
    // widened to the whole subject: a sheet of the subject, not of the goal (as a widened practice counts for no goal)
    const r = await ibis.createWorksheet(
      profile.id,
      whole ? { subjectId: goal.subject } : { goalId: goal.id, ...(choice ? { topicId: choice } : {}) },
    );
    setBusy(false);
    setError(failed(r) ? r.error : '');
    if (!failed(r)) setWide(false); // «ganzes Fach» was for this one sheet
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

// One printed sheet: open it again any time, give it back as a photo, see the result.
export function WorksheetRow({ id, compact = false }: { id: string; compact?: boolean }) {
  const { profile, worksheets, plan } = useKid();
  const w = worksheets.find((x) => x.id === id)!;
  const step = w.stepId ? plan.find((s) => s.id === w.stepId) : undefined;
  const right = w.check?.filter((i) => i.correct).length ?? 0;
  const unsure = w.check?.filter((i) => i.correct === null).length ?? 0;
  return (
    <SheetRow data-focus={w.id}>
      <Icon of={w.test ? ClipboardCheck : FileText} size={20} />
      <div>
        <b>{w.title}</b>
        <Muted $small>
          Blatt {w.code} · {new Date(w.created).toLocaleDateString('de-CH')}
          {step && !compact ? ` · für «${step.title}»` : ''}
          {w.status === 'checked'
            ? ` · ${right} von ${w.tasks.length - unsure} richtig${unsure ? `, ${unsure} unklar` : ''}`
            : w.status === 'returned'
              ? ' · Ibis prüft …'
              : ''}
        </Muted>
      </div>
      <Row>
        <Button $small $variant="ghost" onClick={() => ibis.openWorksheet(profile.id, w.id)}>
          Öffnen
        </Button>
        {w.status === 'created' && <ReturnButton sheetId={w.id} label={compact ? 'Zurückgeben' : undefined} />}
      </Row>
    </SheetRow>
  );
}

// What comes in the exam (or what to practise): one line each.
const lines = (value: string) =>
  value
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean);

function TopicsField({
  kind,
  value,
  onChange,
}: {
  kind: 'exam' | 'topic';
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Field>
      Notizen (freiwillig)
      <textarea
        rows={4}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={
          kind === 'exam'
            ? 'Seiten 74–90\nWörter zur Familie\nmon, ma, mes'
            : 'Stellenwerte bis Tausendstel\nRunden auf Zehntel'
        }
      />
      <Muted $small>Eins pro Zeile. Was geübt wird, bestimmen die Themen oben.</Muted>
    </Field>
  );
}

// ---------- Change or delete a goal ----------
function EditGoal({ goal, onDone }: { goal: Goal; onDone: (message: string) => void }) {
  const { profile, subjects, reload } = useKid();
  const [title, setTitle] = useState(goal.title);
  const [date, setDate] = useState(goal.targetDate ?? '');
  const [subject, setSubject] = useState(goal.subject);
  const [topics, setTopics] = useState(goal.topics.join('\n'));
  const current = useGoalTopics(goal); // live ids: a merged topic shows (and is saved) as the one that took over
  const [opened] = useState(() => current.map((t) => t.id)); // the topics when the form opened
  const [topicIds, setTopicIds] = useState(opened); // picks of every subject (TopicPicker)
  const [fresh, setFresh] = useState<NewTopic[]>([]); // new topic names, made on saving
  const [typing, setTyping] = useState(''); // text in the topic field, not chosen yet
  const chosen = useTopicsOf(topicIds, subject);
  const newTopics = newTopicsOf(fresh, subject);
  // Topics are only sent when the kid changed them here (compared with what the form opened with, both resolved
  // now): a topic added or merged meanwhile is not undone.
  const openedNow = useTopicsOf(opened, goal.subject);
  const topicsChanged = subject !== goal.subject || chosen.join() !== openedNow.join() || newTopics.length > 0;
  const [confirm, setConfirm] = useState(false); // deleting needs a second click
  const [error, setError] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (typing) return setError(unchosen(typing));
        const dateChanged = date !== (goal.targetDate ?? '');
        // The date is only sent (and checked) when it changed, so a goal due today can still get a new title
        const r = await ibis.updateGoal(profile.id, goal.id, {
          title,
          ...(dateChanged ? { date } : {}),
          subject,
          topics: lines(topics),
          ...(topicsChanged ? { topicIds: chosen, newTopics } : {}),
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
        <TopicsField kind={goal.kind} value={topics} onChange={setTopics} />
        <Row>
          <Button type="submit" $small>
            Speichern
          </Button>
          <Button type="button" $small $variant="ghost" onClick={() => onDone('')}>
            Abbrechen
          </Button>
          <span style={{ flex: 1 }} />
          {!confirm ? (
            <Button type="button" $small $variant="quiet" onClick={() => setConfirm(true)}>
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

// ---------- The calendar: this week and next week ----------
// Every step is a small slot in its subject's colour; exams and homework due dates are marked.
// Click a slot to jump to its step below.
function Calendar() {
  const { profile, subjects, plan, goals, appointments, days: dayTimes, allTopics } = useKid();
  // the step's scope by name, as on its card (practiceScope): its topic, else its goal's topics
  const topicOf = (s: PlanStep) =>
    practiceScope(
      allTopics,
      s,
      goals.find((g) => g.id === s.goalId),
    )
      .map((id) => allTopics.find((t) => t.id === id)?.name)
      .filter(Boolean)
      .join(', ') || undefined;
  const first = useWeekStart(); // the week starts on this day (settings, Monday by default)
  const now = today();
  const start = weekStartOf(now, first);
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i));
  const color = (id: string) => subjects.find((s) => s.id === id)?.color || 'var(--muted)';
  const open = (id: string) => {
    goTo('plan/' + id);
    setTimeout(
      () =>
        document
          .querySelector(`[data-focus="${CSS.escape(id)}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      50,
    );
  };
  return (
    <Sheet aria-label="Kalender">
      <Spread>
        <h2>Kalender</h2>
        <Muted $small>Diese und nächste Woche · durchgestrichen = erledigt</Muted>
      </Spread>
      <WeekHead aria-hidden="true">
        {weekOrder(first).map((d) => (
          <span key={d}>{WEEKDAYS[d]}</span>
        ))}
      </WeekHead>
      <Week>
        {days.map((date) => {
          const free = profile.freeDays.includes(toDate(date).getDay());
          const steps = plan.filter((s) => s.date === date && s.status !== 'skipped');
          const exams = goals.filter((g) => g.status === 'active' && g.kind === 'exam' && g.targetDate === date);
          const due = appointments.filter((a) => a.type === 'homework' && a.date === date);
          const minutes = steps.reduce((n, s) => n + s.minutes, 0);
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
                    : dayTimes[date] === 0
                      ? 'keine Zeit'
                      : minutes
                        ? minutes + '′' + (dayTimes[date] ? ' / ' + dayTimes[date] + '′' : '')
                        : dayTimes[date]
                          ? 'Zeit: ' + dayTimes[date] + '′'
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

// ---------- New goal (exam or topic) ----------
function NewGoal({ onDone }: { onDone: () => void }) {
  const { profile, subjects, reload } = useKid();
  const [kind, setKind] = useState<'exam' | 'topic'>('exam');
  const [subject, setSubject] = useState(subjects[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(addDays(today(), 7));
  const [topics, setTopics] = useState('');
  const [topicIds, setTopicIds] = useState<string[]>([]); // picks of every subject (TopicPicker)
  const [fresh, setFresh] = useState<NewTopic[]>([]); // new topic names, made on saving
  const [typing, setTyping] = useState(''); // text in the topic field, not chosen yet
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
            title: title.trim() || (kind === 'exam' ? 'Prüfung' : 'Thema'),
            date: kind === 'exam' || date ? date : undefined,
            topics: lines(topics),
            topicIds: chosen,
            newTopics: newTopicsOf(fresh, subject),
          });
          if (failed(r)) return setError(r.error);
          setError('');
          setTitle('');
          setTopics('');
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
              <Icon of={Target} size={16} /> Thema üben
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
          <TopicsField kind={kind} value={topics} onChange={setTopics} />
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
