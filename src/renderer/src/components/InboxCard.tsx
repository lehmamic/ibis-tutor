import type { LucideIcon } from 'lucide-react';
import { styled } from 'next-yak';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { type Maybe } from '../../../shared/contracts/api.ts';
import { type MaterialChange } from '../../../shared/contracts/inputs.ts';
import { uploadedName } from '../../../shared/contracts/material.ts';
import type { InboxJob, JobKind } from '../../../shared/views/material.ts';
import { jobStatus, jobSummary, type StatusMark } from '../lib/inboxCard.ts';
import { agentText } from '../lib/jobTexts.ts';
import { ibis, useAdults, useKid } from '../store.tsx';
import { BatchFiles } from './BatchFiles.tsx';
import { Combobox, type ComboChoice } from './Combobox.tsx';
import { FindDetails } from './FindDetails.tsx';
import { HomeworkReading } from './HomeworkReading.tsx';
import {
  BookOpen,
  Bot,
  ChevronDown,
  CircleCheck,
  ClipboardCheck,
  FileText,
  Hourglass,
  Icon,
  Images,
  Library,
  Link,
  ListChecks,
  LoaderCircle,
  NotebookPen,
  Search,
  TriangleAlert,
  WandSparkles,
  X,
} from './Icon.tsx';
import { Body, Card, Footer, Head, Main, Meta, Side, StatusPill, Tile, Toggle } from './InboxCard.styled.tsx';
import { JobProgress } from './JobProgress.tsx';
import { NewLanguages } from './LanguageFacts.tsx';
import { LessonPreview, ReferencePreview } from './LessonPreview.tsx';
import { TemplatePair } from './representation/FigureFeedback.tsx';
import { TaskReview } from './TaskReview.tsx';
import { Button, Muted, Pill, Row } from './ui.styled.tsx';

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

const KIND_ICON: Record<JobKind, LucideIcon> = {
  material: FileText,
  exercises: ListChecks,
  'worksheet-check': ClipboardCheck,
  'source-search': Search,
  source: Link,
  representation: WandSparkles,
  lesson: BookOpen,
  reference: Library,
  'photo-reading': NotebookPen,
};

const MARK_ICON: Record<StatusMark, LucideIcon> = {
  busy: LoaderCircle,
  wait: Hourglass,
  done: CircleCheck,
  fail: TriangleAlert,
  past: X,
};

export type InboxCardActions = {
  act: (run: () => Promise<Maybe<unknown>>) => Promise<void>;
  decide: (job: InboxJob, approve: boolean) => Promise<void>;
  approve: (job: InboxJob) => void;
  withdraw: (materialId: string) => Promise<void>;
  correct: (job: InboxJob, change: MaterialChange) => Promise<void>;
  retry: (job: InboxJob) => Promise<void>;
  kidMayOpen: (job: InboxJob) => boolean;
  setKidMayOpen: (job: InboxJob, on: boolean) => void;
  onError: (error: string) => void;
};

export function InboxCard({
  job,
  review,
  reviewed,
  actions,
}: {
  job: InboxJob;
  review?: boolean;
  reviewed: boolean;
  actions: InboxCardActions;
}) {
  const { subjects, topicOf, material } = useKid();
  const adults = useAdults();
  const foldable = !review && !job.actions.attention;
  const [open, setOpen] = useState(!foldable);
  const bodyId = useId();
  const color = subjects.find((s) => s.id === job.subjectId)?.color || 'var(--blue)';
  const files = job.files ?? [];
  const uploaded = files.length ? [] : (material.find((m) => m.id === job.materialId)?.files ?? []);
  const fileCount = files.length || uploaded.length;
  const status = jobStatus(job, adults);
  const summary = jobSummary(job, fileCount);
  const topic = topicOf(job.topicId)?.name;
  const topicLabel = topic ?? (job.suggestedTopic && job.subjectId ? `${job.suggestedTopic} (neues Thema)` : '');
  const kindIcon =
    fileCount > 1 && (job.kind ?? 'material') === 'material' ? Images : KIND_ICON[job.kind ?? 'material'];
  const showBody = !foldable || open;

  return (
    <Card $color={color} $settled={foldable} aria-label={job.find?.title ?? job.title}>
      <Head>
        <Tile $color={color}>
          <Icon of={kindIcon} size={20} />
        </Tile>
        <Main>
          <h3>{job.find?.title ?? job.title}</h3>
          <Meta>
            <span>
              {job.subject || (job.status === 'running' ? 'Fach wird erkannt …' : 'Fach unklar')}
              {topicLabel ? ' › ' + topicLabel : ''}
              {job.topics?.length ? ' · ' + job.topics.join(', ') : ''}
            </span>
            {job.kind === 'photo-reading' && <span>Hausaufgabe: Ibis hilft, löst sie aber nicht</span>}
            <span>{new Date(job.created).toLocaleString('de-CH')}</span>
            {foldable && !open && summary && <span>{summary}</span>}
          </Meta>
        </Main>
        <Side>
          <StatusPill>
            <Pill $tone={status.tone}>
              <Icon of={MARK_ICON[status.mark]} size={14} className={status.mark === 'busy' ? 'spin' : undefined} />
              {status.label}
            </Pill>
          </StatusPill>
          {foldable && (
            <Toggle
              type="button"
              aria-expanded={open}
              aria-controls={open ? bodyId : undefined}
              aria-label={open ? 'Details verbergen' : 'Details zeigen'}
              onClick={() => setOpen(!open)}
            >
              <Icon of={ChevronDown} size={18} />
            </Toggle>
          )}
        </Side>
      </Head>
      {showBody && (
        <CardBody job={job} review={review} reviewed={reviewed} actions={actions} id={bodyId} uploaded={uploaded} />
      )}
      <CardFooter job={job} actions={actions} />
    </Card>
  );
}

function CardBody({
  job,
  review,
  reviewed,
  actions,
  id,
  uploaded,
}: {
  job: InboxJob;
  review?: boolean;
  reviewed: boolean;
  actions: InboxCardActions;
  id: string;
  uploaded: string[];
}) {
  const { profile, subjects, topics, topicOf } = useKid();
  const adults = useAdults();
  const { act, correct } = actions;
  const worker = agentText(job.progress ?? job.timing ?? {});
  const showDrafts = review || reviewed;
  return (
    <Body id={id}>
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
            options={topics.filter((t) => t.subject === job.subjectId).map((t) => ({ value: t.id, label: t.name }))}
            onChange={({ id, name }: ComboChoice) => correct(job, id ? { topicId: id } : { topicName: name })}
          />
        </Row>
      )}
      {job.kind === 'source' && (
        <FindDetails
          job={job}
          kidMayOpen={actions.kidMayOpen(job)}
          onKidMayOpen={(on) => actions.setKidMayOpen(job, on)}
          onError={actions.onError}
        />
      )}
      {job.homework && <HomeworkReading homework={job.homework} />}
      {job.result && <p>{job.result.summary}</p>}
      {job.result && (
        <Muted $small>
          {job.result.words.length} Wörter · {job.result.tasks.length} Übungen
          {job.result.stumblingBlocks.length ? ' · Stolpersteine: ' + job.result.stumblingBlocks.join(', ') : ''}
        </Muted>
      )}
      {job.files?.length ? <BatchFiles job={job} files={job.files} act={(run) => void act(run)} /> : null}
      {uploaded.length > 1 && (
        <Muted $small>
          <Icon of={Images} size={14} /> {uploaded.length} Dateien: {uploaded.map(uploadedName).join(', ')}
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
      {worker && (
        <Muted $small>
          <Icon of={Bot} size={14} /> {worker}
        </Muted>
      )}
      {job.status === 'running' && !job.progress && (
        <Steps>
          <li data-state="done">Hochgeladen</li>
          <li data-state="running">
            {job.kind === 'photo-reading' ? 'Ibis liest die Hausaufgabe' : 'Ibis liest und macht Übungen'}
            {(job.attempts || 0) > 1 ? ' (neu gestartet)' : ''}
          </li>
          <li>
            {job.kind === 'photo-reading' ? 'Ibis hilft dir' : adults ? 'Bereit zum Üben' : 'Wartet auf Freigabe'}
          </li>
        </Steps>
      )}
      {job.result && (
        <>
          <Doubts job={job} />
          {job.newLanguages && !adults && <NewLanguages languages={job.newLanguages} />}
          {job.templates?.map((t) => (
            <TemplatePair key={`${t.id}-${t.version}`} template={t} />
          ))}
          {review && job.status === 'waiting' && (
            <TaskReview result={job.result} unchecked={job.unchecked} subjectId={job.subjectId} />
          )}
          {!review && job.status === 'waiting' && reviewed && (
            <ReviewFirst>
              <TaskReview result={job.result} unchecked={job.unchecked} subjectId={job.subjectId} />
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
      {job.lesson?.draft && showDrafts && <LessonPreview draft={job.lesson.draft} />}
      {job.reference?.draft && showDrafts && <ReferencePreview draft={job.reference.draft} />}
      {job.error && (
        <Muted $small>
          <Icon of={TriangleAlert} size={14} /> {job.error}
        </Muted>
      )}
    </Body>
  );
}

function CardFooter({ job, actions }: { job: InboxJob; actions: InboxCardActions }) {
  const { profile } = useKid();
  const { act, decide, approve, withdraw, retry } = actions;
  const a = job.actions;
  const lessonId = a.withdraw ? job.lesson?.lessonId : undefined;
  const referenceId = a.withdraw ? job.reference?.referenceId : undefined;
  const buttons: ReactNode[] = [
    a.decide === 'retry' && (
      <Button key="again" $small $variant="ghost" onClick={() => decide(job, true)}>
        Nochmals versuchen
      </Button>
    ),
    a.decide === 'approve' && (
      <Button key="approve" $small onClick={() => approve(job)}>
        {job.kind === 'photo-reading' ? 'Ähnliche Übungen machen' : 'Freigeben'}
      </Button>
    ),
    a.decide && (
      <Button key="reject" $small $variant="quiet" onClick={() => decide(job, false)}>
        Verwerfen
      </Button>
    ),
    a.notice && (
      <Button key="notice" $small $variant="ghost" onClick={() => act(() => ibis.noticeLesson(profile.id, job.id))}>
        Gesehen
      </Button>
    ),
    lessonId && (
      <Button
        key="withdraw-lesson"
        $small
        $variant="quiet"
        onClick={() => act(() => ibis.withdrawLesson(profile.id, lessonId))}
      >
        Zurückziehen
      </Button>
    ),
    referenceId && (
      <Button
        key="withdraw-reference"
        $small
        $variant="quiet"
        onClick={() => act(() => ibis.withdrawReference(profile.id, referenceId))}
      >
        Zurückziehen
      </Button>
    ),
    a.retry && (
      <Button key="retry" $small $variant="ghost" onClick={() => retry(job)}>
        Nochmals versuchen
      </Button>
    ),
    a.retry && a.withdrawFailed && job.materialId && (
      <Button key="withdraw" $small $variant="quiet" onClick={() => withdraw(job.materialId!)}>
        Verwerfen
      </Button>
    ),
  ].filter(Boolean);
  if (!buttons.length) return null;
  return <Footer>{buttons}</Footer>;
}

function Doubts({ job }: { job: InboxJob }) {
  const unsure = job.status === 'waiting' ? job.result!.tasks.filter((t) => t.reading === 'unsure').length : 0;
  const refused = job.result!.refused ?? 0;
  const repeated = job.result!.repeated ?? 0;
  if (!unsure && !refused && !repeated) return null;
  return (
    <Muted $small>
      <Icon of={TriangleAlert} size={14} />{' '}
      {[
        unsure && `${unsure} ${unsure === 1 ? 'Übung' : 'Übungen'} unsicher gelesen`,
        refused && `${refused} ${refused === 1 ? 'Übung' : 'Übungen'} ohne gültige Prüfung weggelassen`,
        repeated && `${repeated} ${repeated === 1 ? 'Übung' : 'Übungen'} wie in der Hausaufgabe weggelassen`,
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
