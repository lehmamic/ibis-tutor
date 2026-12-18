import type { SubjectWorkspace, WorkspaceGap, WorkspaceSource } from '../../../shared/views/workspace.ts';
import type { Subject } from '../../domain/kids/types.ts';
import type { WebFind } from '../../domain/material/types.ts';
import { RuleError } from '../../domain/RuleError.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import { FEEDBACK_LABELS } from '../../domain/workspace/sheetFeedback.ts';
import { approvedSources, openGapCount, openGaps, pendingFinds, type Source } from '../../domain/workspace/sources.ts';
import type { WorkspaceDeps } from './WorkspaceDeps.ts';

const LESSON_METHOD = { id: 'lesson', name: 'Lektion', kind: 'teaching' } as const;

export type MissionBrief = { mission: string | null; missionPostponed: string | null; openGaps: number };

const FIRST_SENTENCE = /^.*?[.!?](?=\s|$)/;

export async function knownSubject(deps: Pick<WorkspaceDeps, 'subjects'>, kidId: string, id: string): Promise<Subject> {
  const subject = (await deps.subjects.read(kidId)).byId(id);
  if (!subject)
    throw new RuleError('Dieses Fach gibt es nicht.', `Unknown subject: ${id}. Use a subject id from the overview.`);
  return subject;
}

export async function knownTopic(
  deps: Pick<WorkspaceDeps, 'topics'>,
  kidId: string,
  subject: string,
  id: string | undefined,
): Promise<string | undefined> {
  if (!id) return undefined;
  const topic = (await deps.topics.read(kidId)).canonical(id);
  if (!topic || topic.subject !== subject)
    throw new RuleError('Dieses Thema gibt es in diesem Fach nicht.', `Unknown topic ${id} in subject ${subject}.`);
  return topic.id;
}

export async function vocabulary(
  deps: Pick<WorkspaceDeps, 'content'>,
  kidId: string,
  subject: string,
): Promise<string[]> {
  return (await deps.content.read(kidId)).words
    .filter((w) => w.subject === subject)
    .flatMap((w) => [w.question, w.answer]);
}

async function sourcesAndTopics(deps: WorkspaceDeps, kidId: string) {
  const [book, files, jobs] = await Promise.all([
    deps.topics.read(kidId),
    deps.materials.list(kidId),
    deps.jobs.readAll(kidId),
  ]);
  const topics = book.list();
  return { topics, sources: approvedSources(files, jobs, topics), finds: pendingFinds(jobs, topics) };
}

export async function isSource(deps: WorkspaceDeps, kidId: string, materialId: string): Promise<boolean> {
  return (await sourcesAndTopics(deps, kidId)).sources.some((s) => s.materialId === materialId);
}

export async function subjectSources(deps: WorkspaceDeps, kidId: string, subject: string) {
  const [{ topics, sources, finds }, notes] = await Promise.all([
    sourcesAndTopics(deps, kidId),
    deps.sources.read(kidId),
  ]);
  const own = sources.filter((s) => s.subject === subject);
  const view = (s: Source): WorkspaceSource => ({
    materialId: s.materialId,
    title: s.title,
    ...(notes.purpose(s.materialId) ? { purpose: notes.purpose(s.materialId) } : {}),
    ...(s.find ? { web: webSource(s.find) } : {}),
  });
  const live = topics.filter((t) => t.subject === subject && !t.mergedInto);
  const reported = notes.gaps(subject);
  const open = openGaps(subject, topics, own, reported);
  const gaps: WorkspaceGap[] = [
    ...open.computed.map((g) => ({ topicId: g.topicId, topic: g.topic, text: g.topic, reported: false })),
    ...open.reported.map((g) => ({
      id: g.id,
      ...(g.topicId ? { topicId: g.topicId, topic: live.find((t) => t.id === g.topicId)?.name } : {}),
      text: g.text,
      reported: true,
    })),
  ];
  return {
    topics: live.map((t) => ({
      id: t.id,
      name: t.name,
      status: t.status,
      method: deps.methods.ofTopic(t).id,
      ...(t.methodBy ? { methodBy: t.methodBy } : {}),
      objectives: t.objectives ?? [],
      sources: own.filter((s) => s.topicId === t.id).map(view),
    })),
    sourcesWithoutTopic: own.filter((s) => !live.some((t) => t.id === s.topicId)).map(view),
    gaps,
    finds: finds
      .filter((f) => f.subject === subject)
      .map((f) => ({ title: f.title, ...(f.topicId ? { topicId: f.topicId } : {}), status: f.status })),
    closedGaps: reported.filter((g) => g.closed),
    contacts: notes.contacts(subject),
  };
}

// Why the summary as data: later conversations read what the app kept, never the page itself.
const webSource = (find: WebFind): NonNullable<WorkspaceSource['web']> => ({
  summary: find.summary,
  sender: find.sender,
  ...(find.kidMayOpen ? { url: find.url } : {}),
});

export async function subjectWorkspace(
  deps: WorkspaceDeps,
  kidId: string,
  subjectId: string,
  records: 'active' | 'all',
): Promise<SubjectWorkspace> {
  const subject = await knownSubject(deps, kidId, subjectId);
  const [missions, profile, log, glossary, notes, sources, book] = await Promise.all([
    deps.missions.read(kidId),
    deps.profiles.read(kidId),
    deps.records.read(kidId),
    deps.glossary.read(kidId),
    deps.notes.read(kidId),
    subjectSources(deps, kidId, subject.id),
    deps.topics.read(kidId),
  ]);
  const kid = profile.state;
  const allTopics = book.list();
  return {
    subject: { id: subject.id, name: subject.name },
    methods: [...deps.methods.list().map((m) => ({ ...m, kind: 'rounds' as const })), LESSON_METHOD],
    mission: missions.forSubject(subject.id) ?? null,
    missionPostponed: missions.postponedOn(subject.id) ?? null,
    frame: { maxMinutes: kid.maxMinutes, freeDays: [...kid.freeDays], book: subject.book },
    ...sources,
    records: log.list({ subject: subject.id, activeOnly: records === 'active' }),
    glossary: glossary.list(subject.id),
    notes: notes.list(subject.id).map(({ topicId, ...note }) => {
      const topic = canonical(allTopics, topicId);
      return {
        ...note,
        ...(topic ? { topicId: topic.id } : {}),
        ...(note.feedback ? { reason: FEEDBACK_LABELS[note.feedback.reason] } : {}),
      };
    }),
  };
}

export async function missionBriefs(deps: WorkspaceDeps, kidId: string): Promise<Record<string, MissionBrief>> {
  const [subjects, missions, notes, { topics, sources }] = await Promise.all([
    deps.subjects.read(kidId),
    deps.missions.read(kidId),
    deps.sources.read(kidId),
    sourcesAndTopics(deps, kidId),
  ]);
  return Object.fromEntries(
    subjects.list().map((s) => {
      const why = missions.forSubject(s.id)?.why;
      return [
        s.id,
        {
          mission: why ? (FIRST_SENTENCE.exec(why)?.[0] ?? why) : null,
          missionPostponed: missions.postponedOn(s.id) ?? null,
          openGaps: openGapCount(openGaps(s.id, topics, sources, notes.gaps(s.id))),
        },
      ];
    }),
  );
}
