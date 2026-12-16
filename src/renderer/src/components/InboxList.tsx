import { styled } from 'next-yak';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { failed, type Maybe } from '../../../shared/contracts/api.ts';
import { type MaterialChange } from '../../../shared/contracts/inputs.ts';
import { uploadedName } from '../../../shared/contracts/material.ts';
import { type InboxJob } from '../../../shared/views/material.ts';
import { SUBJECT_COLORS } from '../../../shared/views/subjectColors.ts';
import { needsReview } from '../lib/taskReview.ts';
import { ListRow } from '../pages/pages.styled.tsx';
import { ibis, useAdults, useKid } from '../store.tsx';
import { BatchFiles } from './BatchFiles.tsx';
import { Combobox, type ComboChoice } from './Combobox.tsx';
import { FindDetails } from './FindDetails.tsx';
import { Icon, Images, Lock, TriangleAlert } from './Icon.tsx';
import { JobProgress } from './JobProgress.tsx';
import { LessonPreview, ReferencePreview } from './LessonPreview.tsx';
import { TemplatePair } from './representation/FigureFeedback.tsx';
import { TaskReview } from './TaskReview.tsx';
import { Button, ErrorText, Field, Grid, Muted, Notice, Pill, Row, Stack } from './ui.styled.tsx';

const Steps = styled.ul`
  list-style: none;
  padding: 0;
  margin: var(--space-1) 0 0;
  font-size: var(--text-sm);
  li::before {
    content: '○ ';
    color: var(--muted);
  }
  li[data-state='done']::before {
    content: '● ';
    color: var(--good);
  }
  li[data-state='running']::before {
    content: '◔ ';
    color: var(--orange);
  }
`;

const ADULTS: Partial<typeof STATUS> = {
  waiting: { label: 'wird übernommen' },
  approved: { label: 'bereit zum Üben', tone: 'good' },
};
const STATUS: Record<InboxJob['status'], { label: string; tone?: 'warn' | 'good' | 'bad' | 'past' }> = {
  running: { label: 'Claude liest …', tone: 'warn' },
  waiting: { label: 'wartet auf Freigabe' },
  approved: { label: 'freigegeben', tone: 'good' },
  rejected: { label: 'verworfen', tone: 'past' },
  failed: { label: 'hat nicht geklappt', tone: 'bad' },
};

export function InboxList({ jobs, empty, review }: { jobs: InboxJob[]; empty: string; review?: boolean }) {
  const { profile, subjects, topics, topicOf, material, reload } = useKid();
  const filesOf = (job: InboxJob) => material.find((m) => m.id === job.materialId)?.files ?? [];
  const adults = useAdults();
  const topicLabel = (job: InboxJob) => {
    const name = topicOf(job.topicId)?.name;
    return name ? ' › ' + name : job.suggestedTopic && job.subjectId ? ` › ${job.suggestedTopic} (neues Thema)` : '';
  };
  const [error, setError] = useState('');
  const [needPassword, setNeedPassword] = useState<null | { retry: () => Promise<void> }>(null);
  const [reviewedJob, setReviewedJob] = useState('');
  const [kidMayOpen, setKidMayOpen] = useState<Record<string, boolean>>({});

  async function act(run: () => Promise<Maybe<unknown>>): Promise<void> {
    const r = await run();
    if (failed(r)) return /Passwort/.test(r.error) ? setNeedPassword({ retry: () => act(run) }) : setError(r.error);
    setError('');
    void reload();
  }

  async function decide(job: InboxJob, approve: boolean): Promise<void> {
    const name = adults ? job.newSubject : job.suggestedSubject;
    const r = await ibis.decide(
      profile.id,
      job.id,
      approve,
      approve && !job.subjectId && name ? { name, color: adults ? '' : SUBJECT_COLORS.teal } : undefined,
      job.kind === 'source' ? (kidMayOpen[job.id] ?? false) : undefined,
    );
    if (failed(r))
      return /Passwort/.test(r.error) ? setNeedPassword({ retry: () => decide(job, approve) }) : setError(r.error);
    setError('');
    setReviewedJob('');
    void reload();
  }

  // Why the password even when the parents are logged in: the review shows the solutions, and the child may sit here.
  function approve(job: InboxJob): void {
    const findHidden = job.kind === 'source' && !job.find;
    if (!findHidden && (review || job.id === reviewedJob || !needsReview(job))) return void decide(job, true);
    setError('');
    setNeedPassword({
      retry: async () => {
        if (findHidden) await reload();
        setReviewedJob(job.id);
      },
    });
  }

  async function withdraw(materialId: string) {
    const r = await ibis.withdrawMaterial(profile.id, materialId);
    if (failed(r)) return setError(r.error);
    setError('');
    void reload();
  }

  async function correct(job: InboxJob, change: MaterialChange) {
    if (!job.materialId) return;
    const r = await ibis.correctMaterial(profile.id, job.materialId, change);
    if (failed(r)) setError(r.error);
    void reload();
  }

  return (
    <>
      {!jobs.length && <Muted>{empty}</Muted>}
      {jobs.map((job) => (
        <ListRow key={job.id} $columns="1fr auto">
          <Stack $gap="var(--space-1)">
            <h3>{job.find?.title ?? job.title}</h3>
            <Muted $small>
              {job.subject || (job.status === 'running' ? 'Fach wird erkannt …' : 'Fach unklar')}
              {topicLabel(job)}
              {job.topics?.length ? ' · ' + job.topics.join(', ') : ''} ·{' '}
              {new Date(job.created).toLocaleString('de-CH')}
            </Muted>
            {job.actions.correct && (
              <Row>
                <Combobox
                  aria-label="Fach"
                  small
                  value={job.subjectId}
                  text={job.subject || job.suggestedSubject || ''}
                  placeholder="Fach wählen oder eingeben …"
                  newLabel="neues Fach"
                  options={subjects.map((s) => ({ value: s.id, label: s.name }))}
                  onChange={({ id, name }: ComboChoice) => correct(job, id ? { subject: id } : { subjectName: name })}
                />
                <Combobox
                  aria-label="Thema"
                  small
                  value={topicOf(job.topicId)?.id ?? ''}
                  text={topicOf(job.topicId)?.name ?? job.suggestedTopic ?? ''}
                  placeholder="Thema wählen oder eingeben …"
                  newLabel="neues Thema"
                  options={topics
                    .filter((t) => t.subject === job.subjectId)
                    .map((t) => ({ value: t.id, label: t.name }))}
                  onChange={({ id, name }: ComboChoice) => correct(job, id ? { topicId: id } : { topicName: name })}
                />
              </Row>
            )}
            {job.kind === 'source' && (
              <FindDetails
                job={job}
                kidMayOpen={kidMayOpen[job.id] ?? false}
                onKidMayOpen={(on) => setKidMayOpen({ ...kidMayOpen, [job.id]: on })}
                onError={setError}
              />
            )}
            {job.files?.length ? <BatchFiles job={job} files={job.files} act={(run) => void act(run)} /> : null}
            {!job.files?.length && filesOf(job).length > 1 && (
              <Muted $small>
                <Icon of={Images} size={14} /> {filesOf(job).length} Dateien:{' '}
                {filesOf(job).map(uploadedName).join(', ')}
              </Muted>
            )}
            {job.status === 'waiting' && !adults && !job.subjectId && (
              <Muted $small>
                {job.suggestedSubject
                  ? `Das Fach «${job.suggestedSubject}» wird bei der Freigabe neu angelegt.`
                  : 'Kein passendes Fach: Wähl eines oder gib ein neues ein.'}
              </Muted>
            )}
            {job.status === 'running' && job.progress && (
              <JobProgress
                job={job}
                progress={job.progress}
                onCancel={job.actions.cancel ? () => void act(() => ibis.cancelJob(profile.id, job.id)) : undefined}
              />
            )}
            {job.status === 'running' && !job.progress && (
              <Steps>
                <li data-state="done">Hochgeladen</li>
                <li data-state="running">
                  Claude liest und macht Übungen{(job.attempts || 0) > 1 ? ' (neu gestartet)' : ''}
                </li>
                <li>{adults ? 'Bereit zum Üben' : 'Wartet auf Freigabe'}</li>
              </Steps>
            )}
            {job.result && (
              <>
                <p>{job.result.summary}</p>
                <Muted $small>
                  {job.result.words.length} Wörter · {job.result.tasks.length} Übungen
                  {job.result.stumblingBlocks.length
                    ? ' · Stolpersteine: ' + job.result.stumblingBlocks.join(', ')
                    : ''}
                </Muted>
                <Doubts job={job} />
                {job.templates?.map((t) => (
                  <TemplatePair key={`${t.id}-${t.version}`} template={t} />
                ))}
                {review && job.status === 'waiting' && <TaskReview result={job.result} unchecked={job.unchecked} />}
                {!review && job.status === 'waiting' && job.id === reviewedJob && (
                  <ReviewFirst>
                    <TaskReview result={job.result} unchecked={job.unchecked} />
                  </ReviewFirst>
                )}
                {job.status === 'waiting' && !adults && job.result.words.length > 0 && (
                  <details>
                    <summary>Wörter ansehen</summary>
                    <Muted $small>{job.result.words.map((w) => w.question + ' = ' + w.answer).join(' · ')}</Muted>
                  </details>
                )}
              </>
            )}
            {job.lesson?.draft && (review || job.id === reviewedJob) && <LessonPreview draft={job.lesson.draft} />}
            {job.reference?.draft && (review || job.id === reviewedJob) && (
              <ReferencePreview draft={job.reference.draft} />
            )}
            {job.error && (
              <Muted $small>
                <Icon of={TriangleAlert} size={14} /> {job.error}
              </Muted>
            )}
          </Stack>
          <Stack $gap="var(--space-1-5)">
            {(() => {
              const s = (adults && ADULTS[job.status]) || STATUS[job.status];
              return <Pill $tone={s.tone}>{s.label}</Pill>;
            })()}
            {job.actions.decide === 'retry' && (
              <Row>
                <Button $small $variant="ghost" onClick={() => decide(job, true)}>
                  Nochmals versuchen
                </Button>
                <Button $small $variant="quiet" onClick={() => decide(job, false)}>
                  Verwerfen
                </Button>
              </Row>
            )}
            {job.actions.decide === 'approve' && (
              <Row>
                <Button $small onClick={() => approve(job)}>
                  Freigeben
                </Button>
                <Button $small $variant="quiet" onClick={() => decide(job, false)}>
                  Verwerfen
                </Button>
              </Row>
            )}
            {(job.actions.notice || job.actions.withdraw) && (
              <Row>
                {job.actions.notice && (
                  <Button $small $variant="ghost" onClick={() => act(() => ibis.noticeLesson(profile.id, job.id))}>
                    Gesehen
                  </Button>
                )}
                {job.actions.withdraw && job.lesson?.lessonId && (
                  <Button
                    $small
                    $variant="quiet"
                    onClick={() => act(() => ibis.withdrawLesson(profile.id, job.lesson!.lessonId!))}
                  >
                    Zurückziehen
                  </Button>
                )}
                {job.actions.withdraw && job.reference?.referenceId && (
                  <Button
                    $small
                    $variant="quiet"
                    onClick={() => act(() => ibis.withdrawReference(profile.id, job.reference!.referenceId!))}
                  >
                    Zurückziehen
                  </Button>
                )}
              </Row>
            )}
            {job.actions.retry && (
              <Row>
                <Button
                  $small
                  $variant="ghost"
                  onClick={async () => {
                    await ibis.retryJob(profile.id, job.id);
                    void reload();
                  }}
                >
                  Nochmals versuchen
                </Button>
                {job.actions.withdrawFailed && job.materialId && (
                  <Button $small $variant="quiet" onClick={() => withdraw(job.materialId!)}>
                    Verwerfen
                  </Button>
                )}
              </Row>
            )}
          </Stack>
        </ListRow>
      ))}
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {needPassword && (
        <Notice $tone="warm">
          <ParentUnlock
            onUnlocked={async () => {
              const n = needPassword;
              setNeedPassword(null);
              await n.retry();
            }}
          />
        </Notice>
      )}
    </>
  );
}

function Doubts({ job }: { job: InboxJob }) {
  const unsure = job.status === 'waiting' ? job.result!.tasks.filter((t) => t.reading === 'unsure').length : 0;
  const refused = job.result!.refused ?? 0;
  if (!unsure && !refused) return null;
  return (
    <Muted $small>
      <Icon of={TriangleAlert} size={14} />{' '}
      {[
        unsure && `${unsure} ${unsure === 1 ? 'Übung' : 'Übungen'} unsicher gelesen`,
        refused && `${refused} ${refused === 1 ? 'Übung' : 'Übungen'} ohne gültige Prüfung weggelassen`,
      ]
        .filter(Boolean)
        .join(' · ')}
    </Muted>
  );
}

// Why the focus: the password field is gone, and the review stands further up in the list.
function ReviewFirst({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <div ref={box} tabIndex={-1} role="group" aria-label="Vor der Freigabe ansehen">
      <Muted $small>Bitte zuerst diese Übungen ansehen, dann nochmals «Freigeben».</Muted>
      {children}
    </div>
  );
}

function ParentUnlock({ onUnlocked }: { onUnlocked: () => void }) {
  const [pw, setPw] = useState('');
  const [wrong, setWrong] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await ibis.parentLogin(pw)) onUnlocked();
        else setWrong(true);
      }}
    >
      <Grid $min="200px">
        <Field>
          <span>
            <Icon of={Lock} size={16} /> Freigeben dürfen nur Eltern. Passwort:
          </span>
          <input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Row>
          <Button type="submit">OK</Button>
          {wrong && <ErrorText role="alert">Falsches Passwort.</ErrorText>}
        </Row>
      </Grid>
    </form>
  );
}
