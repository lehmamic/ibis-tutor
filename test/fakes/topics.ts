// topics.ts – In-memory stand-ins for what the topic use cases need besides the repositories: the content (words,
// tasks, material entries and jobs), and a world with goals and topics wired like the composition root. topicMediator
// wires the topic use cases through the real behaviors for their tests.
import type { Actor } from '../../src/main/application/abstractions/ICurrentActor.ts';
import type {
  ContentRetag,
  ITopicContent,
  MaterialOfTopic,
  TopicContent,
} from '../../src/main/application/abstractions/ITopicContent.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { AddTopicCommand, AddTopicCommandHandler } from '../../src/main/application/topics/commands/AddTopic.ts';
import {
  MergeTopicsCommand,
  MergeTopicsCommandHandler,
} from '../../src/main/application/topics/commands/MergeTopics.ts';
import {
  MoveMaterialCommand,
  MoveMaterialCommandHandler,
} from '../../src/main/application/topics/commands/MoveMaterial.ts';
import {
  RenameTopicCommand,
  RenameTopicCommandHandler,
} from '../../src/main/application/topics/commands/RenameTopic.ts';
import {
  SetTopicStatusCommand,
  SetTopicStatusCommandHandler,
} from '../../src/main/application/topics/commands/SetTopicStatus.ts';
import { ContentFollowsTopicMerge } from '../../src/main/application/topics/eventHandlers/ContentFollowsTopicMerge.ts';
import { GoalsFollowTopicMerge } from '../../src/main/application/topics/eventHandlers/GoalsFollowTopicMerge.ts';
import {
  GetPracticeScopeQuery,
  GetPracticeScopeQueryHandler,
} from '../../src/main/application/topics/queries/GetPracticeScope.ts';
import {
  GetTopicStatsQuery,
  GetTopicStatsQueryHandler,
} from '../../src/main/application/topics/queries/GetTopicStats.ts';
import type { TopicDeps } from '../../src/main/application/topics/TopicDeps.ts';
import type { TopicEvent } from '../../src/main/domain/topics/events.ts';
import type { TopicProps } from '../../src/main/domain/topics/types.ts';
import type { Task, Word } from '../../src/shared/views/content.ts';
import type { Session, Subject } from '../../src/shared/views/kids.ts';
import type { Job, MaterialEntry } from '../../src/shared/views/material.ts';
import { goalDeps, TODAY } from './goals.ts';
import { FakeLocks, RecordingEventLog } from './goals.ts';

type Item = { id: string; topicId?: string; materialId?: string };

export class InMemoryTopicContent implements ITopicContent {
  tasks: Task[] = [];
  words: Word[] = [];
  sessions: Session[] = [];
  entries: MaterialEntry[] = [];
  jobs: Job[] = [];
  subjects: Subject[] = [];
  // Topic ids an open practice holds.
  practising: string[] = [];
  readonly retags: { which: ContentRetag; topicId: string }[] = [];

  async material(_kidId: string, materialId: string): Promise<MaterialOfTopic | undefined> {
    const entry = this.entries.find((e) => e.id === materialId);
    const job = entry && this.jobs.find((j) => j.id === entry.jobId);
    if (!entry || !job) return undefined;
    return {
      materialId,
      jobId: job.id,
      subjectId: job.subjectId,
      ...(job.topicId ? { topicId: job.topicId } : {}),
      status: job.status,
    };
  }

  async read(): Promise<TopicContent> {
    const material = this.entries.map((e) => ({ ...e, topicId: this.jobs.find((j) => j.id === e.jobId)?.topicId }));
    return {
      tasks: this.tasks,
      words: this.words,
      sessions: this.sessions,
      material,
      inbox: this.jobs,
      subjects: this.subjects,
    };
  }

  async retag(_kidId: string, which: ContentRetag, topicId: string): Promise<void> {
    this.retags.push({ which, topicId });
    const hit = (x: Item) =>
      (!!x.topicId && !!which.topics?.includes(x.topicId)) || (!!which.material && x.materialId === which.material);
    for (const x of [...this.words, ...this.tasks]) if (hit(x)) x.topicId = topicId;
    for (const j of this.jobs)
      if ((j.topicId && which.topics?.includes(j.topicId)) || j.id === which.job) j.topicId = topicId;
  }

  async usesTopic(
    _kidId: string,
    _topics: TopicProps[],
    isHere: (id: string | undefined) => boolean,
    leavingJob?: string,
  ): Promise<boolean> {
    return (
      this.practising.some(isHere) ||
      [...this.words, ...this.tasks].some((x) => isHere(x.topicId)) ||
      this.jobs.some(
        (j) => j.id !== leavingJob && isHere(j.topicId) && j.status !== 'rejected' && j.status !== 'failed',
      )
    );
  }
}

export const topic = (id: string, subject = 'fr', extra: Partial<TopicProps> = {}): TopicProps => ({
  id,
  subject,
  name: id,
  status: 'active',
  created: TODAY,
  ...extra,
});

// One material with its job (and one task made from it), as approval leaves it.
export function addMaterial(
  content: InMemoryTopicContent,
  id: string,
  subject: string,
  topicId: string | undefined,
  status: Job['status'] = 'approved',
): void {
  const jobId = 'job-' + id;
  content.entries.push({
    id,
    source: 'text',
    files: [],
    jobId,
    created: `${TODAY}T08:00:00.000Z`,
    subject,
    topics: [],
    status,
    words: 0,
    tasks: 1,
  } as MaterialEntry);
  content.jobs.push({
    id: jobId,
    kind: 'material',
    status,
    subjectId: subject,
    subject,
    title: id,
    created: TODAY,
    files: [],
    ...(topicId ? { topicId } : {}),
  } as unknown as Job);
  if (status === 'approved')
    content.tasks.push({
      id: 't-' + id,
      subject,
      topic: 'Tag',
      level: 1,
      kind: 'word',
      question: ['q'],
      solutions: ['a'],
      explain: '',
      hint: '',
      jobId,
      materialId: id,
      ...(topicId ? { topicId } : {}),
    } as Task);
}

export function topicDeps(options: Parameters<typeof goalDeps>[0] = {}) {
  const world = goalDeps(options);
  const content = new InMemoryTopicContent();
  const deps: TopicDeps = {
    topics: world.topics,
    goals: world.goals,
    content,
    subjects: world.deps.subjects,
    clock: world.deps.clock,
    ids: world.deps.ids,
  };
  const eventHandlers = [new ContentFollowsTopicMerge(content), new GoalsFollowTopicMerge(world.goals)];
  return { ...world, content, topicDeps: deps, eventHandlers };
}

export function topicMediator() {
  const world = topicDeps();
  const events = new RecordingEventLog();
  const locks = new FakeLocks();
  const deps = world.topicDeps;
  const mediator = createMediator(
    [
      register(AddTopicCommand, new AddTopicCommandHandler(deps)),
      register(RenameTopicCommand, new RenameTopicCommandHandler(deps)),
      register(SetTopicStatusCommand, new SetTopicStatusCommandHandler(deps)),
      register(MergeTopicsCommand, new MergeTopicsCommandHandler(deps)),
      register(MoveMaterialCommand, new MoveMaterialCommandHandler(deps)),
      register(GetPracticeScopeQuery, new GetPracticeScopeQueryHandler(deps)),
      register(GetTopicStatsQuery, new GetTopicStatsQueryHandler(deps)),
    ],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} },
      actor: world.actor,
      folder: { missing: false, moving: false },
      locks,
      participants: [world.topics, world.goals],
      events,
      eventHandlers: world.eventHandlers,
    }),
  );
  const as = (actor: Actor) => {
    world.actor.actor = actor;
    return mediator;
  };
  const told = () => events.written.flatMap((w) => w.events as TopicEvent[]);
  return { ...world, as, told, locks };
}
