import { useEffect, useRef, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { inDays, pretty } from '../../../shared/contracts/dates.ts';
import type { PracticeStart } from '../../../shared/contracts/inputs.ts';
import type { Subject } from '../../../shared/views/kids.ts';
import type { PlanGoalView } from '../../../shared/views/plan.ts';
import type { PracticeEndView, PracticeView } from '../../../shared/views/practice.ts';
import type { Topic } from '../../../shared/views/topics.ts';
import { Fold } from '../components/Fold.tsx';
import { FormDiff } from '../components/FormDiff.tsx';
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
import { secureText } from '../components/LearningState.tsx';
import { Graphic, Ibis } from '../components/Pictures.tsx';
import { MismatchButton, OriginalCrop, TracedNote } from '../components/representation/FigureFeedback.tsx';
import { FigureForm } from '../components/representation/FigureForm.tsx';
import { Representation } from '../components/representation/Representation.tsx';
import { Difficulty, RewardParts } from '../components/Rewards.tsx';
import { SchoolWay } from '../components/SchoolWay.tsx';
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
import { goTo, ibis, ibisPageName, useKid, useRewards } from '../store.tsx';
import { type TopicStats, useTopicStats } from '../topicStats.ts';
import { PlanHead, SubjectCard } from './pages.styled.tsx';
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

export function Practice({ subjectId, focus }: { subjectId?: string; focus?: string }) {
  const { profile, subjects, plan, goals, allTopics, topicOf, scopes } = useKid();
  const [mode, setMode] = useState<'mixed' | 'flashcards' | null>(null);
  const [error, setError] = useState('');
  const [wide, setWide] = useState(false);
  const step = focus ? plan.find((s) => s.id === focus) : undefined;
  const goal = focus && !step ? goals.find((g) => g.id === focus && g.status === 'active') : undefined;
  const topic = focus && !step && !goal ? topicOf(focus) : undefined;
  const at = step?.subject ?? goal?.subject ?? topic?.subject ?? subjectId;
  const here = step?.id ?? goal?.id ?? topic?.id;
  useEffect(() => {
    if (here && (at !== subjectId || here !== focus)) goTo(`practice/${at}/${here}`);
  }, [at, here, subjectId, focus]);
  const subject = subjects.find((s) => s.id === at);
  const whole = at ? scopes.subjects[at] : undefined;
  const area =
    (step ? scopes.steps[step.id] : goal ? scopes.goals[goal.id] : topic ? scopes.topics[topic.id] : whole) ?? whole;
  const scope = area?.topicIds ?? [];
  const use = step?.kind === 'flashcards' ? 'flashcards' : 'screen';
  const thin = {
    ibis: !!area?.ways[use].widen,
    mixed: !!area?.ways.mixed.widen,
    flashcards: !!area?.ways.flashcards.widen,
  };
  const ways = { ibis: use, mixed: 'mixed', flashcards: 'flashcards' } as const;
  const enough = (way: keyof typeof thin) => !!(wide && thin[way] ? whole : area)?.ways[ways[way]].enough;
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
    const hasTasks = enough('mixed'),
      hasWords = enough('flashcards');
    const ibisOk = enough('ibis');
    const names = scope
      .map((id) => allTopics.find((t) => t.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    const methodNames = area?.methods.join(', ');
    const anyThin = thin.ibis || thin.mixed || thin.flashcards;
    const subjectEmpty = !whole?.ways[use].enough;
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
            <Muted $small>
              So viele Aufgaben, wie in deine Lernzeit passen{methodNames && ` · ${methodNames}`}. Die App wählt, was
              drankommt.
            </Muted>
          </SubjectCard>
          <SubjectCard disabled={!hasWords} onClick={() => setMode('flashcards')}>
            <h3>Wörter im Karteikasten</h3>
            <Muted $small>So viele Wörter, wie in deine Lernzeit passen. Was du nicht weisst, kommt bald wieder.</Muted>
          </SubjectCard>
        </Grid>
        {error && <Notice $tone="warm">{error}</Notice>}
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
                  : 'keine Wörter für den Karteikasten'}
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

function Overview({ onIbis, error }: { onIbis: () => void; error: string }) {
  const { subjects, topics, goals, scopes } = useKid();
  const stats = useTopicStats();
  const hasContent = (id: string) => scopes.subjects[id]?.empty === false;
  const shown = subjects.filter((s) => hasContent(s.id) || topics.some((t) => t.subject === s.id));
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
          const tiles = own.filter(stats.isTile).sort((a, b) => stats.lastActive(b).localeCompare(stats.lastActive(a)));
          const earlier = own.filter((t) => !tiles.includes(t)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
          return (
            <SubjectBand key={s.id} aria-label={s.name}>
              <header>
                <div>
                  <h2>
                    <TitleDot $color={s.color} />
                    {s.name}
                  </h2>
                  {!!scopes.subjects[s.id]?.learning.total && (
                    <Muted $small>{secureText(scopes.subjects[s.id].learning)}</Muted>
                  )}
                </div>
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

function GoalTile({ goal }: { goal: PlanGoalView }) {
  const { subjects, scopes } = useKid();
  const subject = subjects.find((s) => s.id === goal.subject)!;
  const topics = useGoalTopics(goal);
  const empty = scopes.goals[goal.id]?.empty ?? true;
  const days = goal.inDays ?? null;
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
        {subject.name} ›{' '}
        {topics.length
          ? topics.map((t) => t.name).join(', ')
          : goal.scope.limit && !goal.limitOpen
            ? 'Eingrenzung: ' + goal.scope.limit.text
            : 'ganzes Fach'}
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

function TopicTile({ topic, color, stats }: { topic: Topic; color: string; stats: TopicStats }) {
  const nTasks = stats.ofTopic(topic).length,
    nWords = stats.wordsOf(topic).length;
  const rate = stats.rate(topic);
  const empty = !nTasks && !nWords;
  const exam = stats.nextExam(topic);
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
            {exam.title} · {inDays(exam.inDays)}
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
  const rewards = useRewards();
  const [view, setView] = useState<PracticeView | null | undefined>(undefined);
  const [end, setEnd] = useState<PracticeEndView | null>(null);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState('');
  const [note, setNote] = useState('');
  const [hintsShown, setHintsShown] = useState(0);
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
    // Why: closing the window runs no React cleanup, so beforeunload ends the practice as well.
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
      setHintsShown(0);
      return;
    }
    open.current = false;
    const done = await ibis.aloneFinish(profile.id);
    setBusy(false);
    if (failed(done)) {
      setError(done.error);
      return;
    }
    setEnd(done ?? { right: 0, total: 0, stars: 0, reward: [] });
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
        {rewards && (
          <>
            <p style={{ color: 'var(--orange)', fontWeight: 700 }}>
              <Icon of={Star} size={18} /> +{end.stars} Sterne
            </p>
            <RewardParts parts={end.reward} />
          </>
        )}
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
  const hints = task.hints ?? [];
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
        {mode === 'mixed' && <Difficulty level={task.level} />}
      </Spread>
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
      {task.graphic && <TracedNote />}
      {task.representation && task.kind !== 'representation' && <Representation scene={task.representation} locked />}
      {task.original && <OriginalCrop key={task.taskId} kidId={profile.id} taskId={task.taskId} />}

      {task.kind === 'representation' && task.representation ? (
        <FigureForm
          key={view!.index}
          scene={task.representation}
          locked={locked}
          busy={busy}
          wrong={task.wrongFields}
          onSubmit={(given) => void check(given)}
        />
      ) : task.kind === 'choice' ? (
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

      <div role="status">
        {hints.slice(0, hintsShown).map((hint, i) => (
          <Muted key={i}>
            <Icon of={Lightbulb} size={16} /> {hint}
          </Muted>
        ))}
      </div>
      {state === 'retry' && (
        <Feedback $ok={false}>
          <strong>Noch nicht ganz.</strong>
          <span>{task.appHint || 'Schau nochmals genau hin und versuch es ein zweites Mal.'}</span>
        </Feedback>
      )}
      {state === 'ask' && note && <Muted>{note}</Muted>}
      {state === 'right' && (
        <Feedback $ok>
          <strong>{rewards ? `Richtig! +${task.stars ?? 0} Sterne` : 'Richtig!'}</strong>
          {task.note && <span>{task.note}</span>}
          {task.diff && <FormDiff diff={task.diff} />}
          <span>{task.explain}</span>
          <SchoolWay way={task.schoolWay} />
        </Feedback>
      )}
      {state === 'shown' && (
        <Feedback $ok={false}>
          <strong>Lösung: {task.solution}</strong>
          <span>{task.explain}</span>
          <SchoolWay way={task.schoolWay} />
        </Feedback>
      )}

      <Row>
        {locked && (
          <Button autoFocus disabled={busy} onClick={() => void next()}>
            {view!.hasNext ? 'Weiter' : 'Fertig'}
          </Button>
        )}
        {!locked && hintsShown < hints.length && (
          <Button $variant="ghost" onClick={() => setHintsShown(hintsShown + 1)}>
            <Icon of={Lightbulb} size={18} /> {hintsShown ? 'Nächster Tipp' : 'Tipp'}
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
      {locked && (task.representation || task.graphic || task.original) && (
        <MismatchButton key={task.taskId} kidId={profile.id} taskId={task.taskId} by="kid" />
      )}
    </Sheet>
  );
}
