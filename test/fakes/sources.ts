import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { ApproveJobCommand, ApproveJobCommandHandler } from '../../src/main/application/jobs/commands/ApproveJob.ts';
import { DecideJobCommand, DecideJobCommandHandler } from '../../src/main/application/jobs/commands/DecideJob.ts';
import {
  AddMaterialLinkCommand,
  AddMaterialLinkCommandHandler,
} from '../../src/main/application/sources/commands/AddMaterialLink.ts';
import { OpenFindCommand, OpenFindCommandHandler } from '../../src/main/application/sources/commands/OpenFind.ts';
import {
  RecordSourceFindsCommand,
  RecordSourceFindsCommandHandler,
} from '../../src/main/application/sources/commands/RecordSourceFinds.ts';
import {
  RequestSourceSearchCommand,
  RequestSourceSearchCommandHandler,
} from '../../src/main/application/sources/commands/RequestSourceSearch.ts';
import {
  GetSourceSearchPromptQuery,
  GetSourceSearchPromptQueryHandler,
} from '../../src/main/application/sources/queries/GetSourceSearchPrompt.ts';
import type { SourceDeps } from '../../src/main/application/sources/SourceDeps.ts';
import type { Profile } from '../../src/main/domain/kids/types.ts';
import type { Job, WebFind } from '../../src/main/domain/material/types.ts';
import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from './goals.ts';
import { practiceWorld } from './practice.ts';
import { subject } from './subjects.ts';
import { topic } from './topics.ts';

export const KID = 'kim';

export const find = (url: string, over: Partial<WebFind> = {}): WebFind => ({
  url,
  title: 'Brüche verstehen',
  sender: 'Lehrmittelverlag',
  reason: 'Offizielle Seite zum Lehrmittel',
  useFor: 'Brüche mit Bildern erklären',
  summary: 'Erklärt Brüche mit Kreisen und Streifen.',
  quotes: [],
  kidMayOpen: false,
  ...over,
});

export const sourceJob = (id: string, over: Partial<Job> = {}): Job => ({
  id,
  kind: 'source',
  materialId: 'm-' + id,
  file: '',
  subjectId: 'ma',
  subject: 'Mathe',
  topicId: 'tp-b',
  title: 'Quelle zu Brüche',
  status: 'waiting',
  created: '2026-12-01T10:00:00.000Z',
  find: find('https://example.ch/' + id),
  ...over,
});

export function sourceWorld() {
  const w = practiceWorld();
  const opened: string[] = [];
  const settings = { on: true };
  w.subjects.subjects.push(subject('ma', 'Mathe', { book: 'Mathematik 5' }));
  w.topics.topics.push(topic('tp-b', 'ma', { name: 'Brüche' }));
  w.profiles.files.set(KID, {
    id: KID,
    nickname: 'Kim',
    avatar: '🦉',
    age: 11,
    grade: '5',
    about: 'mag Pferde',
    maxMinutes: 30,
    freeDays: [],
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: '2026-12-01',
  } as Profile);
  const deps: SourceDeps = {
    jobs: w.jobs,
    materials: w.content.materials,
    subjects: w.subjects,
    topics: w.topics,
    sources: w.sourceNotes,
    profiles: w.profiles,
    settings: { sourceSearch: () => settings.on },
    mode: w.jobDeps.mode,
    actor: w.actor,
    pages: {
      openWebPage: async (url) => {
        opened.push(url);
      },
    },
    clock: w.deps.clock,
    ids: w.deps.ids,
  };
  const events = new RecordingEventLog();
  const mediator = createMediator(
    [
      register(RequestSourceSearchCommand, new RequestSourceSearchCommandHandler(deps)),
      register(AddMaterialLinkCommand, new AddMaterialLinkCommandHandler(deps)),
      register(RecordSourceFindsCommand, new RecordSourceFindsCommandHandler(deps)),
      register(OpenFindCommand, new OpenFindCommandHandler(deps)),
      register(GetSourceSearchPromptQuery, new GetSourceSearchPromptQueryHandler(deps)),
      register(DecideJobCommand, new DecideJobCommandHandler(w.jobDeps)),
      register(ApproveJobCommand, new ApproveJobCommandHandler(w.jobDeps)),
    ],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [
        w.subjects,
        w.topics,
        w.goals,
        w.content.repository,
        w.sourceNotes,
        w.content.materials,
        w.library,
        w.jobs,
      ],
      events,
      eventHandlers: [],
    }),
  );
  const raised = () => events.written.flatMap((e) => e.events);
  const put = (job: Job) => {
    w.jobs.files.set(job.id, job);
    if (job.materialId)
      w.content.materials.files.push({
        id: job.materialId,
        source: 'web',
        files: [],
        jobId: job.id,
        created: job.created,
      });
  };
  return { w, deps, mediator, settings, opened, raised, put };
}
