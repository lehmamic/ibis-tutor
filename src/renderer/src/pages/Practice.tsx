// Practice.tsx – Practise! Choose a learning goal or a topic (or the whole subject), then with Ibis (Claude leads,
// see Tutor.tsx), or alone: mixed exercises or the flashcards.
//
// How practising alone works (also the fallback when Claude Code is not there):
//  • The engine room runs it (domain/practice, application/practice): it chooses the tasks, checks the answers and
//    counts stars, level and flashcards. This page only shows the screen it gets back.
//  • The level adapts: 2 right in a row → harder, 2 wrong in a row → easier.
//  • You get 2 tries. After a wrong try, Ibis says what exactly is wrong (accent missing …).
//  • At the end the session is saved; mistakes show up as stumbling blocks.
import { useEffect, useRef, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { daysBetween, inDays, pretty, today } from '../../../shared/contracts/dates.ts';
import type { PracticeStart } from '../../../shared/contracts/inputs.ts';
import type { Goal } from '../../../shared/views/goals.ts';
import type { Subject } from '../../../shared/views/kids.ts';
import type { PracticeEndView, PracticeView } from '../../../shared/views/practice.ts';
import type { Topic } from '../../../shared/views/topics.ts';
import { canonicalTopic, practiceScope, scopeEnough, scopeItems, scopeWays } from '../../../shared/views/topics.ts';
import { Fold } from '../components/Fold.tsx';
import {
  Archive,
  ArrowRight,
  CalendarDays,
  ClipboardCheck,
  Icon,
  Layers,
  Lightbulb,
  MessageCircleQuestion,
  Sparkles,
  Star,
  Target,
} from '../components/Icon.tsx';
import { Graphic, Ibis } from '../components/Pictures.tsx';
import { scopeHref, ScopePath, useGoalTopics } from '../components/Topics.tsx';
import {
  Bar,
  Button,
  Dot,
  Eyebrow,
  Grid,
  Muted,
  Notice,
  Pill,
  Row,
  Sheet,
  Spread,
  Stack,
} from '../components/ui.styled.tsx';
import { goTo, ibis, ibisPageName, useKid } from '../store.tsx';
import { type TopicStats, useTopicStats } from '../topicStats.ts';
import { LevelBoxes, PlanHead, SubjectCard } from './pages.styled.tsx';
import {
  ACCENTS,
  Accents,
  Choices,
  Feedback,
  FocusTitle,
  Progress,
  QuestionText,
  RateLine,
  SubjectBand,
  Tile,
  TileAction,
  TileGrid,
} from './practice.styled.tsx';
import { TitleDot, TopicRow } from './subjects.styled.tsx';
import { startWith } from './Tutor.tsx';

const ROUND = 8;
const RESTING_TILES = 3; // topics shown as tiles when none of a subject is current

// #practice                     what to practise: the learning goals, then each subject with its topics
// #practice/<subject>           the whole subject
// #practice/<subject>/<focus>   a plan step, a learning goal or a topic (the id says which)
// A focus page practises its scope (shared/topics.ts): a step's topic, else its goal's topics; a goal's topics; a
// topic. With Ibis or alone; alone ticks a step off when its kind can be done alone (ALONE_KINDS). The scope is
// never widened by itself: «Diesmal ganzes Fach» is the kid's choice.
export function Practice({ subjectId, focus }: { subjectId?: string; focus?: string }) {
  const { profile, subjects, tasks, words, plan, goals, allTopics } = useKid();
  const [mode, setMode] = useState<'mixed' | 'flashcards' | null>(null);
  const [error, setError] = useState('');
  const [wide, setWide] = useState(false); // the kid chose the whole subject this once, for the ways that are too thin
  // The focus is looked up in every subject: a goal moved to another subject, or a merged topic, leads on to where
  // it is now. A focus that is gone says so: it never becomes the whole subject by itself.
  const step = focus ? plan.find((s) => s.id === focus) : undefined;
  const goal = focus && !step ? goals.find((g) => g.id === focus && g.status === 'active') : undefined;
  const topic = focus && !step && !goal ? canonicalTopic(allTopics, focus) : undefined; // a merged topic leads to the one that took over
  const at = step?.subject ?? goal?.subject ?? topic?.subject ?? subjectId;
  const here = step?.id ?? goal?.id ?? topic?.id;
  useEffect(() => {
    if (here && (at !== subjectId || here !== focus)) goTo(`practice/${at}/${here}`);
  }, [at, here, subjectId, focus]);
  const subject = subjects.find((s) => s.id === at);
  const scope = step
    ? practiceScope(
        allTopics,
        step,
        goals.find((g) => g.id === step.goalId),
      )
    : goal
      ? practiceScope(allTopics, undefined, goal)
      : topic
        ? [topic.id]
        : [];
  const n = <T extends { subject: string; topicId?: string }>(s: string[], items: T[]) =>
    subject ? scopeItems(allTopics, subject.id, s, items).length : 0;
  // Each way by the same rule as its start and as the step card (shared/topics.ts, scopeWays): with Ibis (the step's
  // way), mixed (tasks), flashcards (words). «ganzes Fach» is offered and widens only where the subject has enough.
  const use = step?.kind === 'flashcards' ? 'flashcards' : 'screen';
  const check = scopeWays(
    allTopics,
    at ?? '',
    scope,
    { ibis: use, mixed: 'mixed', flashcards: 'flashcards' },
    tasks,
    words,
  );
  const thin = { ibis: check.ibis.widen, mixed: check.mixed.widen, flashcards: check.flashcards.widen };
  const scopeFor = (way: keyof typeof thin) => (wide && thin[way] ? [] : scope); // «ganzes Fach» widens only a thin way
  const withIbis = async (start: PracticeStart) => setError((await startWith(profile.id, start)) || '');
  if (focus && !here)
    return (
      <Stack>
        <a href="#practice">← Üben</a>
        <Notice $tone="warm">
          Das gibt es nicht mehr: Das Ziel ist erledigt oder gelöscht, oder das Thema wurde entfernt.{' '}
          <a href="#practice">Wähl auf «Üben» etwas Neues.</a>
        </Notice>
      </Stack>
    );
  if (subject && mode)
    return (
      <Round
        key={subject.id + mode}
        subject={subject}
        mode={mode}
        stepId={step?.id}
        goalId={goal?.id}
        topicId={topic?.id}
        wholeSubject={wide && thin[mode]}
        onEnd={() => setMode(null)}
      />
    );

  if (subject) {
    const hasTasks = n(scopeFor('mixed'), tasks) > 0,
      hasWords = n(scopeFor('flashcards'), words) > 0;
    const ibisOk = scopeEnough(use, n(scopeFor('ibis'), tasks), n(scopeFor('ibis'), words)); // the same rule as the start (host.ts)
    const names = scope
      .map((id) => allTopics.find((t) => t.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    const anyThin = thin.ibis || thin.mixed || thin.flashcards;
    const subjectEmpty = !scopeEnough(use, n([], tasks), n([], words)); // the whole subject has nothing for this way either
    const ibisStart: PracticeStart = step
      ? { stepId: step.id, mode: step.kind === 'practiceTest' ? 'test' : 'learn' }
      : goal
        ? { goalId: goal.id }
        : topic
          ? { topicId: topic.id }
          : { subjectId: subject.id };
    const title = step ? step.title : goal ? goal.title : topic ? topic.name : subject.name + ' üben';
    return (
      <Stack>
        <a href={step ? '#overview' : '#practice'}>{step ? '← Heute' : '← Üben'}</a>
        <div>
          <FocusTitle>
            <TitleDot $color={subject.color} />
            {title}
          </FocusTitle>
          {(step || goal || topic) && (
            <Muted>
              <ScopePath subject={subject} scope={topic ? [] : scope} whole={!topic} />
            </Muted>
          )}
        </div>
        <Grid $min="220px">
          <SubjectCard
            disabled={!ibisOk}
            onClick={() => withIbis({ ...ibisStart, ...(wide && thin.ibis ? { wholeSubject: true } : {}) })}
          >
            <h3>
              <Icon of={Sparkles} size={20} /> Mit Ibis üben
            </h3>
            <Muted $small>Ibis führt dich durch die Übung und hilft, wenn du feststeckst.</Muted>
          </SubjectCard>
          <SubjectCard disabled={!hasTasks} onClick={() => setMode('mixed')}>
            <h3>Gemischt üben</h3>
            <Muted $small>{ROUND} Aufgaben, passt sich deiner Stufe an</Muted>
          </SubjectCard>
          <SubjectCard disabled={!hasWords} onClick={() => setMode('flashcards')}>
            <h3>Lernkartei</h3>
            <Muted $small>10 Wörter. Was du nicht weisst, kommt bald wieder.</Muted>
          </SubjectCard>
        </Grid>
        {error && <Notice $tone="warm">{error}</Notice>}
        {/* every way the page shows has its own check (thin); «ganzes Fach» widens only the thin ones (scopeFor) */}
        {anyThin &&
          (wide ? (
            <Muted $small role="status">
              {thin.ibis
                ? 'Diesmal übst du das ganze Fach.'
                : 'Was zu den Themen fehlt, übst du diesmal im ganzen Fach.'}{' '}
              <Button $small $variant="quiet" onClick={() => setWide(false)}>
                Doch nicht
              </Button>
            </Muted>
          ) : (
            <Notice $tone="warm">
              Zu «{names}» gibt es noch{' '}
              {thin.mixed && thin.flashcards
                ? 'nichts zum Üben'
                : thin.mixed
                  ? 'keine Aufgaben'
                  : 'keine Wörter für die Lernkartei'}
              . Lass auf der{' '}
              <a href={scopeHref(subject.id, scope)}>{scope.length === 1 ? 'Themenseite' : 'Fachseite'}</a> neue Übungen
              machen, oder{' '}
              <Button $small $variant="ghost" onClick={() => setWide(true)}>
                übe diesmal das ganze Fach
              </Button>
            </Notice>
          ))}
        {subjectEmpty && (
          <Notice $tone="warm">
            Für dieses Fach gibt es noch nichts zum Üben. <a href="#material">Lade Material hoch</a>.
          </Notice>
        )}
      </Stack>
    );
  }
  return <Overview onIbis={() => withIbis({})} error={error} />;
}

// ---------- What to practise: the learning goals, then each subject with its topics ----------
function Overview({ onIbis, error }: { onIbis: () => void; error: string }) {
  const { subjects, topics, tasks, words, goals } = useKid();
  const stats = useTopicStats();
  const hasContent = (id: string) => tasks.some((t) => t.subject === id) || words.some((w) => w.subject === id);
  const shown = subjects.filter((s) => hasContent(s.id) || topics.some((t) => t.subject === s.id));
  // goals soonest first; goals without a date after them
  const active = goals
    .filter((g) => g.status === 'active' && subjects.some((s) => s.id === g.subject))
    .sort((a, b) => (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999'));
  return (
    <Stack $gap="var(--space-6)">
      <PlanHead>
        <div>
          <h1>Üben</h1>
          <Muted $small>Wähl ein Ziel oder ein Thema. Dann übst du nur, was dazugehört.</Muted>
        </div>
        {shown.some((s) => hasContent(s.id)) && (
          <Button onClick={onIbis}>
            <Icon of={Sparkles} size={18} /> Ibis, was übe ich heute?
          </Button>
        )}
      </PlanHead>
      {error && <Notice $tone="warm">{error}</Notice>}
      {!shown.length && (
        <Notice $tone="warm">
          Noch keine Übungen. Lade ein Foto aus deinem Heft hoch, dann macht Ibis Übungen daraus.{' '}
          <a href="#material">Material hochladen</a>
        </Notice>
      )}

      {active.length > 0 && (
        <Stack $gap="var(--space-3)">
          <h2>Für deine Ziele</h2>
          <TileGrid>
            {active.map((g) => (
              <GoalTile key={g.id} goal={g} />
            ))}
          </TileGrid>
        </Stack>
      )}

      <Stack $gap="var(--space-5)">
        {shown.map((s) => {
          const own = topics.filter((t) => t.subject === s.id);
          const recent = own
            .filter(stats.isCurrent)
            .sort((a, b) => stats.lastActive(b).localeCompare(stats.lastActive(a)));
          // the current topics as tiles; when none is current (after the holidays), the last few active ones,
          // so there is always something to choose. Everything else stays in the fold.
          const tiles = recent.length
            ? recent
            : own
                .filter((t) => t.status === 'active')
                .sort((a, b) => stats.lastActive(b).localeCompare(stats.lastActive(a)))
                .slice(0, RESTING_TILES);
          const earlier = own.filter((t) => !tiles.includes(t)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
          return (
            <SubjectBand key={s.id} aria-label={s.name}>
              <header>
                <h2>
                  <TitleDot $color={s.color} />
                  {s.name}{' '}
                  <LevelBoxes title={`Stufe ${s.level} von 5`} aria-label={`Stufe ${s.level} von 5`}>
                    {[1, 2, 3, 4, 5].map((k) => (
                      <i key={k} data-on={k <= s.level} />
                    ))}
                  </LevelBoxes>
                </h2>
                {hasContent(s.id) && (
                  <Button $small $variant="ghost" onClick={() => goTo('practice/' + s.id)}>
                    Ganzes Fach üben <Icon of={ArrowRight} size={16} />
                  </Button>
                )}
              </header>
              {tiles.length > 0 && (
                <TileGrid>
                  {tiles.map((t) => (
                    <TopicTile key={t.id} topic={t} color={s.color} stats={stats} />
                  ))}
                </TileGrid>
              )}
              {earlier.length > 0 && (
                <Fold label="Frühere Themen zum Wiederholen" count={earlier.length}>
                  <div>
                    {earlier.map((t) => (
                      <EarlierTopic key={t.id} topic={t} stats={stats} />
                    ))}
                  </div>
                </Fold>
              )}
            </SubjectBand>
          );
        })}
      </Stack>
    </Stack>
  );
}

// A learning goal: practises its topics mixed (the whole subject when it has none).
function GoalTile({ goal }: { goal: Goal }) {
  const { subjects, tasks, words, allTopics } = useKid();
  const subject = subjects.find((s) => s.id === goal.subject)!;
  const topics = useGoalTopics(goal);
  const scope = topics.map((t) => t.id);
  const empty =
    !scopeItems(allTopics, goal.subject, scope, tasks).length &&
    !scopeItems(allTopics, goal.subject, scope, words).length;
  const days = goal.targetDate ? daysBetween(today(), goal.targetDate) : null;
  return (
    <Tile href={`#practice/${goal.subject}/${goal.id}`} $color={subject.color}>
      <Spread>
        <h3>
          <Icon of={goal.kind === 'exam' ? ClipboardCheck : Target} size={20} />
          {goal.title}
        </h3>
      </Spread>
      <p>
        <Dot $color={subject.color} />
        {subject.name} › {topics.length ? topics.map((t) => t.name).join(', ') : 'ganzes Fach'}
      </p>
      {days !== null && (
        <Row>
          <Pill $tone={goal.kind === 'exam' ? 'warn' : 'past'}>
            <Icon of={goal.kind === 'exam' ? ClipboardCheck : CalendarDays} size={13} />
            {goal.kind === 'exam' ? 'Prüfung ' + inDays(days) : 'bis ' + pretty(goal.targetDate!)}
          </Pill>
        </Row>
      )}
      {empty && <TileAction $muted>Noch nichts zum Üben</TileAction>}
    </Tile>
  );
}

// A topic: how much is in it and how well it sits. Without anything to practise, it leads to its topic page,
// where Ibis can make exercises.
function TopicTile({ topic, color, stats }: { topic: Topic; color: string; stats: TopicStats }) {
  const nTasks = stats.ofTopic(topic).length,
    nWords = stats.wordsOf(topic).length;
  const rate = stats.rate(topic);
  const empty = !nTasks && !nWords;
  const exam = stats
    .goalsOf(topic)
    .filter((g) => g.kind === 'exam' && g.targetDate && g.targetDate >= today())
    .sort((a, b) => a.targetDate!.localeCompare(b.targetDate!))[0];
  return (
    <Tile
      href={empty ? `#subjects/${topic.subject}/${topic.id}` : `#practice/${topic.subject}/${topic.id}`}
      $color={color}
    >
      <h3>{topic.name}</h3>
      <p>
        {empty
          ? 'Noch nichts zum Üben'
          : [
              nTasks && `${nTasks} ${nTasks === 1 ? 'Übung' : 'Übungen'}`,
              nWords && `${nWords} ${nWords === 1 ? 'Wort' : 'Wörter'}`,
            ]
              .filter(Boolean)
              .join(' · ')}
      </p>
      {exam && (
        <Row>
          <Pill $tone="warn">
            <Icon of={ClipboardCheck} size={13} />
            {exam.title} · {inDays(daysBetween(today(), exam.targetDate!))}
          </Pill>
        </Row>
      )}
      {empty ? (
        <TileAction>
          Übungen machen lassen <Icon of={ArrowRight} size={15} />
        </TileAction>
      ) : (
        <RateLine>
          {rate === null ? (
            <>
              <Bar percent={0} color={color} />
              <small>noch nicht geübt</small>
            </>
          ) : (
            <>
              <Bar percent={Math.round(rate * 100)} color={color} />
              <small>{Math.round(rate * 100)} % richtig</small>
            </>
          )}
        </RateLine>
      )}
    </Tile>
  );
}

// An earlier topic (not current, or done): one line in the fold.
function EarlierTopic({ topic, stats }: { topic: Topic; stats: TopicStats }) {
  const n = stats.ofTopic(topic).length + stats.wordsOf(topic).length;
  const rate = stats.rate(topic);
  return (
    <TopicRow href={n ? `#practice/${topic.subject}/${topic.id}` : `#subjects/${topic.subject}/${topic.id}`}>
      <Icon of={topic.status === 'done' ? Archive : Layers} size={18} />
      <div>
        <b>{topic.name}</b>
        <Muted $small>
          {topic.status === 'done' ? 'abgeschlossen' : 'ruht'} · {n ? `${n} zum Üben` : 'noch nichts zum Üben'}
        </Muted>
      </div>
      <Muted $small>{rate === null ? '' : Math.round(rate * 100) + ' % richtig'}</Muted>
    </TopicRow>
  );
}

// A practice alone: the engine room chooses the tasks, checks every answer and counts stars, level and flashcards
// (application/practice). This page only shows the screen it gets back and sends what the kid does. Leaving halfway
// ends the practice too: what was answered counts.
function Round({
  subject,
  mode,
  stepId,
  goalId,
  topicId,
  wholeSubject,
  onEnd,
}: {
  subject: Subject;
  mode: 'mixed' | 'flashcards';
  stepId?: string;
  goalId?: string;
  topicId?: string;
  wholeSubject: boolean;
  onEnd: () => void;
}) {
  const { profile, setProfile, reload } = useKid();
  const [view, setView] = useState<PracticeView | null | undefined>(undefined);
  const [end, setEnd] = useState<PracticeEndView | null>(null);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState('');
  const [note, setNote] = useState(''); // e.g. «Schreib etwas hin …»: no try used
  const [levelNote, setLevelNote] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = useRef(false);

  useEffect(() => {
    let gone = false;
    void ibis
      .aloneStart(profile.id, { subjectId: subject.id, mode, stepId, goalId, topicId, wholeSubject })
      .then((v) => {
        if (gone) return;
        if (failed(v)) {
          setError(v.error);
          setView(null);
          return;
        }
        open.current = !!v;
        setView(v);
      });
    // Closing the window runs no React cleanup: beforeunload ends it as well.
    const leave = () => {
      if (open.current) {
        open.current = false;
        void ibis.aloneFinish(profile.id).then(() => reload());
      }
    };
    window.addEventListener('beforeunload', leave);
    return () => {
      gone = true;
      window.removeEventListener('beforeunload', leave);
      leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the practice starts once when the page opens and ends when it closes
  }, []);

  async function check(given: string) {
    if (busy) return;
    setBusy(true);
    const r = await ibis.aloneAnswer(profile.id, given);
    setBusy(false);
    if (failed(r)) {
      setError(r.error);
      return;
    }
    setNote(r.hint ?? '');
    setView(r.view);
    if (r.levelChange)
      setLevelNote(
        r.levelChange === 'up'
          ? 'Stark! Jetzt wird es etwas schwieriger.'
          : 'Wir machen es etwas leichter. Kein Problem!',
      );
    else if (r.view.mode === 'mixed' && r.view.task?.state !== 'retry' && r.view.task?.state !== 'ask')
      setLevelNote('');
  }

  async function next() {
    if (busy || !view) return;
    setBusy(true);
    if (view.hasNext) {
      const v = await ibis.aloneNext(profile.id);
      setBusy(false);
      if (failed(v)) {
        setError(v.error);
        return;
      }
      setView(v);
      setAnswer('');
      setNote('');
      setShowHint(false);
      return;
    }
    open.current = false;
    const done = await ibis.aloneFinish(profile.id);
    setBusy(false);
    if (failed(done)) {
      setError(done.error);
      return;
    }
    setEnd(done ?? { right: 0, total: 0, stars: 0 });
    const p = await ibis.read(profile.id, 'profile.json', profile);
    setProfile(p);
    await reload();
  }

  if (error)
    return (
      <Notice $tone="warm">
        {error}{' '}
        <Button $small $variant="ghost" onClick={onEnd}>
          Zurück
        </Button>
      </Notice>
    );
  if (view === undefined) return <Muted>Einen Moment …</Muted>;
  if (!view && !end)
    return (
      <Notice $tone="warm">
        Hier gibt es noch nichts zu üben.{' '}
        <Button $small $variant="ghost" onClick={onEnd}>
          Zurück
        </Button>
      </Notice>
    );

  if (end) {
    return (
      <Sheet style={{ maxWidth: 640 }}>
        <Row>
          <Ibis size={56} />
          <div>
            <Eyebrow>Geschafft</Eyebrow>
            <h2>
              {end.right} von {end.total} beim ersten Versuch
            </h2>
          </div>
        </Row>
        <p style={{ color: 'var(--orange)', fontWeight: 700 }}>
          <Icon of={Star} size={18} /> +{end.stars} Sterne
        </p>
        <Muted>Ibis merkt sich deine Fehler und bringt sie bald wieder. So bleiben sie hängen.</Muted>
        <Row>
          <Button onClick={() => goTo('overview')}>Zur Übersicht</Button>
          <Button $variant="ghost" onClick={onEnd}>
            Nochmals
          </Button>
        </Row>
      </Sheet>
    );
  }

  const task = view!.task;
  if (!task) return null;
  const state = task.state;
  const locked = state === 'right' || state === 'shown';
  return (
    <Sheet style={{ maxWidth: 680 }}>
      <Progress aria-hidden="true">
        {Array.from({ length: view!.total }, (_, i) => (
          <i
            key={i}
            data-state={i < view!.results.length ? (view!.results[i] ? 'ok' : 'no') : i === view!.index ? 'now' : ''}
          />
        ))}
      </Progress>
      <Spread>
        <Eyebrow>
          Aufgabe {view!.index + 1} von {view!.total} · {task.topic}
        </Eyebrow>
        {mode === 'mixed' && (
          <LevelBoxes title={'Stufe ' + task.level}>
            {[1, 2, 3, 4, 5].map((k) => (
              <i key={k} data-on={k <= task.level} />
            ))}
          </LevelBoxes>
        )}
      </Spread>
      {levelNote && state === 'ask' && <Notice $tone="warm">{levelNote}</Notice>}
      <QuestionText>
        {task.question.map((part, i) =>
          typeof part === 'string' ? (
            part
          ) : (
            <span key={i} className="big" lang={part.lang}>
              {part.big}
            </span>
          ),
        )}
      </QuestionText>
      {task.graphic && <Graphic graphic={task.graphic} />}

      {task.kind === 'choice' ? (
        <Choices>
          {task.choices?.map((c) => (
            <button key={c} type="button" disabled={locked || busy} onClick={() => void check(c)}>
              {c}
            </button>
          ))}
        </Choices>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!locked) void check(answer);
          }}
        >
          <Stack $gap="8px">
            <Row>
              <div style={{ flex: 1, minWidth: 200 }}>
                <input
                  autoFocus
                  value={answer}
                  disabled={locked}
                  onChange={(e) => setAnswer(e.target.value)}
                  aria-label="Antwort"
                  autoComplete="off"
                  spellCheck={false}
                  inputMode={task.kind === 'number' ? 'decimal' : 'text'}
                />
              </div>
              {!locked && (
                <Button type="submit" disabled={busy}>
                  Prüfen
                </Button>
              )}
            </Row>
            {task.kind === 'word' && !locked && (
              <Accents role="group" aria-label="Sonderzeichen">
                {ACCENTS.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setAnswer(answer + ch)}
                  >
                    {ch}
                  </button>
                ))}
              </Accents>
            )}
          </Stack>
        </form>
      )}

      {showHint && (
        <Muted>
          <Icon of={Lightbulb} size={16} /> {task.hint}
        </Muted>
      )}
      {state === 'retry' && (
        <Feedback $ok={false}>
          <strong>Noch nicht ganz.</strong>
          <span>{task.appHint || 'Schau nochmals genau hin und versuch es ein zweites Mal.'}</span>
        </Feedback>
      )}
      {state === 'ask' && note && <Muted>{note}</Muted>}
      {state === 'right' && (
        <Feedback $ok>
          <strong>Richtig! +{task.stars ?? 0} Sterne</strong>
          <span>{task.explain}</span>
        </Feedback>
      )}
      {state === 'shown' && (
        <Feedback $ok={false}>
          <strong>Lösung: {task.solution}</strong>
          <span>{task.explain}</span>
        </Feedback>
      )}

      <Row>
        {locked && (
          <Button autoFocus disabled={busy} onClick={() => void next()}>
            {view!.hasNext ? 'Weiter' : 'Fertig'}
          </Button>
        )}
        {!locked && !showHint && task.hint && (
          <Button $variant="ghost" onClick={() => setShowHint(true)}>
            <Icon of={Lightbulb} size={18} /> Tipp
          </Button>
        )}
        <Button
          $variant="ghost"
          onClick={() =>
            ibis.ibisSay(
              profile.id,
              `Ich verstehe diese Aufgabe nicht: «${task.question.map((p) => (typeof p === 'string' ? p : p.big)).join('')}». Erklär sie mir anders, ohne die Lösung zu verraten.`,
              ibisPageName('practice'),
            )
          }
        >
          <Icon of={MessageCircleQuestion} size={18} /> Ich verstehe es nicht
        </Button>
      </Row>
    </Sheet>
  );
}
