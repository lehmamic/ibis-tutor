import { useCallback, useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type {
  ReferenceBlockView,
  ReferenceList,
  ReferenceListItem,
  ReferenceView,
} from '../../../shared/views/lessons.ts';
import { goTo, ibis, useKid } from '../store.tsx';
import { BookA, Icon, StickyNote } from './Icon.tsx';
import { Button, ErrorText, Muted, Pill, Row, Sheet, Stack } from './ui.styled.tsx';

const PENDING: Record<NonNullable<ReferenceListItem['pending']>, string> = {
  writing: 'Ibis schreibt ihn',
  waiting: 'wartet auf die Eltern',
};

const EMPTY: ReferenceList = { mockExam: false, items: [] };

function blockText(block: ReferenceBlockView): string {
  switch (block.type) {
    case 'text':
    case 'rule':
      return block.text;
    case 'example':
      return `Beispiel: ${block.problem} → ${block.result}`;
    case 'picture':
      return `Bild: ${block.caption}`;
    case 'glossary':
      return `Begriff: ${block.term}`;
    case 'lesson':
      return `Lektion: ${block.title}`;
  }
}

type References = { list: ReferenceList; reload: () => Promise<void> };

function useReferences(subjectId: string): References {
  const { profile, inbox } = useKid();
  const [list, setList] = useState<ReferenceList>(EMPTY);
  const reload = useCallback(async () => {
    const r = await ibis.listReferences(profile.id, subjectId);
    setList(failed(r) ? EMPTY : r);
  }, [profile.id, subjectId]);
  useEffect(() => {
    void reload();
  }, [reload, inbox]);
  return { list, reload };
}

function ReferenceRow({ item, withTopic }: { item: ReferenceListItem; withTopic: boolean }) {
  return (
    <Row>
      {item.status === 'ready' ? (
        <Button $variant="ghost" onClick={() => goTo(`reference/${item.topicId}`)}>
          <Icon of={StickyNote} size={18} /> {withTopic ? `${item.topic}: ${item.title}` : item.title}
        </Button>
      ) : (
        <Muted>{withTopic ? item.topic : 'Spickzettel'}</Muted>
      )}
      {item.pending && <Pill>{PENDING[item.pending]}</Pill>}
    </Row>
  );
}

export function TopicReference({ subjectId, topicId }: { subjectId: string; topicId: string }) {
  const { list } = useReferences(subjectId);
  const item = list.items.find((r) => r.topicId === topicId);
  if (list.mockExam || !item) return null;
  return (
    <Sheet>
      <h2>Spickzettel</h2>
      <ReferenceRow item={item} withTopic={false} />
    </Sheet>
  );
}

export function SubjectReferences({ subjectId }: { subjectId: string }) {
  const { list } = useReferences(subjectId);
  if (list.mockExam) return null;
  const { items } = list;
  return (
    <Sheet>
      <h2>Zum Nachschlagen</h2>
      <Stack $gap="var(--space-2)">
        <Row>
          <Button $variant="ghost" onClick={() => goTo(`glossary/${subjectId}`)}>
            <Icon of={BookA} size={18} /> Glossar
          </Button>
        </Row>
        {items.map((item) => (
          <ReferenceRow key={item.topicId} item={item} withTopic />
        ))}
        {!items.length && <Muted $small>Noch kein Spickzettel. Er entsteht mit der ersten Lektion eines Themas.</Muted>}
      </Stack>
    </Sheet>
  );
}

export function ParentsTopicReference({ subjectId, topicId }: { subjectId: string; topicId: string }) {
  const { profile } = useKid();
  const references = useReferences(subjectId);
  const [opened, setOpened] = useState<ReferenceView | null>(null);
  const [error, setError] = useState('');
  const item = references.list.items.find((r) => r.topicId === topicId);
  if (!item?.versions.length) return <Muted $small>Kein Spickzettel.</Muted>;
  const open = async (version: number) => {
    const r = await ibis.getReference(profile.id, topicId, version);
    if (failed(r)) return setError(r.error);
    setError('');
    setOpened(r);
  };
  const withdraw = async () => {
    if (!item.id) return;
    const r = await ibis.withdrawReference(profile.id, item.id);
    if (failed(r)) return setError(r.error);
    await references.reload();
  };
  return (
    <Stack $gap="var(--space-1-5)">
      <Row>
        <span>Spickzettel</span>
        {item.status === 'withdrawn' && <Pill>zurückgezogen</Pill>}
        {item.pending && <Pill>{PENDING[item.pending]}</Pill>}
        {item.status === 'ready' && item.id && (
          <Button $small $variant="quiet" onClick={() => void withdraw()}>
            Zurückziehen
          </Button>
        )}
      </Row>
      {item.versions
        .slice()
        .reverse()
        .map((v) => (
          <Row key={v.version}>
            <Button $small $variant="ghost" onClick={() => void open(v.version)}>
              Fassung {v.version}: {v.title}
            </Button>
            <Muted $small>
              {v.created.slice(0, 10)} · {v.by === 'parents' ? 'von euch freigegeben' : 'direkt gezeigt'}
            </Muted>
          </Row>
        ))}
      {opened && (
        <details open>
          <summary>
            Fassung {opened.version}: {opened.title}
          </summary>
          <ol>
            {opened.blocks.map((b, i) => (
              <li key={i}>{blockText(b)}</li>
            ))}
          </ol>
        </details>
      )}
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Stack>
  );
}
