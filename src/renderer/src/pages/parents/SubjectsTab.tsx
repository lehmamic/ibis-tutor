import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';

import { failed, type Maybe } from '../../../../shared/contracts/api.ts';
import { WEEKDAYS } from '../../../../shared/contracts/dates.ts';
import type { Subject } from '../../../../shared/views/kids.ts';
import type {
  Contact,
  ContactRole,
  GlossaryTerm,
  LearningRecord,
  Note,
  RecordKind,
  SubjectWorkspace,
  WorkspaceNote,
  WorkspaceSource,
} from '../../../../shared/views/workspace.ts';
import { Check, Icon, Pencil, Plus, Trash2 } from '../../components/Icon.tsx';
import { Select } from '../../components/Select.tsx';
import { TopicDetails } from '../../components/TopicDetails.tsx';
import { ParentsTopicLessons } from '../../components/TopicLessons.tsx';
import { ParentsTopicReference } from '../../components/TopicReference.tsx';
import { Button, ErrorText, Field, Muted, Pill, Row, Sheet, Spread, Stack } from '../../components/ui.styled.tsx';
import { ibis, useKid } from '../../store.tsx';
import { Parts } from '../subjects.styled.tsx';
import { LanguagesSection } from './LanguagesSection.tsx';
import { KidChip, KidChips } from './parents.styled.tsx';
import { Detail, Entry, EntryForm, EntryHead, FrameBox, MissionColumns, TopicBlock } from './SubjectsTab.styled.tsx';

type Run = (work: Promise<Maybe<unknown>>) => Promise<boolean>;

const RECORD_KINDS: Record<RecordKind, string> = {
  understood: 'verstanden',
  priorKnowledge: 'Vorwissen',
  misconceptionCorrected: 'Fehlvorstellung korrigiert',
  wobbling: 'Wackelt wieder',
  missionChanged: 'Mission geändert',
};
const ROLES: Record<ContactRole, string> = {
  teacher: 'Lehrperson',
  parents: 'Eltern',
  class: 'Klasse',
  other: 'Andere',
};
const ALL_SUBJECTS = 'all';

const recordId = (n: number) => 'LR-' + String(n).padStart(4, '0');
const lines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
const date = (iso: string) => new Date(iso).toLocaleDateString('de-CH');

export function SubjectsTab({ subjectId: initial }: { subjectId?: string }) {
  const { profile, subjects } = useKid();
  const [subjectId, setSubjectId] = useState(initial ?? subjects[0]?.id ?? '');
  const subject = subjects.find((s) => s.id === subjectId) ?? subjects[0];

  return (
    <Stack>
      <h1>Fächer von {profile.nickname}</h1>
      <Muted $small>
        Was Ibis pro Fach weiss: Mission, Lernprotokoll, Glossar, Quellen, Ansprechpersonen und Notizen. Du kannst alles
        korrigieren.
      </Muted>
      {subjects.length > 1 && (
        <KidChips role="tablist" aria-label="Fach wählen">
          {subjects.map((s) => (
            <KidChip
              key={s.id}
              type="button"
              role="tab"
              aria-selected={s.id === subject?.id}
              onClick={() => setSubjectId(s.id)}
            >
              {s.name}
            </KidChip>
          ))}
        </KidChips>
      )}
      {subject ? <Workspace key={subject.id} subject={subject} /> : <Muted>Noch kein Fach.</Muted>}
    </Stack>
  );
}

function Workspace({ subject }: { subject: Subject }) {
  const { profile } = useKid();
  const [ws, setWs] = useState<SubjectWorkspace | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const r = await ibis.workspace(profile.id, subject.id);
    if (failed(r)) return setError(r.error);
    setWs(r);
  }, [profile.id, subject.id]);
  useEffect(() => {
    void load();
  }, [load]);

  const run: Run = async (work) => {
    const r = await work;
    if (failed(r)) {
      setError(r.error);
      return false;
    }
    setError('');
    await load();
    return true;
  };

  if (!ws) return error ? <ErrorText role="alert">{error}</ErrorText> : <Muted>Wird geladen …</Muted>;
  return (
    <Stack>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <MissionSection ws={ws} run={run} />
      <MethodsSection ws={ws} run={run} />
      <Section title="Sprachen und Hören">
        <LanguagesSection subject={subject} />
      </Section>
      <LessonsSection ws={ws} />
      <TopicStateSection ws={ws} />
      <RecordsSection records={ws.records} run={run} />
      <GlossarySection terms={ws.glossary} run={run} />
      <SourcesSection ws={ws} run={run} />
      <GapsSection ws={ws} run={run} />
      <ContactsSection ws={ws} run={run} />
      <NotesSection ws={ws} run={run} />
    </Stack>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Sheet>
      <Spread>
        <h2>{title}</h2>
        {action}
      </Spread>
      {children}
    </Sheet>
  );
}

function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button $small $variant="quiet" aria-label={label} onClick={onClick}>
      <Icon of={Pencil} size={16} />
    </Button>
  );
}

function RemoveButton({ label, onRemove }: { label: string; onRemove: () => void }) {
  const [asking, setAsking] = useState(false);
  if (asking)
    return (
      <Row>
        <Button $small onClick={onRemove}>
          Entfernen
        </Button>
        <Button $small $variant="quiet" onClick={() => setAsking(false)}>
          Abbrechen
        </Button>
      </Row>
    );
  return (
    <Button $small $variant="quiet" aria-label={label} onClick={() => setAsking(true)}>
      <Icon of={Trash2} size={16} />
    </Button>
  );
}

function FormButtons({ onCancel, label = 'Speichern' }: { onCancel: () => void; label?: string }) {
  return (
    <Row>
      <Button $small type="submit">
        {label}
      </Button>
      <Button $small $variant="quiet" type="button" onClick={onCancel}>
        Abbrechen
      </Button>
    </Row>
  );
}

function submit(work: () => Promise<unknown>) {
  return (e: FormEvent) => {
    e.preventDefault();
    void work();
  };
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul>
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}

function MissionSection({ ws, run }: { ws: SubjectWorkspace; run: Run }) {
  const { profile } = useKid();
  const [editing, setEditing] = useState(false);
  const m = ws.mission;
  const [why, setWhy] = useState('');
  const [success, setSuccess] = useState('');
  const [notNow, setNotNow] = useState('');
  const [frame, setFrame] = useState('');

  const edit = () => {
    setWhy(m?.why ?? '');
    setSuccess(m?.success.join('\n') ?? '');
    setNotNow(m?.notNow.join('\n') ?? '');
    setFrame(m?.frame.join('\n') ?? '');
    setEditing(true);
  };
  const save = submit(async () => {
    const parts = { why: why.trim(), success: lines(success), notNow: lines(notNow), frame: lines(frame) };
    if (await run(ibis.setMission(profile.id, ws.subject.id, parts))) setEditing(false);
  });
  const free = ws.frame.freeDays.map((d) => WEEKDAYS[d]).join(', ');

  return (
    <Section
      title="Mission"
      action={
        !editing && (
          <Button $small $variant="ghost" onClick={edit}>
            <Icon of={Pencil} size={16} /> {m ? 'Bearbeiten' : 'Mission festlegen'}
          </Button>
        )
      }
    >
      <MissionColumns>
        {editing ? (
          <div>
            <EntryForm onSubmit={save}>
              <Field>
                Warum
                <textarea required rows={3} value={why} onChange={(e) => setWhy(e.target.value)} />
              </Field>
              <Field>
                Erfolg sieht so aus (eine Zeile pro Punkt)
                <textarea rows={3} value={success} onChange={(e) => setSuccess(e.target.value)} />
              </Field>
              <Field>
                Rahmen (eine Zeile pro Punkt)
                <textarea rows={2} value={frame} onChange={(e) => setFrame(e.target.value)} />
              </Field>
              <Field>
                Nicht jetzt (eine Zeile pro Punkt)
                <textarea rows={2} value={notNow} onChange={(e) => setNotNow(e.target.value)} />
              </Field>
              <FormButtons onCancel={() => setEditing(false)} />
            </EntryForm>
          </div>
        ) : m ? (
          <Stack $gap="var(--space-3)">
            <Parts>
              <div>
                <dt>Warum</dt>
                <dd>{m.why}</dd>
              </div>
              {m.success.length > 0 && (
                <div>
                  <dt>Erfolg sieht so aus</dt>
                  <dd>
                    <Bullets items={m.success} />
                  </dd>
                </div>
              )}
              {m.frame.length > 0 && (
                <div>
                  <dt>Rahmen</dt>
                  <dd>
                    <Bullets items={m.frame} />
                  </dd>
                </div>
              )}
              {m.notNow.length > 0 && (
                <div>
                  <dt>Nicht jetzt</dt>
                  <dd>
                    <Bullets items={m.notNow} />
                  </dd>
                </div>
              )}
            </Parts>
            <Muted $small>
              Bestätigt von {m.confirmedBy === 'kid' ? profile.nickname : 'Eltern'} am {date(m.updated)}
            </Muted>
          </Stack>
        ) : (
          <Stack $gap="var(--space-1)">
            <Muted>Noch keine Mission.</Muted>
            {ws.missionPostponed && <Muted $small>Später gesagt am {date(ws.missionPostponed)}.</Muted>}
          </Stack>
        )}
        <FrameBox>
          <h3>Rahmen</h3>
          <Muted $small>aus Profil und Fach</Muted>
          <span>Minuten pro Tag: {ws.frame.maxMinutes}</span>
          <span>Freie Tage: {free || 'keine'}</span>
          <span>Lehrmittel: {ws.frame.book || 'keines'}</span>
        </FrameBox>
      </MissionColumns>
    </Section>
  );
}

function MethodsSection({ ws, run }: { ws: SubjectWorkspace; run: Run }) {
  const { profile } = useKid();
  if (!ws.topics.length) return null;
  const options = ws.methods.filter((m) => m.kind === 'rounds').map((m) => ({ value: m.id, label: m.name }));
  return (
    <Section title="Lernmethoden">
      <Muted $small>
        Die Methode bestimmt, was als Nächstes drankommt und wann etwas «sicher» ist. Ibis schlägt sie vor, deine Wahl
        gilt.
      </Muted>
      <div>
        {ws.topics.map((t) => (
          <Entry key={t.id}>
            <div>
              <b>{t.name}</b>
              {t.methodBy && (
                <Detail>{t.methodBy === 'ibis' ? 'Von Ibis vorgeschlagen' : 'Von den Eltern gewählt'}</Detail>
              )}
            </div>
            <Field>
              Lernmethode
              <Select
                small
                auto
                aria-label={`Lernmethode für «${t.name}»`}
                value={t.method}
                options={options}
                onChange={(method) => void run(ibis.setTopicMethod(profile.id, t.id, method))}
              />
            </Field>
          </Entry>
        ))}
      </div>
    </Section>
  );
}

function LessonsSection({ ws }: { ws: SubjectWorkspace }) {
  if (!ws.topics.length) return null;
  return (
    <Section title="Lektionen und Spickzettel">
      <Muted $small>
        Lektionen und Spickzettel, die Ibis aus dem freigegebenen Material geschrieben hat. Du kannst jede zurückziehen;
        ältere Fassungen eines Spickzettels bleiben hier sichtbar.
      </Muted>
      <div>
        {ws.topics.map((t) => (
          <TopicBlock key={t.id}>
            <h3>{t.name}</h3>
            <ParentsTopicLessons topicId={t.id} />
            <ParentsTopicReference subjectId={ws.subject.id} topicId={t.id} />
          </TopicBlock>
        ))}
      </div>
    </Section>
  );
}

function TopicStateSection({ ws }: { ws: SubjectWorkspace }) {
  const live = ws.topics.filter((t) => t.status === 'active');
  const earlier = ws.topics.filter((t) => t.status !== 'active');
  return (
    <Section title="Themenstand">
      <Muted $small>Pro Thema: Lernphase, Fächer im Karteikasten und jede Antwort.</Muted>
      {!ws.topics.length && <Muted>Noch kein Thema.</Muted>}
      {live.map((t) => (
        <TopicStateBlock key={t.id} topic={t} />
      ))}
      {earlier.length > 0 && <h3>Frühere Themen</h3>}
      {earlier.map((t) => (
        <TopicStateBlock key={t.id} topic={t} />
      ))}
    </Section>
  );
}

function TopicStateBlock({ topic }: { topic: SubjectWorkspace['topics'][number] }) {
  return (
    <TopicBlock>
      <h3>{topic.name}</h3>
      <TopicDetails topicId={topic.id} />
    </TopicBlock>
  );
}

function RecordsSection({ records, run }: { records: LearningRecord[]; run: Run }) {
  const sorted = records.slice().sort((a, b) => b.number - a.number);
  return (
    <Section title="Lernprotokoll">
      {!sorted.length && <Muted>Noch keine Einträge.</Muted>}
      <div>
        {sorted.map((r) => (
          <RecordEntry key={r.number} record={r} run={run} />
        ))}
      </div>
    </Section>
  );
}

function RecordEntry({ record: r, run }: { record: LearningRecord; run: Run }) {
  const { profile } = useKid();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(r.title);
  const [text, setText] = useState(r.text);
  const [evidence, setEvidence] = useState(r.evidence ?? '');
  const [implications, setImplications] = useState(r.implications ?? '');
  const save = submit(async () => {
    const change = {
      title: title.trim(),
      text: text.trim(),
      evidence: evidence.trim(),
      implications: implications.trim(),
    };
    if (await run(ibis.correctRecord(profile.id, r.number, change))) setEditing(false);
  });

  return (
    <Entry>
      <div>
        <EntryHead>
          <Pill $tone="past">{recordId(r.number)}</Pill>
          <Pill>{RECORD_KINDS[r.kind] ?? r.kind}</Pill>
          {r.supersededBy ? (
            <Pill $tone="warn">ersetzt durch {recordId(r.supersededBy)}</Pill>
          ) : (
            <Pill $tone="good">aktiv</Pill>
          )}
          <Muted $small>{date(r.created)}</Muted>
        </EntryHead>
        {!editing && (
          <>
            <p>
              <b>{r.title}</b>
            </p>
            <p>{r.text}</p>
            {r.evidence && (
              <Detail>
                <b>Beleg:</b> {r.evidence}
              </Detail>
            )}
            {r.implications && (
              <Detail>
                <b>Folgen:</b> {r.implications}
              </Detail>
            )}
          </>
        )}
      </div>
      {!editing && <EditButton label={`${recordId(r.number)} korrigieren`} onClick={() => setEditing(true)} />}
      {editing && (
        <EntryForm onSubmit={save}>
          <Field>
            Titel
            <input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field>
            Text
            <textarea required rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <Field>
            Beleg
            <input value={evidence} onChange={(e) => setEvidence(e.target.value)} />
          </Field>
          <Field>
            Folgen
            <input value={implications} onChange={(e) => setImplications(e.target.value)} />
          </Field>
          <FormButtons onCancel={() => setEditing(false)} />
        </EntryForm>
      )}
    </Entry>
  );
}

function GlossarySection({ terms, run }: { terms: GlossaryTerm[]; run: Run }) {
  return (
    <Section title="Glossar">
      {!terms.length && <Muted>Noch keine Begriffe.</Muted>}
      <div>
        {terms.map((t) => (
          <TermEntry key={t.id} term={t} run={run} />
        ))}
      </div>
    </Section>
  );
}

function TermEntry({ term: t, run }: { term: GlossaryTerm; run: Run }) {
  const { profile } = useKid();
  const [editing, setEditing] = useState(false);
  const [term, setTerm] = useState(t.term);
  const [definition, setDefinition] = useState(t.definition);
  const [avoid, setAvoid] = useState(t.avoid.join('\n'));
  const [evidence, setEvidence] = useState(t.evidence);
  const save = submit(async () => {
    const change = { term: term.trim(), definition: definition.trim(), avoid: lines(avoid), evidence: evidence.trim() };
    if (await run(ibis.correctTerm(profile.id, t.id, change))) setEditing(false);
  });

  return (
    <Entry>
      {editing ? (
        <EntryForm onSubmit={save}>
          <Field>
            Begriff
            <input required value={term} onChange={(e) => setTerm(e.target.value)} />
          </Field>
          <Field>
            Bedeutung
            <textarea required rows={2} value={definition} onChange={(e) => setDefinition(e.target.value)} />
          </Field>
          <Field>
            Nicht verwenden (ein Wort pro Zeile)
            <textarea rows={2} value={avoid} onChange={(e) => setAvoid(e.target.value)} />
          </Field>
          <Field>
            Beleg
            <input value={evidence} onChange={(e) => setEvidence(e.target.value)} />
          </Field>
          <FormButtons onCancel={() => setEditing(false)} />
        </EntryForm>
      ) : (
        <>
          <div>
            <b>{t.term}</b>
            <p>{t.definition}</p>
            {t.avoid.length > 0 && (
              <Detail>
                <b>Nicht verwenden:</b> {t.avoid.join(', ')}
              </Detail>
            )}
            {t.evidence && (
              <Detail>
                <b>Beleg:</b> {t.evidence}
              </Detail>
            )}
          </div>
          <Row>
            <EditButton label={`«${t.term}» bearbeiten`} onClick={() => setEditing(true)} />
            <RemoveButton
              label={`«${t.term}» entfernen`}
              onRemove={() => void run(ibis.correctTerm(profile.id, t.id, { remove: true }))}
            />
          </Row>
        </>
      )}
    </Entry>
  );
}

function SourcesSection({ ws, run }: { ws: SubjectWorkspace; run: Run }) {
  return (
    <Section title="Quellen">
      {!ws.topics.length && !ws.sourcesWithoutTopic.length && <Muted>Noch keine Themen und kein Material.</Muted>}
      <div>
        {ws.topics.map((t) => (
          <TopicBlock key={t.id}>
            <EntryHead>
              <h3>{t.name}</h3>
              {t.status === 'done' && <Pill $tone="past">abgeschlossen</Pill>}
            </EntryHead>
            {t.objectives.length > 0 && (
              <Detail>
                <b>Lernziele</b>
                <Bullets items={t.objectives} />
              </Detail>
            )}
            {t.sources.map((s) => (
              <SourceEntry key={s.materialId} source={s} run={run} />
            ))}
            {!t.sources.length && <Muted $small>Kein Material.</Muted>}
          </TopicBlock>
        ))}
        {ws.sourcesWithoutTopic.length > 0 && (
          <TopicBlock>
            <h3>Ohne Thema</h3>
            {ws.sourcesWithoutTopic.map((s) => (
              <SourceEntry key={s.materialId} source={s} run={run} />
            ))}
          </TopicBlock>
        )}
      </div>
    </Section>
  );
}

function GapsSection({ ws, run }: { ws: SubjectWorkspace; run: Run }) {
  const { profile } = useKid();
  return (
    <Section title="Lücken">
      {!ws.gaps.length && <Muted>Keine offenen Lücken.</Muted>}
      <div>
        {ws.gaps.map((g, i) => (
          <Entry key={g.id ?? 'computed-' + i}>
            <div>
              {g.reported ? (
                <>
                  <b>{g.text}</b>
                  {g.topic && <Detail>{g.topic}</Detail>}
                </>
              ) : (
                <>
                  <b>{g.topic ?? g.text}</b>
                  <Detail>Thema ohne Material</Detail>
                </>
              )}
            </div>
            {g.id && (
              <Button $small $variant="ghost" onClick={() => void run(ibis.closeGap(profile.id, g.id!))}>
                <Icon of={Check} size={16} /> Erledigt
              </Button>
            )}
          </Entry>
        ))}
      </div>
    </Section>
  );
}

function SourceEntry({ source: s, run }: { source: WorkspaceSource; run: Run }) {
  const { profile } = useKid();
  const [editing, setEditing] = useState(false);
  const [purpose, setPurpose] = useState(s.purpose ?? '');
  const save = submit(async () => {
    if (await run(ibis.setSourcePurpose(profile.id, s.materialId, purpose.trim()))) setEditing(false);
  });
  return (
    <Entry>
      <div>
        <b>{s.title}</b>
        {!editing && <Detail>wofür: {s.purpose || 'noch offen'}</Detail>}
      </div>
      {!editing && <EditButton label={`Wofür «${s.title}» ist, bearbeiten`} onClick={() => setEditing(true)} />}
      {editing && (
        <EntryForm onSubmit={save}>
          <Field>
            Wofür
            <input autoFocus value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          </Field>
          <FormButtons onCancel={() => setEditing(false)} />
        </EntryForm>
      )}
    </Entry>
  );
}

function scopeOptions(subject: { name: string }) {
  return [
    { value: ALL_SUBJECTS, label: 'für alle Fächer' },
    { value: 'subject', label: 'nur ' + subject.name },
  ];
}
const scopeLabel = (subjectId: string | undefined, subject: { name: string }) =>
  subjectId ? 'nur ' + subject.name : 'für alle Fächer';

function ContactsSection({ ws, run }: { ws: SubjectWorkspace; run: Run }) {
  const [adding, setAdding] = useState(false);
  return (
    <Section
      title="Ansprechpersonen"
      action={
        !adding && (
          <Button $small $variant="ghost" onClick={() => setAdding(true)}>
            <Icon of={Plus} size={16} /> Hinzufügen
          </Button>
        )
      }
    >
      {!ws.contacts.length && !adding && <Muted>Noch keine Ansprechpersonen.</Muted>}
      <div>
        {adding && (
          <Entry>
            <ContactForm ws={ws} run={run} onDone={() => setAdding(false)} />
          </Entry>
        )}
        {ws.contacts.map((c) => (
          <ContactEntry key={c.id} contact={c} ws={ws} run={run} />
        ))}
      </div>
    </Section>
  );
}

function ContactEntry({ contact: c, ws, run }: { contact: Contact; ws: SubjectWorkspace; run: Run }) {
  const { profile } = useKid();
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <Entry>
        <ContactForm ws={ws} run={run} contact={c} onDone={() => setEditing(false)} />
      </Entry>
    );
  return (
    <Entry>
      <div>
        <EntryHead>
          <b>{c.name}</b>
          <Pill>{ROLES[c.role] ?? c.role}</Pill>
          <Muted $small>{scopeLabel(c.subject, ws.subject)}</Muted>
        </EntryHead>
        {c.reach && <p>{c.reach}</p>}
      </div>
      <Row>
        <EditButton label={`${c.name} bearbeiten`} onClick={() => setEditing(true)} />
        <RemoveButton label={`${c.name} entfernen`} onRemove={() => void run(ibis.removeContact(profile.id, c.id))} />
      </Row>
    </Entry>
  );
}

function ContactForm({
  ws,
  run,
  contact,
  onDone,
}: {
  ws: SubjectWorkspace;
  run: Run;
  contact?: Contact;
  onDone: () => void;
}) {
  const { profile } = useKid();
  const [role, setRole] = useState<ContactRole>(contact?.role ?? 'teacher');
  const [name, setName] = useState(contact?.name ?? '');
  const [reach, setReach] = useState(contact?.reach ?? '');
  const [scope, setScope] = useState(contact && !contact.subject ? ALL_SUBJECTS : 'subject');
  const save = submit(async () => {
    const saved = {
      ...(contact ? { contactId: contact.id } : {}),
      ...(scope === ALL_SUBJECTS ? {} : { subjectId: ws.subject.id }),
      role,
      name: name.trim(),
      reach: reach.trim(),
    };
    if (await run(ibis.saveContact(profile.id, saved))) onDone();
  });
  return (
    <EntryForm onSubmit={save}>
      <Field>
        Name
        <input required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field>
        Rolle
        <Select
          value={role}
          onChange={(v) => setRole(v as ContactRole)}
          options={Object.entries(ROLES).map(([value, label]) => ({ value, label }))}
        />
      </Field>
      <Field>
        Erreichbar über
        <input value={reach} onChange={(e) => setReach(e.target.value)} placeholder="z.B. Mitteilungsheft" />
      </Field>
      <Field>
        Gilt
        <Select value={scope} onChange={setScope} options={scopeOptions(ws.subject)} />
      </Field>
      <FormButtons onCancel={onDone} />
    </EntryForm>
  );
}

function NotesSection({ ws, run }: { ws: SubjectWorkspace; run: Run }) {
  const [adding, setAdding] = useState(false);
  return (
    <Section
      title="Notizen"
      action={
        !adding && (
          <Button $small $variant="ghost" onClick={() => setAdding(true)}>
            <Icon of={Plus} size={16} /> Notiz
          </Button>
        )
      }
    >
      {!ws.notes.length && !adding && <Muted>Noch keine Notizen.</Muted>}
      <div>
        {adding && (
          <Entry>
            <NoteForm ws={ws} run={run} onDone={() => setAdding(false)} />
          </Entry>
        )}
        {ws.notes.map((n) => (
          <NoteEntry key={n.id} note={n} ws={ws} run={run} />
        ))}
      </div>
    </Section>
  );
}

const NOTE_AUTHORS: Record<Note['by'], string> = { ibis: 'Ibis', parents: 'Eltern', kid: 'Kind' };

function NoteEntry({ note: n, ws, run }: { note: WorkspaceNote; ws: SubjectWorkspace; run: Run }) {
  const { profile } = useKid();
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <Entry>
        <NoteForm ws={ws} run={run} note={n} onDone={() => setEditing(false)} />
      </Entry>
    );
  return (
    <Entry>
      <div>
        <EntryHead>
          <Pill $tone={n.by === 'ibis' ? undefined : 'past'}>{NOTE_AUTHORS[n.by]}</Pill>
          {n.reason && <Pill $tone="warn">{n.reason}</Pill>}
          <Muted $small>
            {[
              scopeLabel(n.subject, ws.subject),
              ws.topics.find((t) => t.id === n.topicId)?.name,
              n.feedback && `Blatt ${n.feedback.code}${n.feedback.n ? `, Aufgabe ${n.feedback.n}` : ''}`,
              date(n.updated),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Muted>
        </EntryHead>
        <p>{n.text}</p>
      </div>
      <Row>
        <EditButton label="Notiz bearbeiten" onClick={() => setEditing(true)} />
        <RemoveButton label="Notiz entfernen" onRemove={() => void run(ibis.removeNote(profile.id, n.id))} />
      </Row>
    </Entry>
  );
}

function NoteForm({ ws, run, note, onDone }: { ws: SubjectWorkspace; run: Run; note?: Note; onDone: () => void }) {
  const { profile } = useKid();
  const [text, setText] = useState(note?.text ?? '');
  const [scope, setScope] = useState(note && !note.subject ? ALL_SUBJECTS : 'subject');
  const save = submit(async () => {
    const saved = {
      ...(note ? { noteId: note.id } : {}),
      ...(scope === ALL_SUBJECTS ? {} : { subjectId: ws.subject.id }),
      text: text.trim(),
    };
    if (await run(ibis.saveNote(profile.id, saved))) onDone();
  });
  return (
    <EntryForm onSubmit={save}>
      <Field>
        Notiz
        <textarea required autoFocus rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <Field>
        Gilt
        <Select value={scope} onChange={setScope} options={scopeOptions(ws.subject)} />
      </Field>
      <FormButtons onCancel={onDone} />
    </EntryForm>
  );
}
