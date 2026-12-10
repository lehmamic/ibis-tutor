// Tutor.tsx – "Mit Ibis üben": Ibis (Claude) leads the whole session.
//
// This page decides nothing by itself. It shows what Ibis puts on the screen (src/main/ibis/)
// and sends what you do back: your answer, «Hilfe» or «Fertig für heute». Questions go to the Ibis panel.
// Whether an answer is right is checked by the engine room, not by Claude.
import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { PracticeStart, TutorAction } from '../../../shared/contracts/inputs.ts';
import type { TutorView } from '../../../shared/views/ibis.ts';
import { practicePage, repeatStart } from '../../../shared/views/topics.ts';
import { Check, Icon, Lightbulb, Send, Star, Timer } from '../components/Icon.tsx';
import { Graphic, Ibis } from '../components/Pictures.tsx';
import { Button, Dot, Eyebrow, Muted, Notice, Row, Sheet, Spread, Stack } from '../components/ui.styled.tsx';
import { goTo, ibis, useIbisView, useKid } from '../store.tsx';
import { LevelBoxes } from './pages.styled.tsx';
import {
  ACCENTS,
  Accents,
  AskRow,
  Choices,
  CoachBubble,
  CoachDots,
  CoachRow,
  Feedback,
  Progress,
  QuestionText,
} from './practice.styled.tsx';

// Start a session and open the page. Without a subject, Ibis chooses one. With a step, it counts in the plan.
// With a topic, the session stays inside that topic. wholeSubject: the kid chose the whole subject because the
// step's scope has nothing yet (shared/topics.ts, practiceScope).
export async function startTutor(
  kidId: string,
  subjectId?: string,
  stepId?: string,
  mode: 'learn' | 'test' = 'learn',
  topicId?: string,
  wholeSubject = false,
): Promise<string | null> {
  return startWith(kidId, {
    subjectId,
    stepId,
    mode,
    ...(topicId ? { topicId } : {}),
    ...(wholeSubject ? { wholeSubject } : {}),
  });
}
export async function startWith(kidId: string, start: PracticeStart): Promise<string | null> {
  const r = await ibis.practiceStart(kidId, start);
  if (failed(r)) return r.error;
  goTo('tutor');
  return null;
}

export function Tutor() {
  const { profile, reload } = useKid();
  const view = useIbisView()?.practice;
  useEffect(() => {
    if (view?.status === 'done') void reload();
  }, [view?.status, reload]);
  if (!view) return <NoSession />;
  return <Screen view={view} act={(a) => ibis.practiceAct(profile.id, a)} />;
}

function NoSession() {
  const { profile } = useKid();
  const [error, setError] = useState('');
  return (
    <Sheet style={{ maxWidth: 560 }}>
      <Row>
        <Ibis size={56} />
        <h2>Gerade übst du nicht mit Ibis.</h2>
      </Row>
      <Row>
        <Button onClick={async () => setError((await startTutor(profile.id)) || '')}>Ibis, was übe ich heute?</Button>
        <Button $variant="ghost" onClick={() => goTo('practice')}>
          Fach selbst wählen
        </Button>
      </Row>
      {error && <Notice $tone="warm">{error}</Notice>}
    </Sheet>
  );
}

// The task area. Ibis talks in the panel on the right (IbisPanel), not here.
function Screen({ view, act }: { view: TutorView; act: (a: TutorAction) => void }) {
  const { profile } = useKid();
  const [retryError, setRetryError] = useState('');
  const busy = view.status === 'starting' || view.status === 'thinking';
  return (
    <Stack>
      <Spread>
        <h1>
          {view.subject && <Dot $color={view.subject.color} />}
          {view.mode === 'test' ? 'Probeprüfung ' : ''}
          {view.subject ? view.subject.name : 'Üben'}
          {view.mode === 'test' ? '' : ' mit Ibis'}
        </h1>
        <Row>
          {view.mode === 'test' && view.status !== 'done' && view.startedAt && <Clock since={view.startedAt} />}
          {view.mode !== 'test' && (
            <strong style={{ color: 'var(--orange)', display: 'inline-flex', gap: 6, alignItems: 'center' }}>
              <Icon of={Star} size={18} /> {view.stars}
            </strong>
          )}
          {view.status !== 'done' && (
            <Button $small $variant="ghost" onClick={() => act({ type: 'stop' })}>
              Fertig für heute
            </Button>
          )}
        </Row>
      </Spread>
      {view.results.length > 0 && (
        <Progress
          aria-label={`${view.results.filter(Boolean).length} von ${view.results.length} beim ersten Versuch richtig`}
        >
          {view.results.map((ok, i) => (
            <i key={i} data-state={ok ? 'ok' : 'no'} />
          ))}
          {view.task && view.task.state !== 'right' && view.task.state !== 'shown' && <i data-state="now" />}
        </Progress>
      )}
      {view.status === 'failed' && (
        <Notice $tone="warm">
          {view.error || 'Ibis ist gerade nicht da.'} Du kannst trotzdem weiterüben.{' '}
          <Row style={{ marginTop: 8 }}>
            {/* both from how it was started (shared/topics.ts): the same step, goal, topic or subject, never wider */}
            {view.subject && (
              <Button
                $small
                onClick={() =>
                  goTo(practicePage(repeatStart({ ...view, subjectId: view.subject!.id }), view.subject!.id))
                }
              >
                Ohne Ibis üben
              </Button>
            )}
            <Button
              $small
              $variant="ghost"
              onClick={async () =>
                setRetryError(
                  (await startWith(profile.id, repeatStart({ ...view, subjectId: view.subject?.id }))) || '',
                )
              }
            >
              Nochmals versuchen
            </Button>
          </Row>
          {retryError && (
            <Muted $small role="alert">
              {retryError}
            </Muted>
          )}
        </Notice>
      )}
      {view.status !== 'failed' && <Coach view={view} busy={busy} />}
      {view.status === 'done' ? (
        <End view={view} />
      ) : view.task ? (
        <TaskCard key={view.task.shownId} view={view} act={act} busy={busy} />
      ) : (
        view.status !== 'failed' && (
          <Sheet>
            <Muted>Ibis sucht die passende Aufgabe für dich aus …</Muted>
          </Sheet>
        )
      )}
      {view.status !== 'done' && view.status !== 'failed' && view.mode !== 'test' && <Ask act={act} />}
    </Stack>
  );
}

// Ibis right next to the task: one speech bubble with its latest message (a new one replaces the old one).
// Screen readers read it as one polite status message.
function Coach({ view, busy }: { view: TutorView; busy: boolean }) {
  return (
    <CoachRow>
      <Ibis size={56} />
      <div role="status" aria-live="polite" aria-atomic="true">
        {busy && !view.coach ? (
          <CoachBubble>
            <CoachDots aria-label="Ibis denkt nach">
              <i />
              <i />
              <i />
            </CoachDots>
          </CoachBubble>
        ) : view.coach ? (
          <CoachBubble key={view.coach.id}>
            {view.kidQuestion && busy && <small>Du: {view.kidQuestion}</small>}
            {view.coach.text}
            {busy && (
              <>
                <br />
                <CoachDots aria-label="Ibis denkt nach">
                  <i />
                  <i />
                  <i />
                </CoachDots>
              </>
            )}
          </CoachBubble>
        ) : null}
      </div>
    </CoachRow>
  );
}

// A question about the task goes to Ibis; the answer comes in the bubble above.
function Ask({ act }: { act: (a: TutorAction) => void }) {
  const [question, setQuestion] = useState('');
  return (
    <AskRow
      onSubmit={(e) => {
        e.preventDefault();
        if (question.trim()) {
          act({ type: 'message', text: question });
          setQuestion('');
        }
      }}
    >
      <input
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder="Frag Ibis etwas zur Aufgabe …"
        aria-label="Frage an Ibis"
        maxLength={300}
      />
      <Button type="submit" $small $variant="ghost" aria-label="Frage senden">
        <Icon of={Send} size={18} />
      </Button>
    </AskRow>
  );
}

function TaskCard({ view, act, busy }: { view: TutorView; act: (a: TutorAction) => void; busy: boolean }) {
  const task = view.task!;
  const [answer, setAnswer] = useState('');
  const over = task.state === 'right' || task.state === 'shown' || task.state === 'answered';
  const send = (text: string) => {
    if (!over && text.trim()) {
      act({ type: 'answer', text });
      setAnswer('');
    }
  };

  return (
    <Sheet>
      <Spread>
        <Eyebrow>{task.topic}</Eyebrow>
        {task.level > 0 && (
          <LevelBoxes title={'Stufe ' + task.level}>
            {[1, 2, 3, 4, 5].map((k) => (
              <i key={k} data-on={k <= task.level} />
            ))}
          </LevelBoxes>
        )}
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

      {task.kind === 'choice' ? (
        <Choices>
          {task.choices?.map((c) => (
            <button key={c} type="button" disabled={over} onClick={() => send(c)}>
              {c}
            </button>
          ))}
        </Choices>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(answer);
          }}
        >
          <Stack $gap="8px">
            <Row>
              <div style={{ flex: 1, minWidth: 200 }}>
                <input
                  autoFocus
                  value={answer}
                  disabled={over}
                  onChange={(e) => setAnswer(e.target.value)}
                  aria-label="Antwort"
                  autoComplete="off"
                  spellCheck={false}
                  inputMode={task.kind === 'number' ? 'decimal' : 'text'}
                />
              </div>
              {!over && <Button type="submit">Prüfen</Button>}
            </Row>
            {task.kind === 'word' && !over && (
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

      {task.state === 'retry' && (
        <Feedback $ok={false}>
          <strong>Noch nicht ganz.</strong>
          {task.appHint && <span>{task.appHint}</span>}
        </Feedback>
      )}
      {task.state === 'right' && (
        <Feedback $ok>
          <strong>Richtig!</strong>
          {task.explain && <span>{task.explain}</span>}
        </Feedback>
      )}
      {task.state === 'shown' && (
        <Feedback $ok={false}>
          <strong>Lösung: {task.solution}</strong>
          {task.explain && <span>{task.explain}</span>}
        </Feedback>
      )}
      {task.state === 'answered' && (
        <Muted>
          <Icon of={Check} size={16} /> Gespeichert. Die Auflösung kommt am Schluss.
        </Muted>
      )}

      <Row>
        {!over && view.mode !== 'test' && (
          <Button $variant="ghost" disabled={busy} onClick={() => act({ type: 'help' })}>
            <Icon of={Lightbulb} size={18} /> Hilfe
          </Button>
        )}
        {over && <Muted $small>{busy ? 'Ibis überlegt, was als Nächstes kommt …' : ''}</Muted>}
      </Row>
    </Sheet>
  );
}

function End({ view }: { view: TutorView }) {
  const right = view.results.filter(Boolean).length;
  return (
    <Sheet>
      <Row>
        <Ibis size={56} />
        <div>
          <Eyebrow>Geschafft</Eyebrow>
          <h2>
            {right} von {view.results.length} beim ersten Versuch
          </h2>
        </div>
      </Row>
      <p style={{ color: 'var(--orange)', fontWeight: 700 }}>
        <Icon of={Star} size={18} /> +{view.stars} Sterne
      </p>
      {view.summary && <Muted>{view.summary}</Muted>}
      {view.review && (
        <Stack $gap="6px">
          <h3>Deine Antworten</h3>
          {view.review.map((r, i) => (
            <Feedback key={i} $ok={r.correct}>
              <strong>
                {i + 1}. {r.question}
              </strong>
              <span>
                Deine Antwort: {r.given || '–'}
                {r.correct ? ' · richtig' : ` · richtig wäre: ${r.solution}`}
              </span>
            </Feedback>
          ))}
        </Stack>
      )}
      <Row>
        <Button onClick={() => goTo('overview')}>Zur Übersicht</Button>
        <Button $variant="ghost" onClick={() => goTo('practice')}>
          Weiter üben
        </Button>
      </Row>
    </Sheet>
  );
}

// How long the practice test has been running (like the clock in a real exam).
function Clock({ since }: { since: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const seconds = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  return (
    <strong aria-label="Zeit" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
      <Icon of={Timer} size={18} /> {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </strong>
  );
}
