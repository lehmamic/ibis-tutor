import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { GLOSSARY_FOCUS } from '../../../shared/contracts/inputs.ts';
import type { GlossaryEntryView, GlossaryPageView } from '../../../shared/views/lessons.ts';
import { BookA, Icon, Printer } from '../components/Icon.tsx';
import { Button, ErrorText, Eyebrow, Muted, Row, Sheet } from '../components/ui.styled.tsx';
import { goTo, ibis, useKid } from '../store.tsx';
import { Course, Head } from './lesson.styled.tsx';
import { Letter, Terms } from './reference.styled.tsx';

const SORT_LOCALE = 'de-CH';

const letterOf = (term: string) => term.normalize('NFD').charAt(0).toLocaleUpperCase(SORT_LOCALE);

function byLetter(terms: GlossaryEntryView[]): [string, GlossaryEntryView[]][] {
  const groups = new Map<string, GlossaryEntryView[]>();
  for (const t of terms) groups.set(letterOf(t.term), [...(groups.get(letterOf(t.term)) ?? []), t]);
  return [...groups];
}

export function Glossary({ subjectId }: { subjectId?: string }) {
  const { profile } = useKid();
  const [page, setPage] = useState<GlossaryPageView | null>(null);
  const [error, setError] = useState('');
  const [printError, setPrintError] = useState('');
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!subjectId) return;
    setPage(null);
    setError('');
    void ibis.getGlossaryPage(profile.id, subjectId).then((view) => {
      if (failed(view)) setError(view.error);
      else setPage(view);
    });
  }, [subjectId, profile.id]);

  if (error)
    return (
      <Sheet>
        <Muted>{error}</Muted>
        <Row>
          <Button onClick={() => goTo('subjects')}>Zu den Fächern</Button>
        </Row>
      </Sheet>
    );
  if (!page) return null;
  const print = async () => {
    setPrinting(true);
    const r = await ibis.printGlossary(profile.id, page.subjectId);
    setPrinting(false);
    setPrintError(failed(r) ? r.error : '');
  };
  return (
    <Sheet data-focus={GLOSSARY_FOCUS}>
      <Course>
        <Head>
          <Eyebrow>
            <Icon of={BookA} size={16} /> Glossar · {page.subject}
          </Eyebrow>
          <h1>Glossar</h1>
          {page.terms.length > 0 && (
            <Row>
              <Button onClick={() => void print()} disabled={printing}>
                <Icon of={Printer} size={18} /> {printing ? 'Wird gedruckt …' : 'Drucken'}
              </Button>
            </Row>
          )}
          {printError && <ErrorText role="alert">{printError}</ErrorText>}
        </Head>
        {page.terms.length ? (
          byLetter(page.terms).map(([letter, terms]) => (
            <section key={letter} aria-label={`Buchstabe ${letter}`}>
              <Letter>{letter}</Letter>
              <Terms>
                {terms.map((t) => (
                  <div key={t.term} data-focus={t.term}>
                    <dt>{t.term}</dt>
                    <dd>{t.definition}</dd>
                  </div>
                ))}
              </Terms>
            </section>
          ))
        ) : (
          <Muted>Noch keine Begriffe. Ibis schreibt sie hier auf, wenn ihr über das Fach redet.</Muted>
        )}
      </Course>
    </Sheet>
  );
}
