import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { DecideJobCommand, DecideJobCommandHandler } from '../../src/main/application/jobs/commands/DecideJob.ts';
import {
  RecordJobResultCommand,
  RecordJobResultCommandHandler,
} from '../../src/main/application/jobs/commands/RecordJobResult.ts';
import {
  GetRevisionPromptQuery,
  GetRevisionPromptQueryHandler,
} from '../../src/main/application/jobs/queries/GetRevisionPrompt.ts';
import {
  ReportRepresentationMismatchCommand,
  ReportRepresentationMismatchCommandHandler,
} from '../../src/main/application/material/commands/ReportRepresentationMismatch.ts';
import { ListInboxQuery, ListInboxQueryHandler } from '../../src/main/application/material/queries/ListInbox.ts';
import {
  DrawRepresentationQuery,
  DrawRepresentationQueryHandler,
} from '../../src/main/application/representations/queries/DrawRepresentation.ts';
import {
  FindRepresentationsQuery,
  FindRepresentationsQueryHandler,
} from '../../src/main/application/representations/queries/FindRepresentations.ts';
import {
  GetRepresentationStatsQuery,
  GetRepresentationStatsQueryHandler,
} from '../../src/main/application/representations/queries/GetRepresentationStats.ts';
import {
  GetTaskOriginalQuery,
  GetTaskOriginalQueryHandler,
} from '../../src/main/application/representations/queries/GetTaskOriginal.ts';
import type { RepresentationDeps } from '../../src/main/application/representations/RepresentationDeps.ts';
import type { Task } from '../../src/main/domain/content/types.ts';
import type { Job } from '../../src/main/domain/material/types.ts';
import { FakeLocks, RecordingEventLog } from './goals.ts';
import { FakeIbisSessions } from './ibis.ts';
import { materialWorld } from './materials.ts';
import { practiceWorld, waitingJob } from './practice.ts';
import { topic } from './topics.ts';

export const KID = 'kim';

export function representationWorld() {
  const w = practiceWorld();
  const mw = materialWorld(w);
  const sessions = new FakeIbisSessions();
  const events = new RecordingEventLog();
  w.topics.topics.push(topic('tp-a'));
  w.actor.parentsOpen = true;
  const deps: RepresentationDeps = {
    library: w.library,
    images: w.images,
    sessions,
    jobs: w.jobs,
    content: w.content.repository,
    material: w.material,
    kids: w.jobDeps.kids,
    mode: w.jobDeps.mode,
    actor: w.actor,
    clock: w.jobDeps.clock,
  };
  const mediator = createMediator(
    [
      register(FindRepresentationsQuery, new FindRepresentationsQueryHandler(deps)),
      register(DrawRepresentationQuery, new DrawRepresentationQueryHandler(deps)),
      register(GetRepresentationStatsQuery, new GetRepresentationStatsQueryHandler(deps)),
      register(GetTaskOriginalQuery, new GetTaskOriginalQueryHandler(deps)),
      register(ReportRepresentationMismatchCommand, new ReportRepresentationMismatchCommandHandler(mw.materialDeps)),
      register(ListInboxQuery, new ListInboxQueryHandler(mw.materialDeps)),
      register(GetRevisionPromptQuery, new GetRevisionPromptQueryHandler(w.jobDeps)),
      register(RecordJobResultCommand, new RecordJobResultCommandHandler(w.jobDeps)),
      register(DecideJobCommand, new DecideJobCommandHandler(w.jobDeps)),
    ],
    standardBehaviors({
      conversations: sessions,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [w.subjects, w.topics, w.goals, w.content.repository, w.material, w.library, w.jobs],
      events,
      eventHandlers: w.eventHandlers,
    }),
  );
  const job = (id: string, over: Partial<Job> = {}) => w.jobs.files.set(id, waitingJob(id, over));
  const addTask = (task: Partial<Task> & { id: string }) =>
    w.content.repository.tasks.push({
      subject: 'fr',
      topic: 'Zahlen',
      level: 1,
      kind: 'number',
      question: ['Wo ist 40?'],
      solutions: ['40'],
      explain: '',
      hint: '',
      ...task,
    });
  const raised = () => events.written.flatMap((e) => e.events);
  return { ...w, mw, sessions, events, raised, mediator, deps, job, addTask };
}
