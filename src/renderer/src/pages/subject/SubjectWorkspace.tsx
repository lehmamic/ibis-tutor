import { GLOSSARY_FOCUS } from '../../../../shared/contracts/inputs.ts';
import type { ContactRole, SubjectPageView, WorkspaceSource } from '../../../../shared/views/workspace.ts';
import { Fold } from '../../components/Fold.tsx';
import { Muted, Pill, Sheet, Stack } from '../../components/ui.styled.tsx';
import { BulletList, Parts } from '../subjects.styled.tsx';
import { Term, Terms } from './subject.styled.tsx';

const ROLES: Record<ContactRole, string> = {
  teacher: 'Lehrperson',
  parents: 'Eltern',
  class: 'Klasse',
  other: 'Andere',
};

const RECORDS_SHOWN = 5;
const recordId = (n: number) => 'LR-' + String(n).padStart(4, '0');

export function MissionSheet({ page }: { page: SubjectPageView }) {
  const m = page.mission;
  return (
    <Sheet>
      <h2>Mission</h2>
      {m ? (
        <Parts>
          <div>
            <dt>Warum</dt>
            <dd>{m.why}</dd>
          </div>
          {m.success.length > 0 && (
            <div>
              <dt>Erfolg sieht so aus</dt>
              <dd>
                <ul>
                  {m.success.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
        </Parts>
      ) : (
        <Muted>Noch keine Mission: Ibis fragt dich beim nächsten Gespräch.</Muted>
      )}
    </Sheet>
  );
}

export function SourceList({ sources }: { sources: WorkspaceSource[] }) {
  return (
    <BulletList>
      {sources.map((s) => (
        <li key={s.materialId}>
          <b>{s.title}</b>
          {s.purpose ? ` · wofür: ${s.purpose}` : ''}
        </li>
      ))}
    </BulletList>
  );
}

export function SourcesSheet({ page }: { page: SubjectPageView }) {
  const withSources = page.topics.filter((t) => t.sources.length);
  const empty = !withSources.length && !page.sourcesWithoutTopic.length;
  return (
    <Sheet>
      <h2>Quellen</h2>
      {empty && <Muted $small>Noch keine Quellen. Lade Material hoch, dann steht es hier.</Muted>}
      {withSources.map((t) => (
        <Stack key={t.id} $gap="var(--space-1)">
          <Muted $small>{t.name}</Muted>
          <SourceList sources={t.sources} />
        </Stack>
      ))}
      {page.sourcesWithoutTopic.length > 0 && (
        <Stack $gap="var(--space-1)">
          <Muted $small>Ohne Thema</Muted>
          <SourceList sources={page.sourcesWithoutTopic} />
        </Stack>
      )}
      {page.gaps.length > 0 && (
        <Stack $gap="var(--space-1)">
          <h3>Lücken</h3>
          <Muted $small>Hier fehlt noch etwas. Ibis kümmert sich darum.</Muted>
          <BulletList>
            {page.gaps.map((g, i) => (
              <li key={g.id ?? i}>{g.reported ? g.text : `${g.topic ?? g.text}: Thema ohne Material`}</li>
            ))}
          </BulletList>
        </Stack>
      )}
      {page.finds.length > 0 && (
        <Stack $gap="var(--space-1)">
          <h3>Funde</h3>
          <BulletList>
            {page.finds.map((f, i) => (
              <li key={i}>
                {f.title} · {f.status === 'searching' ? 'Ibis sucht noch' : 'wartet auf die Eltern'}
              </li>
            ))}
          </BulletList>
        </Stack>
      )}
    </Sheet>
  );
}

export function GlossarySheet({ page }: { page: SubjectPageView }) {
  if (page.mockExam) return null;
  return (
    <Sheet data-focus={GLOSSARY_FOCUS}>
      <h2>Glossar</h2>
      {page.glossary.length ? (
        <Terms>
          {page.glossary.map((t) => (
            <Term key={t.id}>
              <dt>{t.term}</dt>
              <dd>{t.definition}</dd>
            </Term>
          ))}
        </Terms>
      ) : (
        <Muted $small>Noch keine Wörter. Ibis schreibt hier auf, welche Wörter ihr gleich braucht.</Muted>
      )}
    </Sheet>
  );
}

export function RecordsSheet({ page }: { page: SubjectPageView }) {
  const sorted = page.records.slice().sort((a, b) => b.number - a.number);
  const entry = (r: SubjectPageView['records'][number]) => (
    <li key={r.number}>
      <b>{r.title}</b> <Pill $tone="past">{recordId(r.number)}</Pill>
      <Muted $small>{r.text}</Muted>
    </li>
  );
  return (
    <Sheet>
      <h2>Lernprotokoll</h2>
      {!sorted.length && <Muted $small>Noch keine Einträge. Ibis hält hier fest, was du gelernt hast.</Muted>}
      <BulletList>{sorted.slice(0, RECORDS_SHOWN).map(entry)}</BulletList>
      {sorted.length > RECORDS_SHOWN && (
        <Fold label="Ältere Einträge" count={sorted.length - RECORDS_SHOWN}>
          <BulletList>{sorted.slice(RECORDS_SHOWN).map(entry)}</BulletList>
        </Fold>
      )}
    </Sheet>
  );
}

export function PeopleAndNotesSheet({ page }: { page: SubjectPageView }) {
  if (!page.contacts.length && !page.notes.length) return null;
  return (
    <Sheet>
      {page.contacts.length > 0 && (
        <Stack $gap="var(--space-1)">
          <h2>Ansprechpersonen</h2>
          <BulletList>
            {page.contacts.map((c) => (
              <li key={c.id}>
                {ROLES[c.role] ?? c.role}: {c.name}
              </li>
            ))}
          </BulletList>
        </Stack>
      )}
      {page.notes.length > 0 && (
        <Stack $gap="var(--space-1)">
          <h2>Notizen</h2>
          <BulletList>
            {page.notes.map((n) => (
              <li key={n.id}>{n.text}</li>
            ))}
          </BulletList>
        </Stack>
      )}
    </Sheet>
  );
}
