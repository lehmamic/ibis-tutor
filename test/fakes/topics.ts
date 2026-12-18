import type { Actor } from '../../src/main/application/abstractions/ICurrentActor.ts';
import type { IDomainEventHandler } from '../../src/main/application/abstractions/IDomainEventHandler.ts';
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
  SetTopicMethodCommand,
  SetTopicMethodCommandHandler,
} from '../../src/main/application/topics/commands/SetTopicMethod.ts';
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
  GetTopicDetailsQuery,
  GetTopicDetailsQueryHandler,
} from '../../src/main/application/topics/queries/GetTopicDetails.ts';
import {
  GetTopicStatsQuery,
  GetTopicStatsQueryHandler,
} from '../../src/main/application/topics/queries/GetTopicStats.ts';
import type { TopicDeps } from '../../src/main/application/topics/TopicDeps.ts';
import { LearningStates } from '../../src/main/domain/methods/LearningStates.ts';
import type { ItemStates } from '../../src/main/domain/methods/types.ts';
import { LearningRecordLog } from '../../src/main/domain/records/LearningRecordLog.ts';
import type { LearningRecord } from '../../src/main/domain/records/types.ts';
import type { TopicEvent } from '../../src/main/domain/topics/events.ts';
import { SelfRatings } from '../../src/main/domain/topics/SelfRatings.ts';
import type { SelfRatingFile, TopicProps } from '../../src/main/domain/topics/types.ts';
import { NoteBook } from '../../src/main/domain/workspace/NoteBook.ts';
import type { Note } from '../../src/main/domain/workspace/types.ts';
import type { Task } from '../../src/shared/views/content.ts';
import type { Job } from '../../src/shared/views/material.ts';
import { InMemoryContent } from './content.ts';
import { goalDeps, LIVE_CONVERSATIONS, TODAY } from './goals.ts';
import { FakeLocks, RecordingEventLog } from './goals.ts';
import { testMethods } from './methods.ts';
import { InMemoryOneFile } from './workspace.ts';

export const topic = (id: string, subject = 'fr', extra: Partial<TopicProps> = {}): TopicProps => ({
  id,
  subject,
  name: id,
  status: 'active',
  created: TODAY,
  ...extra,
});

export function addMaterial(
  content: InMemoryContent,
  id: string,
  subject: string,
  topicId: string | undefined,
  status: Job['status'] = 'approved',
): void {
  const jobId = 'job-' + id;
  content.entries.push({ id, source: 'text', files: [], jobId, created: `${TODAY}T08:00:00.000Z` });
  content.jobRepository.files.set(jobId, {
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
  const content = new InMemoryContent();
  const states: ItemStates = {};
  const ratings = new InMemoryOneFile('ratings', SelfRatings.restore, (): SelfRatingFile => ({}));
  const records = new InMemoryOneFile('records', LearningRecordLog.restore, (): LearningRecord[] => []);
  const notes = new InMemoryOneFile('notes', NoteBook.restore, (): Note[] => []);
  const deps: TopicDeps = {
    topics: world.topics,
    goals: world.goals,
    content: content.repository,
    learning: { read: async (kidId) => LearningStates.restore(kidId, states) },
    methods: testMethods,
    worksheets: content.worksheets,
    practices: content.practices,
    sessions: content.sessionRepository,
    ratings,
    notes,
    records,
    materials: content.materials,
    jobs: content.jobRepository,
    subjects: { exists: world.deps.subjects.exists, read: content.subjectList.read },
    clock: world.deps.clock,
    ids: world.deps.ids,
  };
  const eventHandlers: IDomainEventHandler[] = [
    new ContentFollowsTopicMerge(content.repository, content.jobRepository),
    new GoalsFollowTopicMerge(world.goals),
  ];
  return { ...world, content, states, ratings, notes, records, topicDeps: deps, eventHandlers };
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
      register(SetTopicMethodCommand, new SetTopicMethodCommandHandler(deps)),
      register(SetTopicStatusCommand, new SetTopicStatusCommandHandler(deps)),
      register(MergeTopicsCommand, new MergeTopicsCommandHandler(deps)),
      register(MoveMaterialCommand, new MoveMaterialCommandHandler(deps)),
      register(GetPracticeScopeQuery, new GetPracticeScopeQueryHandler(deps)),
      register(GetTopicStatsQuery, new GetTopicStatsQueryHandler(deps)),
      register(GetTopicDetailsQuery, new GetTopicDetailsQueryHandler(deps)),
    ],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: world.actor,
      folder: { missing: false, moving: false },
      locks,
      participants: [
        world.topics,
        world.goals,
        world.content.materials,
        world.content.repository,
        world.content.jobRepository,
      ],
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
