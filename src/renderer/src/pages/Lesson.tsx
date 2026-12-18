import { useEffect, useRef, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { LessonBlockView, LessonFeedback, LessonView } from '../../../shared/views/lessons.ts';
import { AnswerField } from '../components/AnswerField.tsx';
import { BookA, BookOpen, CircleCheck, Icon, Lightbulb, Lock } from '../components/Icon.tsx';
import { Representation } from '../components/representation/Representation.tsx';
import { QuestionParts, SpeakButton } from '../components/SpeakButton.tsx';
import { ChoiceCell } from '../components/speech.styled.tsx';
import { Button, Eyebrow, Muted, Row, Sheet } from '../components/ui.styled.tsx';
import { scrollToFocus } from '../scrollToFocus.ts';
import { goTo, ibis, useKid } from '../store.tsx';
import { Block, Course, Example, Goal, Head, Locked, QuestionBox, RuleBox, Source } from './lesson.styled.tsx';
import { Choices, Feedback, QuestionText } from './practice.styled.tsx';

type Question = Extract<LessonBlockView, { type: 'question' }>;

function QuestionBlock({
  block,
  subjectId,
  number,
  total,
  onAnswer,
}: {
  block: Question;
  subjectId: string;
  number: number;
  total: number;
  onAnswer: (answer: string) => Promise<LessonFeedback | string>;
}) {
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<LessonFeedback | null>(null);
  const [error, setError] = useState('');
  const solved = block.solved || !!feedback?.correct;
  const check = async (given: string) => {
    if (!given.trim() || solved) return;
    setBusy(true);
    const result = await onAnswer(given);
    setBusy(false);
    if (typeof result === 'string') setError(result);
    else {
      setError('');
      setFeedback(result);
    }
  };
  return (
    <QuestionBox data-solved={solved} aria-label={`Frage ${number} von ${total}`}>
      <Eyebrow>
        Frage {number} von {total}
      </Eyebrow>
      <QuestionText>
        <QuestionParts parts={block.question} subjectId={subjectId} />
      </QuestionText>
      {block.kind === 'choice' ? (
        <Choices>
          {block.choices?.map((c) => (
            <ChoiceCell key={c}>
              <button type="button" disabled={solved || busy} onClick={() => void check(c)}>
                {c}
              </button>
              <SpeakButton lang={block.answerLang} lines={[{ text: c }]} subjectId={subjectId} />
            </ChoiceCell>
          ))}
        </Choices>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void check(answer);
          }}
        >
          <AnswerField
            value={answer}
            onChange={setAnswer}
            kind={block.kind === 'number' ? 'number' : 'word'}
            subjectId={subjectId}
            answerLang={block.answerLang}
            disabled={solved}
          >
            {!solved && (
              <Button type="submit" disabled={busy}>
                Prüfen
              </Button>
            )}
          </AnswerField>
        </form>
      )}
      <div role="status">
        {feedback && (
          <Feedback $ok={feedback.correct}>
            <strong>{feedback.correct ? 'Richtig!' : 'Noch nicht. Versuch es nochmals.'}</strong>
            {feedback.correct && <span>{feedback.explain}</span>}
          </Feedback>
        )}
        {block.solved && !feedback && (
          <Muted>
            <Icon of={CircleCheck} size={16} /> Gelöst
          </Muted>
        )}
        {error && <Muted>{error}</Muted>}
      </div>
      <Source>Quelle: {block.source}</Source>
    </QuestionBox>
  );
}

export const openGlossary = (subjectId: string, term?: string) => {
  const route = `glossary/${subjectId}`;
  goTo(route);
  if (term) scrollToFocus(route, term);
};

export function ContentBlock({ block, subjectId }: { block: Exclude<LessonBlockView, Question>; subjectId: string }) {
  switch (block.type) {
    case 'text':
      return (
        <Block>
          <p>
            {block.text}
            <SpeakButton lang={block.lang} lines={[{ text: block.text }]} subjectId={subjectId} />
          </p>
          <Source>Quelle: {block.source}</Source>
        </Block>
      );
    case 'rule':
      return (
        <RuleBox>
          <p>
            <Icon of={Lightbulb} size={18} /> {block.text}
            <SpeakButton lang={block.lang} lines={[{ text: block.text }]} subjectId={subjectId} />
          </p>
          <Source>Quelle: {block.source}</Source>
        </RuleBox>
      );
    case 'example':
      return (
        <Example>
          <strong>
            Beispiel: {block.problem}
            <SpeakButton lang={block.lang} lines={[{ text: block.problem }]} subjectId={subjectId} />
          </strong>
          <ol>
            {block.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          <p>
            Ergebnis: <strong>{block.result}</strong>
          </p>
          <Source>Quelle: {block.source}</Source>
        </Example>
      );
    case 'picture':
      return (
        <Block>
          <Representation scene={block.scene} locked />
          <p>{block.caption}</p>
          <Source>Quelle: {block.source}</Source>
        </Block>
      );
    case 'glossary':
      return (
        <Block>
          <p>
            <strong>{block.term}:</strong> {block.definition}
          </p>
          {block.text && <Muted>{block.text}</Muted>}
          <Row>
            <Button
              $small
              $variant="quiet"
              aria-label={`«${block.term}» im Glossar zeigen`}
              onClick={() => openGlossary(subjectId, block.term)}
            >
              <Icon of={BookA} size={16} /> Im Glossar
            </Button>
          </Row>
        </Block>
      );
    case 'lesson':
      return (
        <Block>
          <p>{block.text}</p>
          <Row>
            <Button $variant="ghost" onClick={() => goTo(`lesson/${block.lessonId}`)}>
              <Icon of={BookOpen} size={18} /> {block.title}
            </Button>
          </Row>
        </Block>
      );
  }
}

export function Lesson({ lessonId }: { lessonId?: string }) {
  const { profile, reload } = useKid();
  const [lesson, setLesson] = useState<LessonView | null>(null);
  const [error, setError] = useState('');
  const [finished, setFinished] = useState(false);
  const shown = useRef(0);
  const course = useRef<HTMLElement>(null);

  const load = async () => {
    if (!lessonId) return;
    const view = await ibis.getLesson(profile.id, lessonId);
    if (failed(view)) setError(view.error);
    else setLesson(view);
  };
  useEffect(() => {
    shown.current = 0;
    setLesson(null);
    setFinished(false);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only for another lesson or kid
  }, [lessonId, profile.id]);
  useEffect(() => {
    if (!lesson) return;
    const blocks = course.current?.querySelectorAll('[data-block]');
    // Why: after a right answer the next part appears; the focus moves there, so the kid reads on.
    if (shown.current && blocks && blocks.length > shown.current)
      (blocks[shown.current] as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'start' });
    shown.current = blocks?.length ?? 0;
  }, [lesson]);

  if (error)
    return (
      <Sheet>
        <Muted>{error}</Muted>
        <Row>
          <Button onClick={() => goTo('subjects')}>Zu den Fächern</Button>
        </Row>
      </Sheet>
    );
  if (!lesson) return null;
  const answer = (block: number) => async (given: string) => {
    const r = await ibis.answerLesson(profile.id, lesson.id, block, given);
    if (failed(r)) return r.error;
    if (r.correct) await load();
    return r;
  };
  const finish = async () => {
    const r = await ibis.finishLesson(profile.id, lesson.id);
    if (failed(r)) setError(r.error);
    else {
      setFinished(true);
      void reload();
    }
  };
  let number = 0;
  return (
    <Sheet>
      <Course ref={course}>
        <Head>
          <Eyebrow>
            <Icon of={BookOpen} size={16} /> Lektion · {lesson.topic}
          </Eyebrow>
          <h1>{lesson.title}</h1>
          <Goal>
            <dt>Ziel</dt>
            <dd>{lesson.objective}</dd>
            <dt>Wozu</dt>
            <dd>{lesson.purpose}</dd>
            <dt>Danach</dt>
            <dd>kannst du {lesson.afterwards}</dd>
          </Goal>
        </Head>
        {lesson.blocks.map((block, i) => (
          <div key={i} data-block>
            {block.type === 'question' ? (
              <QuestionBlock
                key={`${lesson.id}/${block.block}`}
                block={block}
                subjectId={lesson.subject}
                number={++number}
                total={lesson.questions}
                onAnswer={answer(block.block)}
              />
            ) : (
              <ContentBlock block={block} subjectId={lesson.subject} />
            )}
          </div>
        ))}
        {lesson.hidden > 0 && (
          <Locked>
            <Icon of={Lock} size={16} /> Beantworte die Frage richtig, dann geht es weiter.
          </Locked>
        )}
        {lesson.open === null && (
          <Block>
            {lesson.finished || finished ? (
              <Feedback $ok>
                <strong>Lektion geschafft!</strong>
                <span>Jetzt übst du das Thema, damit es hängen bleibt.</span>
              </Feedback>
            ) : (
              <Row>
                <Button onClick={() => void finish()}>
                  <Icon of={CircleCheck} size={18} /> Lektion abschliessen
                </Button>
              </Row>
            )}
          </Block>
        )}
        <Muted>Selber nachschauen: {lesson.mainSource}. Wenn etwas unklar ist, frag Ibis in der Spalte rechts.</Muted>
      </Course>
    </Sheet>
  );
}
