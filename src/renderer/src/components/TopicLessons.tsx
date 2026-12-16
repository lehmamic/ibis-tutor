import { useCallback, useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { LessonListItem } from '../../../shared/views/lessons.ts';
import { goTo, ibis, useAdults, useKid } from '../store.tsx';
import { BookOpen, CircleCheck, Icon } from './Icon.tsx';
import { Button, ErrorText, Muted, Pill, Row, Sheet, Stack } from './ui.styled.tsx';

const STATUS: Record<Exclude<LessonListItem['status'], 'ready'>, string> = {
  writing: 'Ibis schreibt sie',
  waiting: 'wartet auf die Eltern',
};

export function TopicLessons({ topicId }: { topicId: string }) {
  const adults = useAdults();
  const lessons = useLessons(topicId);
  if (!lessons.list.length) return null;
  return (
    <Sheet>
      <h2>Lektionen</h2>
      <LessonRows lessons={lessons} withdraw={adults} open />
    </Sheet>
  );
}

export function ParentsTopicLessons({ topicId }: { topicId: string }) {
  const lessons = useLessons(topicId);
  if (!lessons.list.length) return <Muted $small>Keine Lektionen.</Muted>;
  return <LessonRows lessons={lessons} withdraw />;
}

type Lessons = { list: LessonListItem[]; reload: () => Promise<void> };

function useLessons(topicId: string): Lessons {
  const { profile, inbox } = useKid();
  const [list, setList] = useState<LessonListItem[]>([]);
  const reload = useCallback(async () => {
    const r = await ibis.listLessons(profile.id, topicId);
    setList(failed(r) ? [] : r);
  }, [profile.id, topicId]);
  useEffect(() => {
    void reload();
  }, [reload, inbox]);
  return { list, reload };
}

function LessonRows({ lessons, withdraw, open }: { lessons: Lessons; withdraw: boolean; open?: boolean }) {
  return (
    <Stack $gap="var(--space-2)">
      {lessons.list.map((lesson) => (
        <Row key={lesson.id}>
          {lesson.status !== 'ready' ? (
            <>
              <Muted>{lesson.objective}</Muted>
              <Pill>{STATUS[lesson.status]}</Pill>
            </>
          ) : open ? (
            <Button $variant="ghost" onClick={() => goTo(`lesson/${lesson.id}`)}>
              <Icon of={lesson.finished ? CircleCheck : BookOpen} size={18} /> {lesson.title}
            </Button>
          ) : (
            <span>{lesson.title}</span>
          )}
          {lesson.finished && <Pill $tone="good">geschafft</Pill>}
          {withdraw && lesson.status === 'ready' && <WithdrawButton lesson={lesson} onDone={lessons.reload} />}
        </Row>
      ))}
    </Stack>
  );
}

function WithdrawButton({ lesson, onDone }: { lesson: LessonListItem; onDone: () => Promise<void> }) {
  const { profile } = useKid();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const withdraw = async () => {
    const r = await ibis.withdrawLesson(profile.id, lesson.id);
    if (failed(r)) return setError(r.error);
    setAsking(false);
    await onDone();
  };
  if (!asking)
    return (
      <Button
        $small
        $variant="quiet"
        aria-label={`Lektion «${lesson.title}» zurückziehen`}
        onClick={() => setAsking(true)}
      >
        Zurückziehen
      </Button>
    );
  return (
    <Row>
      <Button $small onClick={() => void withdraw()}>
        Ja, zurückziehen
      </Button>
      <Button $small $variant="quiet" onClick={() => setAsking(false)}>
        Abbrechen
      </Button>
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Row>
  );
}
