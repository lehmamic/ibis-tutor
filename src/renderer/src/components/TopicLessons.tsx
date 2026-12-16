import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { LessonListItem } from '../../../shared/views/lessons.ts';
import { goTo, ibis, useKid } from '../store.tsx';
import { BookOpen, CircleCheck, Icon } from './Icon.tsx';
import { Button, Muted, Pill, Row, Sheet, Stack } from './ui.styled.tsx';

const STATUS: Record<Exclude<LessonListItem['status'], 'ready'>, string> = {
  writing: 'Ibis schreibt sie',
  waiting: 'wartet auf die Eltern',
};

export function TopicLessons({ topicId }: { topicId: string }) {
  const { profile, inbox } = useKid();
  const [lessons, setLessons] = useState<LessonListItem[]>([]);
  useEffect(() => {
    void ibis.listLessons(profile.id, topicId).then((list) => setLessons(failed(list) ? [] : list));
  }, [profile.id, topicId, inbox]);
  if (!lessons.length) return null;
  return (
    <Sheet>
      <h2>Lektionen</h2>
      <Stack $gap="8px">
        {lessons.map((lesson) => (
          <Row key={lesson.id}>
            {lesson.status === 'ready' ? (
              <Button $variant="ghost" onClick={() => goTo(`lesson/${lesson.id}`)}>
                <Icon of={lesson.finished ? CircleCheck : BookOpen} size={18} /> {lesson.title}
              </Button>
            ) : (
              <>
                <Muted>{lesson.objective}</Muted>
                <Pill>{STATUS[lesson.status]}</Pill>
              </>
            )}
            {lesson.finished && <Pill $tone="good">geschafft</Pill>}
          </Row>
        ))}
      </Stack>
    </Sheet>
  );
}
