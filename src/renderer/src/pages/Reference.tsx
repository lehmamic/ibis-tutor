import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { ReferenceView } from '../../../shared/views/lessons.ts';
import { BookA, Icon, Printer, StickyNote } from '../components/Icon.tsx';
import { Button, ErrorText, Eyebrow, Muted, Row, Sheet } from '../components/ui.styled.tsx';
import { goTo, ibis, useKid } from '../store.tsx';
import { Course, Head } from './lesson.styled.tsx';
import { ContentBlock, openGlossary } from './Lesson.tsx';

export function Reference({ topicId }: { topicId?: string }) {
  const { profile } = useKid();
  const [sheet, setSheet] = useState<ReferenceView | null>(null);
  const [error, setError] = useState('');
  const [printError, setPrintError] = useState('');
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!topicId) return;
    setSheet(null);
    setError('');
    void ibis.getReference(profile.id, topicId).then((view) => {
      if (failed(view)) setError(view.error);
      else setSheet(view);
    });
  }, [topicId, profile.id]);

  if (error)
    return (
      <Sheet>
        <Muted>{error}</Muted>
        <Row>
          <Button onClick={() => goTo('subjects')}>Zu den Fächern</Button>
        </Row>
      </Sheet>
    );
  if (!sheet) return null;
  const print = async () => {
    setPrinting(true);
    const r = await ibis.printReference(profile.id, sheet.topicId);
    setPrinting(false);
    setPrintError(failed(r) ? r.error : '');
  };
  return (
    <Sheet>
      <Course>
        <Head>
          <Eyebrow>
            <Icon of={StickyNote} size={16} /> Spickzettel · {sheet.topic}
          </Eyebrow>
          <h1>{sheet.title}</h1>
          <Row>
            <Button onClick={() => void print()} disabled={printing}>
              <Icon of={Printer} size={18} /> {printing ? 'Wird gedruckt …' : 'Drucken'}
            </Button>
            <Button $variant="ghost" onClick={() => openGlossary(sheet.subjectId)}>
              <Icon of={BookA} size={18} /> Glossar {sheet.subject}
            </Button>
          </Row>
          {printError && <ErrorText role="alert">{printError}</ErrorText>}
        </Head>
        {sheet.blocks.map((block, i) => (
          <ContentBlock key={i} block={block} subjectId={sheet.subjectId} />
        ))}
        <Muted>
          Selber nachschauen: {sheet.mainSource}. Fassung {sheet.version}
          {sheet.version < sheet.latest ? ` von ${sheet.latest}` : ''}.
        </Muted>
      </Course>
    </Sheet>
  );
}
