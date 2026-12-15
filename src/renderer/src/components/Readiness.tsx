import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { Goal } from '../../../shared/views/goals.ts';
import type { ReadinessTopicView, ReadinessView } from '../../../shared/views/plan.ts';
import { ibis, useKid } from '../store.tsx';
import { CircleCheck, CircleDashed, ClipboardCheck, Icon, TriangleAlert } from './Icon.tsx';
import { LearningState } from './LearningState.tsx';
import { Muted, Pill, Row, Stack } from './ui.styled.tsx';

const RATING: Record<NonNullable<ReadinessTopicView['selfRating']>['level'], string> = {
  known: 'kann ich',
  unsure: 'unsicher',
  new: 'neu',
};

const MISSING: Record<ReadinessView['missing'][number], string> = {
  practise: 'noch nicht alles geübt',
  blocks: 'Stolpersteine offen',
  practiceTest: 'Probeprüfung fehlt',
  secure: 'noch nicht alles sicher',
};

export function useReadiness(): Record<string, ReadinessView> {
  const { profile, plan } = useKid();
  const [readiness, setReadiness] = useState<Record<string, ReadinessView>>({});
  useEffect(() => {
    let live = true;
    void ibis.planReadiness(profile.id).then((r) => {
      if (live && !failed(r)) setReadiness(r);
    });
    return () => {
      live = false;
    };
  }, [profile.id, plan]);
  return readiness;
}

function Comparison({ topic }: { topic: ReadinessTopicView }) {
  if (!topic.selfRating) return null;
  const { right, total } = topic.recent;
  const answers = total ? `${right} von ${total} richtig` : 'noch keine Antworten';
  return (
    <Muted $small>
      {topic.topic}: Du sagst «{RATING[topic.selfRating.level]}» · Übungen: {answers}
      {topic.selfRating.fits === false && ' – passt das zusammen?'}
    </Muted>
  );
}

const LABEL: Record<Goal['kind'], string> = { exam: 'Bereit für die Prüfung?', topic: 'Wie weit bist du?' };

export function Readiness({
  readiness,
  kind,
  color,
}: {
  readiness: ReadinessView;
  kind: Goal['kind'];
  color?: string;
}) {
  const test = readiness.practiceTest;
  return (
    <Stack $gap="var(--space-1)" aria-label={LABEL[kind]}>
      <Row>
        {readiness.enough ? (
          <Pill $tone="good">
            <Icon of={CircleCheck} size={14} /> bereit
          </Pill>
        ) : (
          <Pill>
            <Icon of={CircleDashed} size={14} /> noch nicht bereit:{' '}
            {readiness.missing.map((m) => MISSING[m]).join(', ')}
          </Pill>
        )}
        {readiness.blocks > 0 && (
          <Pill $tone="warn">
            <Icon of={TriangleAlert} size={14} /> {readiness.blocks} Stolpersteine
          </Pill>
        )}
        {test && (
          <Pill>
            <Icon of={ClipboardCheck} size={14} /> Probeprüfung: {test.right} von {test.total} richtig
          </Pill>
        )}
      </Row>
      <LearningState state={readiness} label={`${readiness.neverPractised} nie geübt`} color={color} />
      {readiness.topics.map((t) => (
        <Comparison key={t.topicId} topic={t} />
      ))}
    </Stack>
  );
}
