import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { PracticeStart, TutorAction } from '../../../shared/contracts/inputs.ts';
import type { TutorTaskView, TutorView } from '../../../shared/views/ibis.ts';
import { AnswerField } from '../components/AnswerField.tsx';
import { FormDiff } from '../components/FormDiff.tsx';
import { ArrowRight, Check, Icon, Lightbulb, Send, Star, Timer, X } from '../components/Icon.tsx';
import { ListenPanel } from '../components/ListenPanel.tsx';
import { Graphic, Ibis } from '../components/Pictures.tsx';
import { FigureForm } from '../components/representation/FigureForm.tsx';
import { Representation } from '../components/representation/Representation.tsx';
import { Difficulty, RewardParts } from '../components/Rewards.tsx';
import { SchoolWay } from '../components/SchoolWay.tsx';
import { QuestionParts, SpeakButton } from '../components/SpeakButton.tsx';
import { ChoiceCell } from '../components/speech.styled.tsx';
import { Button, Dot, Eyebrow, Muted, Notice, Row, Sheet, Spread, Stack } from '../components/ui.styled.tsx';
import { practicePage } from '../lib/practicePage.ts';
import { noVoiceText, useSpeaker } from '../lib/speech.ts';
import { goTo, ibis, useIbisView, useKid, useRewards } from '../store.tsx';
import {
  AnswerLine,
  AskRow,
  Choices,
  CoachBubble,
  CoachDots,
  CoachRow,
  Feedback,
  IbisNote,
  ModelFigure,
  Progress,
  QuestionText,
} from './practice.styled.tsx';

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

function Screen({ view, act }: { view: TutorView; act: (a: TutorAction) => void }) {
  const { profile } = useKid();
  const rewards = useRewards();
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
          {view.mode !== 'test' && rewards && (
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
            {view.subject && (
              <Button $small onClick={() => goTo(practicePage(view.again ?? {}, view.subject!.id))}>
                Ohne Ibis üben
              </Button>
            )}
            <Button
              $small
              $variant="ghost"
              onClick={async () => setRetryError((await startWith(profile.id, view.again ?? {})) || '')}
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
      <IbisVoice view={view} />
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

function Coach({ view, busy }: { view: TutorView; busy: boolean }) {
  const coach = view.coach;
  return (
    <CoachRow>
      <Ibis size={56} />
      <div role="status" aria-live="polite" aria-atomic="true">
        {busy && !coach ? (
          <CoachBubble>
            <CoachDots aria-label="Ibis denkt nach">
              <i />
              <i />
              <i />
            </CoachDots>
          </CoachBubble>
        ) : coach ? (
          <CoachBubble key={coach.id}>
            {view.kidQuestion && busy && <small>Du: {view.kidQuestion}</small>}
            {coach.text}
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

// Why outside the component: the page is drawn anew when the child comes back, and nothing is read aloud twice.
const spoken = new Set<string>();

function IbisVoice({ view }: { view: TutorView }) {
  const { say } = useSpeaker(view.subject?.id);
  const [note, setNote] = useState('');
  const { speech } = view;
  const key = speech && `${view.id}/${speech.id}`;
  useEffect(() => {
    if (!speech || !key || spoken.has(key)) return;
    spoken.add(key);
    void say(speech).then((result) => setNote(result === 'noVoice' ? noVoiceText(speech.lang) : ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each text is read aloud once, by its number
  }, [key]);
  return note ? <Muted $small>{note}</Muted> : null;
}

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
      act({ type: 'answer', text, shownId: task.shownId });
      setAnswer('');
    }
  };

  const solutionSound = task.solution && (
    <SpeakButton
      lang={task.answerLang}
      lines={[{ text: task.solution ?? '' }]}
      what="Lösung"
      subjectId={view.subject?.id}
    />
  );
  return (
    <Sheet>
      <Spread>
        <Eyebrow>{task.topic}</Eyebrow>
        {task.level > 0 && <Difficulty level={task.level} />}
      </Spread>
      <QuestionText>
        <QuestionParts parts={task.question} subjectId={view.subject?.id} />
      </QuestionText>
      {task.listen && (
        <ListenPanel
          key={task.shownId}
          listen={task.listen}
          subjectId={view.subject?.id}
          kind="ibis"
          shownId={task.shownId}
        />
      )}
      {task.graphic && <Graphic graphic={task.graphic} />}
      {task.representation && task.kind !== 'representation' && <Representation scene={task.representation} locked />}
      {task.model && (
        <ModelFigure>
          <Representation scene={task.model.scene} locked />
          {task.model.caption && <figcaption>{task.model.caption}</figcaption>}
        </ModelFigure>
      )}

      {task.kind === 'representation' && task.representation ? (
        <FigureForm
          key={task.shownId}
          scene={task.representation}
          locked={over}
          wrong={task.wrongFields}
          onSubmit={(given) => send(given)}
        />
      ) : task.kind === 'choice' ? (
        <Choices>
          {task.choices?.map((c) => {
            const mark = choiceMark(task, c);
            return (
              <ChoiceCell key={c}>
                <button type="button" disabled={over} data-state={mark} onClick={() => send(c)}>
                  {mark && <Icon of={mark === 'right' ? Check : X} size={18} />}
                  {c}
                </button>
                <SpeakButton lang={task.answerLang} lines={[{ text: c }]} subjectId={view.subject?.id} />
              </ChoiceCell>
            );
          })}
        </Choices>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(answer);
          }}
        >
          <AnswerField
            autoFocus
            value={answer}
            onChange={setAnswer}
            kind={task.kind === 'number' ? 'number' : 'word'}
            subjectId={view.subject?.id}
            answerLang={task.answerLang}
            disabled={over}
          >
            {!over && <Button type="submit">Prüfen</Button>}
          </AnswerField>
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
          <strong>
            Richtig!{task.note && ` ${task.note}`}
            {solutionSound}
          </strong>
          {task.diff && <FormDiff diff={task.diff} />}
          {task.explain && <span>{task.explain}</span>}
          <SchoolWay way={task.schoolWay} />
        </Feedback>
      )}
      {task.state === 'shown' && (
        <Feedback $ok={false}>
          {task.given && (
            <AnswerLine $ok={false}>
              <Icon of={X} size={18} />
              <span>
                Deine Antwort: <s>{task.given}</s>
              </span>
            </AnswerLine>
          )}
          <AnswerLine $ok>
            <Icon of={Check} size={18} />
            <strong>Lösung: {task.solution}</strong>
            {solutionSound}
          </AnswerLine>
          {task.explain && <span>{task.explain}</span>}
          <SchoolWay way={task.schoolWay} />
          {task.notes?.map((note, i) => (
            <IbisNote key={i}>
              <Ibis size={28} />
              <span>{note}</span>
            </IbisNote>
          ))}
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
        {task.waiting ? (
          <Button autoFocus onClick={() => act({ type: 'next' })}>
            Weiter <Icon of={ArrowRight} size={18} />
          </Button>
        ) : (
          over && <Muted $small>{busy ? 'Ibis überlegt, was als Nächstes kommt …' : ''}</Muted>
        )}
      </Row>
    </Sheet>
  );
}

function choiceMark(task: TutorTaskView, choice: string): 'right' | 'wrong' | undefined {
  if (choice === task.solution) return 'right';
  if (choice === task.given) return 'wrong';
  return undefined;
}

function End({ view }: { view: TutorView }) {
  const rewards = useRewards();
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
      {rewards && (
        <>
          <p style={{ color: 'var(--orange)', fontWeight: 700 }}>
            <Icon of={Star} size={18} /> +{view.stars} Sterne
          </p>
          {view.reward && <RewardParts parts={view.reward} />}
        </>
      )}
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
