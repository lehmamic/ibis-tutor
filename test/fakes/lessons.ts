import type { Mediator } from '../../src/main/application/abstractions/Mediator.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { ApproveJobCommand, ApproveJobCommandHandler } from '../../src/main/application/jobs/commands/ApproveJob.ts';
import { DecideJobCommand, DecideJobCommandHandler } from '../../src/main/application/jobs/commands/DecideJob.ts';
import type { LessonDeps } from '../../src/main/application/lessons/LessonDeps.ts';
import type { NewLesson } from '../../src/main/domain/lessons/LessonBook.ts';
import type { Job } from '../../src/main/domain/material/types.ts';
import { lessonEventHandlers, lessonHandlers } from '../../src/main/presentation/handlers/lessonHandlers.ts';
import type { IbisTarget } from '../../src/shared/contracts/inputs.ts';
import type { Profile } from '../../src/shared/views/kids.ts';
import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog, TODAY } from './goals.ts';
import { MemoryLogger } from './MemoryLogger.ts';
import { practiceWorld } from './practice.ts';
import { addMaterial, topic } from './topics.ts';
import { workspaceParticipants } from './workspace.ts';

export const KID = 'kim';
export const LESSON_SOURCE = { materialId: 'm-1', page: 'S. 72' };

export const newLesson = (id: string, over: Partial<NewLesson> = {}): NewLesson => ({
  id,
  subject: 'fr',
  topicId: 'tp-a',
  jobId: 'job-' + id,
  created: `${TODAY}T08:00:00.000Z`,
  by: 'parents',
  title: 'Die Familie',
  objective: 'Ich kann die Wörter der Familie.',
  purpose: 'Für den Voci-Test.',
  afterwards: 'die Familie auf Französisch nennen.',
  mainSource: { ...LESSON_SOURCE, label: 'dis donc!' },
  blocks: [
    { type: 'text', text: 'La mère ist die Mutter.', source: LESSON_SOURCE },
    {
      type: 'question',
      kind: 'word',
      question: ['die Mutter'],
      solutions: ['la mère'],
      explain: 'Mutter heisst la mère.',
      source: LESSON_SOURCE,
    },
    { type: 'rule', text: 'Merke: la für weiblich.', source: LESSON_SOURCE },
    {
      type: 'question',
      kind: 'choice',
      question: ['der Vater'],
      choices: ['le père', 'la mère', 'le frère'],
      solutions: ['le père'],
      explain: 'Vater heisst le père.',
      source: LESSON_SOURCE,
    },
  ],
  missing: [],
  dropped: 0,
  ...over,
});

export const lessonAnswer = (over: Record<string, unknown> = {}) => ({
  ...newLesson('x'),
  mainSource: { materialId: 'm-1', page: 'S. 72' },
  ...over,
});

export class FakeTalk {
  readonly opened: { page: IbisTarget; focus?: string }[] = [];
  practising = false;

  openPage(page: IbisTarget, focus?: string): boolean {
    if (this.practising) return false;
    this.opened.push({ page, ...(focus ? { focus } : {}) });
    return true;
  }
}

export function lessonDeps(
  w: ReturnType<typeof practiceWorld>,
  talk = new FakeTalk(),
  logger = new MemoryLogger(),
): LessonDeps {
  return {
    lessons: w.lessons,
    jobs: w.jobs,
    topics: w.topics,
    subjects: w.subjects,
    materials: w.content.materials,
    sources: w.workspace.sources,
    glossary: w.workspace.glossary,
    missions: w.workspace.missions,
    goals: w.goals,
    profiles: w.profiles,
    content: w.content.repository,
    sessions: w.sessions,
    ibis: { talk: () => talk as never },
    logger,
    clock: w.deps.clock,
    ids: w.deps.ids,
  };
}

export function lessonWorld() {
  const w = practiceWorld();
  w.topics.topics.push(topic('tp-a', 'fr', { objectives: ['Ich kann die Wörter der Familie.'] }), topic('tp-b'));
  addMaterial(w.content, 'm-1', 'fr', 'tp-a');
  w.profiles.files.set(KID, {
    id: KID,
    nickname: 'Kim',
    avatar: '🦉',
    age: 11,
    grade: '5',
    about: '',
    maxMinutes: 30,
    freeDays: [],
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: '2026-12-01',
  } as Profile);
  const talk = new FakeTalk();
  const logger = new MemoryLogger();
  const deps = lessonDeps(w, talk, logger);
  const events = new RecordingEventLog();
  const mediator: Mediator = createMediator(
    [
      ...lessonHandlers(deps),
      register(DecideJobCommand, new DecideJobCommandHandler(w.jobDeps)),
      register(ApproveJobCommand, new ApproveJobCommandHandler(w.jobDeps)),
    ],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger,
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [
        w.subjects,
        w.topics,
        w.content.repository,
        ...workspaceParticipants(w.workspace),
        w.lessons,
        w.jobs,
      ],
      events,
      eventHandlers: [...w.eventHandlers, ...lessonEventHandlers(deps)],
    }),
  );
  const raised = () => events.written.flatMap((e) => e.events);
  const job = (id: string) => w.jobs.files.get(id) as Job;
  const lessonJobs = () => [...w.jobs.files.values()].filter((j) => j.kind === 'lesson');
  return { ...w, deps, talk, logger, mediator, events, raised, job, lessonJobs };
}
