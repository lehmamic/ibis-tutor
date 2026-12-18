import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

import type { AnyRequestType } from '../src/main/application/abstractions/Mediator.ts';
import type { Mediator } from '../src/main/application/abstractions/Mediator.ts';
import { createMediator, register } from '../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../src/main/application/behaviors/index.ts';
import { eventText } from '../src/main/application/conversation/eventText.ts';
import { APP_ONLY_EVENTS } from '../src/main/application/conversation/eventText.ts';
import {
  AddAppointmentCommand,
  AddAppointmentCommandHandler,
} from '../src/main/application/goals/commands/AddAppointment.ts';
import { AddGoalCommand, AddGoalCommandHandler } from '../src/main/application/goals/commands/AddGoal.ts';
import {
  DeleteAppointmentCommand,
  DeleteAppointmentCommandHandler,
} from '../src/main/application/goals/commands/DeleteAppointment.ts';
import { PlanGoalCommand, PlanGoalCommandHandler } from '../src/main/application/goals/commands/PlanGoal.ts';
import { RemoveGoalCommand, RemoveGoalCommandHandler } from '../src/main/application/goals/commands/RemoveGoal.ts';
import {
  SyncAppointmentsCommand,
  SyncAppointmentsCommandHandler,
} from '../src/main/application/goals/commands/SyncAppointments.ts';
import { UpdateGoalCommand, UpdateGoalCommandHandler } from '../src/main/application/goals/commands/UpdateGoal.ts';
import {
  UpdatePlanStepCommand,
  UpdatePlanStepCommandHandler,
} from '../src/main/application/goals/commands/UpdatePlanStep.ts';
import { ActInPracticeCommand } from '../src/main/application/ibis/commands/ActInPractice.ts';
import { ChooseSubjectCommand } from '../src/main/application/ibis/commands/ChooseSubject.ts';
import { GetPracticeRoundCommand } from '../src/main/application/ibis/commands/GetPracticeRound.ts';
import { ListPracticeTasksCommand } from '../src/main/application/ibis/commands/ListPracticeTasks.ts';
import { RecordDiagnosisCommand } from '../src/main/application/ibis/commands/RecordDiagnosis.ts';
import { ShowSolutionCommand } from '../src/main/application/ibis/commands/ShowSolution.ts';
import { ShowTaskCommand } from '../src/main/application/ibis/commands/ShowTask.ts';
import { ShowVariantCommand } from '../src/main/application/ibis/commands/ShowVariant.ts';
import { ApproveJobCommand, ApproveJobCommandHandler } from '../src/main/application/jobs/commands/ApproveJob.ts';
import { DecideJobCommand, DecideJobCommandHandler } from '../src/main/application/jobs/commands/DecideJob.ts';
import {
  RecordHomeworkReadingCommand,
  RecordHomeworkReadingCommandHandler,
} from '../src/main/application/jobs/commands/RecordHomeworkReading.ts';
import {
  RecordJobResultCommand,
  RecordJobResultCommandHandler,
} from '../src/main/application/jobs/commands/RecordJobResult.ts';
import {
  UpdateProfileCommand,
  UpdateProfileCommandHandler,
} from '../src/main/application/kids/commands/UpdateProfile.ts';
import type { KidDeps } from '../src/main/application/kids/KidDeps.ts';
import {
  CorrectMaterialCommand,
  CorrectMaterialCommandHandler,
} from '../src/main/application/material/commands/CorrectMaterial.ts';
import {
  MakeExercisesCommand,
  MakeExercisesCommandHandler,
} from '../src/main/application/material/commands/MakeExercises.ts';
import {
  ReportRepresentationMismatchCommand,
  ReportRepresentationMismatchCommandHandler,
} from '../src/main/application/material/commands/ReportRepresentationMismatch.ts';
import {
  FinishPracticeCommand,
  FinishPracticeCommandHandler,
} from '../src/main/application/practice/commands/FinishPractice.ts';
import { ListenCommand, ListenCommandHandler } from '../src/main/application/practice/commands/Listen.ts';
import { NextTaskCommand, NextTaskCommandHandler } from '../src/main/application/practice/commands/NextTask.ts';
import {
  StartPracticeCommand,
  StartPracticeCommandHandler,
} from '../src/main/application/practice/commands/StartPractice.ts';
import {
  SubmitAnswerCommand,
  SubmitAnswerCommandHandler,
} from '../src/main/application/practice/commands/SubmitAnswer.ts';
import { AddSubjectCommand, AddSubjectCommandHandler } from '../src/main/application/subjects/commands/AddSubject.ts';
import { AddTopicCommand, AddTopicCommandHandler } from '../src/main/application/topics/commands/AddTopic.ts';
import { MergeTopicsCommand, MergeTopicsCommandHandler } from '../src/main/application/topics/commands/MergeTopics.ts';
import {
  MoveMaterialCommand,
  MoveMaterialCommandHandler,
} from '../src/main/application/topics/commands/MoveMaterial.ts';
import { RenameTopicCommand, RenameTopicCommandHandler } from '../src/main/application/topics/commands/RenameTopic.ts';
import {
  SetTopicMethodCommand,
  SetTopicMethodCommandHandler,
} from '../src/main/application/topics/commands/SetTopicMethod.ts';
import {
  SetTopicStatusCommand,
  SetTopicStatusCommandHandler,
} from '../src/main/application/topics/commands/SetTopicStatus.ts';
import {
  ChangeSheetFeedbackCommand,
  ChangeSheetFeedbackCommandHandler,
} from '../src/main/application/worksheets/commands/ChangeSheetFeedback.ts';
import {
  ComposeWorksheetCommand,
  ComposeWorksheetCommandHandler,
} from '../src/main/application/worksheets/commands/ComposeWorksheet.ts';
import {
  CorrectWorksheetReadingCommand,
  CorrectWorksheetReadingCommandHandler,
} from '../src/main/application/worksheets/commands/CorrectWorksheetReading.ts';
import {
  CreateWorksheetCommand,
  CreateWorksheetCommandHandler,
} from '../src/main/application/worksheets/commands/CreateWorksheet.ts';
import {
  FailWorksheetCheckCommand,
  FailWorksheetCheckCommandHandler,
} from '../src/main/application/worksheets/commands/FailWorksheetCheck.ts';
import {
  GiveSheetFeedbackCommand,
  GiveSheetFeedbackCommandHandler,
} from '../src/main/application/worksheets/commands/GiveSheetFeedback.ts';
import {
  RecordSheetDiagnosisCommand,
  RecordSheetDiagnosisCommandHandler,
} from '../src/main/application/worksheets/commands/RecordSheetDiagnosis.ts';
import {
  RecordWorksheetCheckCommand,
  RecordWorksheetCheckCommandHandler,
} from '../src/main/application/worksheets/commands/RecordWorksheetCheck.ts';
import {
  RemoveSheetFeedbackCommand,
  RemoveSheetFeedbackCommandHandler,
} from '../src/main/application/worksheets/commands/RemoveSheetFeedback.ts';
import { lessonHandlers } from '../src/main/presentation/handlers/lessonHandlers.ts';
import { addDays } from '../src/shared/contracts/dates.ts';
import type { Profile } from '../src/shared/views/kids.ts';
import { findUseCases } from './architecture/conventions.ts';
import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog, TODAY } from './fakes/goals.ts';
import { homeworkJob } from './fakes/homework.ts';
import { ibisWorld } from './fakes/ibis.ts';
import { InMemoryProfileRepository } from './fakes/kids.ts';
import { lessonDeps, newLesson } from './fakes/lessons.ts';
import { materialWorld } from './fakes/materials.ts';
import { practiceWorld, waitingJob } from './fakes/practice.ts';
import { subject } from './fakes/subjects.ts';
import { topic } from './fakes/topics.ts';
import { MATH_READ, MATH_SHEET, worksheetWorld, wrongMathSheet } from './fakes/worksheets.ts';

const KID = 'kim';
const APPLICATION = path.resolve(import.meta.dirname, '..', 'src', 'main', 'application');
const ADR_DIR = path.resolve(import.meta.dirname, '..', 'docs', 'adr');

function world() {
  const w = practiceWorld();
  const events = new RecordingEventLog();
  const profiles = new InMemoryProfileRepository();
  const ws = worksheetWorld(w);
  const mw = materialWorld(w);
  const mediator = createMediator(
    [
      register(AddGoalCommand, new AddGoalCommandHandler(w.deps)),
      register(UpdateGoalCommand, new UpdateGoalCommandHandler(w.deps)),
      register(RemoveGoalCommand, new RemoveGoalCommandHandler(w.deps)),
      register(PlanGoalCommand, new PlanGoalCommandHandler(w.deps)),
      register(UpdatePlanStepCommand, new UpdatePlanStepCommandHandler(w.deps)),
      register(AddAppointmentCommand, new AddAppointmentCommandHandler(w.deps)),
      register(DeleteAppointmentCommand, new DeleteAppointmentCommandHandler(w.deps)),
      register(AddTopicCommand, new AddTopicCommandHandler(w.topicDeps)),
      register(RenameTopicCommand, new RenameTopicCommandHandler(w.topicDeps)),
      register(SetTopicMethodCommand, new SetTopicMethodCommandHandler(w.topicDeps)),
      register(SetTopicStatusCommand, new SetTopicStatusCommandHandler(w.topicDeps)),
      register(MergeTopicsCommand, new MergeTopicsCommandHandler(w.topicDeps)),
      register(MoveMaterialCommand, new MoveMaterialCommandHandler(w.topicDeps)),
      register(StartPracticeCommand, new StartPracticeCommandHandler(w.practiceDeps)),
      register(SubmitAnswerCommand, new SubmitAnswerCommandHandler(w.practiceDeps)),
      register(NextTaskCommand, new NextTaskCommandHandler(w.practiceDeps)),
      register(ListenCommand, new ListenCommandHandler(w.practiceDeps)),
      register(FinishPracticeCommand, new FinishPracticeCommandHandler(w.practiceDeps)),
      register(DecideJobCommand, new DecideJobCommandHandler(w.jobDeps)),
      register(ApproveJobCommand, new ApproveJobCommandHandler(w.jobDeps)),
      register(RecordHomeworkReadingCommand, new RecordHomeworkReadingCommandHandler(w.jobDeps)),
      register(RecordJobResultCommand, new RecordJobResultCommandHandler(w.jobDeps)),
      register(SyncAppointmentsCommand, new SyncAppointmentsCommandHandler(w.deps)),
      register(CorrectMaterialCommand, new CorrectMaterialCommandHandler(mw.materialDeps)),
      register(MakeExercisesCommand, new MakeExercisesCommandHandler(mw.materialDeps)),
      register(ReportRepresentationMismatchCommand, new ReportRepresentationMismatchCommandHandler(mw.materialDeps)),
      register(CreateWorksheetCommand, new CreateWorksheetCommandHandler(ws.worksheetDeps)),
      register(ComposeWorksheetCommand, new ComposeWorksheetCommandHandler(ws.worksheetDeps)),
      register(RecordWorksheetCheckCommand, new RecordWorksheetCheckCommandHandler(ws.worksheetDeps)),
      register(RecordSheetDiagnosisCommand, new RecordSheetDiagnosisCommandHandler(ws.worksheetDeps)),
      register(FailWorksheetCheckCommand, new FailWorksheetCheckCommandHandler(ws.worksheetDeps)),
      register(CorrectWorksheetReadingCommand, new CorrectWorksheetReadingCommandHandler(ws.worksheetDeps)),
      register(ChangeSheetFeedbackCommand, new ChangeSheetFeedbackCommandHandler(ws.worksheetDeps)),
      register(GiveSheetFeedbackCommand, new GiveSheetFeedbackCommandHandler(ws.worksheetDeps)),
      register(RemoveSheetFeedbackCommand, new RemoveSheetFeedbackCommandHandler(ws.worksheetDeps)),
      ...lessonHandlers(lessonDeps(w)),
      ...outsideGoals(w, events, profiles),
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
        w.days,
        w.sessions,
        w.progress,
        w.learning,
        w.workspace.notes,
        w.material,
        mw.store,
        w.library,
        mw.materials,
        w.content.repository,
        w.jobs,
        ws.files,
        ws.worksheets,
        w.practices,
        w.lessons,
        w.references,
        profiles,
      ],
      events,
      eventHandlers: w.eventHandlers,
    }),
  );
  w.topics.topics.push(topic('tp-a'), topic('tp-b'));
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g-1',
        title: 'Unité 2',
        subject: 'fr',
        kind: 'topic',
        scope: { topicIds: ['tp-a'] },
        status: 'active',
        created: TODAY,
      },
    ],
    plan: [
      {
        id: 's-1',
        goalId: 'g-1',
        subject: 'fr',
        date: addDays(TODAY, 1),
        minutes: 15,
        kind: 'practice',
        title: 'Üben',
        focus: [],
        status: 'open',
      },
    ],
    appointments: [{ id: 'a-1', type: 'homework', subject: 'fr', title: 'Heft', date: addDays(TODAY, 2) }],
  });
  w.record.content = {
    subjects: [{ id: 'fr', name: 'Französisch', listening: true }],
    words: [],
    states: {},
    tasks: [
      {
        id: 't-1',
        subject: 'fr',
        topic: 'Familie',
        level: 1,
        kind: 'word',
        question: ['die Mutter'],
        solutions: ['la mère'],
        listen: { lang: 'fr-FR', lines: [{ text: 'la mère' }] },
        explain: '',
        hint: '',
        topicId: 'tp-a',
      },
    ],
  };
  w.jobs.files.set('job-1', waitingJob('job-1'));
  mw.materials.files.push({ id: 'm-1', source: 'text', files: [], text: 'Familie', jobId: 'job-1', created: TODAY });
  ws.worksheets.files.set('ws-r', {
    id: 'ws-r',
    code: 'A2B',
    subject: 'fr',
    title: 'Blatt',
    test: false,
    tasks: w.content.repository.tasks.slice(0, 4),
    created: TODAY,
    status: 'returned',
    scans: ['ws-r-scan.jpg'],
  });
  ws.worksheets.files.set(MATH_SHEET, wrongMathSheet());
  return { mediator, events, w };
}

// Why: these stores answer like after a save, so only the command's own events count.
function outsideGoals(
  w: ReturnType<typeof practiceWorld>,
  events: RecordingEventLog,
  profiles: InMemoryProfileRepository,
) {
  const profile: Profile = {
    id: KID,
    nickname: 'Kim',
    avatar: '🦉',
    age: 11,
    grade: '',
    about: '',
    maxMinutes: 30,
    freeDays: [],
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: TODAY,
  };
  profiles.files.set(KID, profile);
  const kidDeps = {
    profiles,
    mode: { isAdults: () => false, isAdultProfile: () => false },
    clock: w.deps.clock,
  } as unknown as KidDeps;
  return [
    register(UpdateProfileCommand, new UpdateProfileCommandHandler(kidDeps)),
    register(AddSubjectCommand, new AddSubjectCommandHandler({ subjects: w.subjects })),
  ];
}

type World = ReturnType<typeof world>;

const readyLesson =
  (solved: number[]) =>
  ({ w }: World) => {
    w.lessons.files.set(KID, [{ ...newLesson('ls-1'), status: 'ready', progress: { solved } }]);
  };

const checkedSheet = ({ mediator }: World) =>
  mediator.send(RecordWorksheetCheckCommand, {
    kidId: KID,
    sheetId: 'ws-r',
    answer: { items: [{ n: 1, read: 'mot1' }] },
  });

const sheetWithFeedback = ({ w }: World) => {
  w.workspace.notes.files.set(KID, [
    {
      id: 'note-1',
      subject: 'fr',
      text: 'Mit dem Zahlenstrahl.',
      by: 'kid',
      feedback: { reason: 'otherWay', sheetId: 'ws-r', code: 'A2B' },
      created: TODAY,
      updated: TODAY,
    },
  ]);
};

const SETUP: Record<string, (w: World) => Promise<unknown> | void> = {
  'jobs/RecordHomeworkReading': ({ w }) => {
    w.jobs.files.set('job-9', homeworkJob([], { id: 'job-9', status: 'running', homework: {} }));
  },
  'lessons/AnswerLessonQuestion': readyLesson([]),
  'lessons/FinishLesson': readyLesson([1, 3]),
  'lessons/WithdrawLesson': (made) => {
    readyLesson([])(made);
    made.w.actor.parentsOpen = true;
  },
  'lessons/WithdrawReference': ({ w }) => {
    w.references.files.set(KID, [
      {
        id: 'rf-1',
        subject: 'fr',
        topicId: 'tp-a',
        status: 'ready',
        versions: [
          {
            title: 'Die Familie',
            mainSource: { materialId: 'm-1', label: 'dis donc!' },
            blocks: [{ type: 'rule', text: 'Merke: la für weiblich.', source: { materialId: 'm-1' } }],
            missing: [],
            dropped: 0,
            version: 1,
            jobId: 'job-r',
            created: '2026-12-16',
            by: 'parents',
            lessonIds: [],
          },
        ],
      },
    ]);
    w.actor.parentsOpen = true;
  },
  'practice/FinishPractice': async ({ mediator }: { mediator: Mediator }) => {
    await mediator.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed' });
    await mediator.send(SubmitAnswerCommand, { kidId: KID, text: 'la mère' });
  },
  'jobs/DecideJob': ({ w }) => {
    w.actor.parentsOpen = true;
  },
  'topics/SetTopicMethod': ({ w }) => {
    w.actor.parentsOpen = true;
  },
  'material/ReportRepresentationMismatch': ({ w }) => {
    w.content.repository.tasks.push({
      id: 't-fig',
      subject: 'fr',
      topic: 'Zahlen',
      level: 1,
      kind: 'number',
      question: ['Wo ist 40?'],
      solutions: ['40'],
      explain: '',
      hint: '',
      original: 'job-0-0.png',
    });
  },
  'jobs/RecordJobResult': ({ w }) => {
    w.jobs.files.set('job-1', waitingJob('job-1', { status: 'running' }));
  },
  'jobs/ApproveJob': ({ w }) => {
    w.mode.adults = true;
    w.mode.adultProfile = KID;
  },
  'worksheets/CorrectWorksheetReading': async ({ mediator }) => {
    await mediator.send(RecordWorksheetCheckCommand, {
      kidId: KID,
      sheetId: 'ws-r',
      answer: { items: [{ n: 1, read: 'mot1' }] },
    });
  },
  'worksheets/GiveSheetFeedback': checkedSheet,
  'worksheets/ChangeSheetFeedback': sheetWithFeedback,
  'worksheets/RemoveSheetFeedback': sheetWithFeedback,
  'worksheets/RecordSheetDiagnosis': async ({ w, mediator }) => {
    w.subjects.subjects.push(subject('ma', 'Mathe'));
    await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: MATH_SHEET, answer: MATH_READ });
  },
  'goals/SyncAppointments': ({ w }) => {
    w.goals.seed(KID, {
      goals: [],
      plan: [],
      appointments: [{ id: 'a-2', type: 'exam', subject: 'fr', title: 'Prüfung', date: addDays(TODAY, 9) }],
    });
  },
};

type Step = (send: (type: AnyRequestType, input: Record<string, unknown>) => Promise<unknown>) => Promise<unknown>;

const PRACTICE_STEPS: Record<string, Step> = {
  'practice/StartPractice': (send) => send(StartPracticeCommand, { subjectId: 'fr', mode: 'mixed' }),
  'practice/Listen': (send) => send(ListenCommand, {}),
  'practice/SubmitAnswer': (send) => send(SubmitAnswerCommand, { text: 'la mère' }),
  'practice/NextTask': (send) => send(NextTaskCommand, {}),
};

const IBIS_STEPS: Record<string, Step> = {
  'ibis/ChooseSubject': (send) => send(ChooseSubjectCommand, { args: { subjectId: 'ma' } }),
  'ibis/ShowTask': (send) => send(ShowTaskCommand, { args: { taskId: 'm1' } }),
  'ibis/ActInPractice': (send) => send(ActInPracticeCommand, { action: { type: 'answer', text: 'falsch' } }),
  'ibis/RecordDiagnosis': (send) =>
    send(RecordDiagnosisCommand, { args: { label: 'operation', step: 'zählt zusammen statt ab' } }),
  'ibis/ShowSolution': (send) => send(ShowSolutionCommand, { args: {} }),
  'ibis/ListPracticeTasks': (send) => send(ListPracticeTasksCommand, { args: {} }),
  'ibis/GetPracticeRound': (send) => send(GetPracticeRoundCommand, { args: {} }),
  'ibis/ShowVariant': (send) =>
    send(ShowVariantCommand, {
      args: {
        baseTaskId: 'm1',
        question: ['Neue Frage'],
        solutions: ['neu'],
        hint: '',
        explain: '',
        check: { way: 'secondWay', result: 'neu' },
      },
    }),
};

const SILENT_BECAUSE = {
  'practice/': 'ADR-005',
  'ibis/RecordDiagnosis': 'ADR-020',
  'ibis/': 'ADR-010',
} as const;

const SILENT = new Set([...Object.keys(PRACTICE_STEPS), ...Object.keys(IBIS_STEPS)]);

const QUIET_BECAUSE = {
  'app and parents': 'ADR-006',
  "Ibis' own action": 'ADR-006',
  'handed to a job': 'ADR-006',
  'no change': 'ADR-006',
  'parents take material back': 'ADR-006',
  'step of a running job': 'ADR-009',
  'job progress, cancel and file fixes': 'ADR-014',
  'teach workspace': 'ADR-011',
  'app feedback': 'ADR-013',
  'worksheet folder': 'ADR-030',
} as const;

const QUIET: Record<string, keyof typeof QUIET_BECAUSE> = {
  'kids/AddKid': 'app and parents',
  'kids/RemoveKid': 'app and parents',
  'kids/DrawAvatar': 'app and parents',
  'kids/CancelAvatarDrawing': 'app and parents',
  'kids/KeepAvatar': 'app and parents',
  'kids/RemoveAvatar': 'app and parents',
  'parents/SetPassword': 'app and parents',
  'parents/LogIn': 'app and parents',
  'parents/LogOut': 'app and parents',
  'settings/SetMode': 'app and parents',
  'setup/TestAgent': 'app and parents',
  'setup/CheckAgentUsage': 'app and parents',
  'setup/ChooseAgent': 'app and parents',
  'setup/CheckSetup': 'app and parents',
  'settings/SetAgents': 'app and parents',
  'settings/SetTheme': 'app and parents',
  'settings/SetWeekStart': 'app and parents',
  'settings/SetSourceSearch': 'app and parents',
  'settings/SetRewards': 'app and parents',
  'settings/SetPracticeAmounts': 'app and parents',
  'settings/SetLessonApproval': 'app and parents',
  'lessons/NoticeLesson': 'app and parents',
  'lessons/RequestLesson': "Ibis' own action",
  'lessons/ShowLesson': "Ibis' own action",
  'lessons/RecordLessonDraft': 'step of a running job',
  'lessons/RequestReference': "Ibis' own action",
  'lessons/RecordReferenceDraft': 'step of a running job',
  'lessons/PrintReference': 'no change',
  'lessons/PrintGlossary': 'no change',
  'sources/AddMaterialLink': 'handed to a job',
  'sources/RequestSourceSearch': "Ibis' own action",
  'sources/RecordSourceFinds': 'step of a running job',
  'sources/OpenFind': 'no change',
  'settings/PickFolder': 'app and parents',
  'settings/OpenVoiceSettings': 'app and parents',
  'subjects/SetSubjectLanguages': 'app and parents',
  'subjects/SetListening': 'app and parents',
  'subjects/ChooseVoice': 'app and parents',
  'settings/RetryFolder': 'app and parents',
  'settings/UseDefaultFolder': 'app and parents',
  'settings/MoveFolder': 'app and parents',
  'updates/CheckForUpdates': 'app and parents',
  'updates/SetAutoUpdates': 'app and parents',
  'updates/SetUpdateChannel': 'app and parents',
  'updates/InstallUpdate': 'app and parents',
  'setup/RunSetupStep': 'app and parents',
  'logging/OpenLog': 'app and parents',
  'logging/SaveLog': 'app and parents',
  'logging/OpenLogViewer': 'app and parents',
  'logging/ReportRendererError': 'no change',
  'logging/MarkStartup': 'no change',
  'feedback/PrepareFeedback': 'app feedback',
  'feedback/SubmitFeedback': 'app feedback',
  'feedback/SendFeedback': 'app feedback',
  'feedback/DiscardFeedback': 'app feedback',
  'feedback/ShowFeedbackFiles': 'app feedback',
  'feedback/CopyFeedback': 'app feedback',
  'goals/SetDayTimes': "Ibis' own action",
  'worksheets/ClarifyWorksheetItem': "Ibis' own action",
  'ibis/OpenIbis': "Ibis' own action",
  'ibis/KidSays': "Ibis' own action",
  'ibis/AnswerIbisForm': "Ibis' own action",
  'ibis/SetIbisPage': "Ibis' own action",
  'ibis/StartIbisPractice': "Ibis' own action",
  'ibis/TalkSay': "Ibis' own action",
  'ibis/WriteNote': "Ibis' own action",
  'ibis/HandOverIbisEvents': "Ibis' own action",
  'ibis/OpenPage': "Ibis' own action",
  'ibis/AskDays': "Ibis' own action",
  'ibis/AskSelfRating': "Ibis' own action",
  'ibis/StartPracticeFromTalk': "Ibis' own action",
  'ibis/CreateIbisWorksheet': "Ibis' own action",
  'ibis/PracticeSay': "Ibis' own action",
  'ibis/ShowModel': "Ibis' own action",
  'ibis/Speak': "Ibis' own action",
  'ibis/FinishSession': "Ibis' own action",
  'material/UploadMaterial': 'handed to a job',
  'material/UploadHomework': 'handed to a job',
  'material/AddMaterialText': 'handed to a job',
  'jobs/RetryJob': 'handed to a job',
  'worksheets/ReturnWorksheet': 'handed to a job',
  'worksheets/OpenWorksheet': 'worksheet folder',
  'worksheets/RemoveWorksheet': 'worksheet folder',
  'worksheets/AddWorksheetPhotos': 'handed to a job',
  'material/WithdrawMaterial': 'parents take material back',
  'jobs/StartJobRun': 'step of a running job',
  'jobs/FailJob': 'step of a running job',
  'jobs/RecordJobProgress': 'job progress, cancel and file fixes',
  'jobs/CancelJob': 'job progress, cancel and file fixes',
  'material/RemoveMaterialFile': 'job progress, cancel and file fixes',
  'material/ReplaceMaterialFile': 'job progress, cancel and file fixes',
  'jobs/FinishCheckJob': 'step of a running job',
  'ibis/ProposeMethod': "Ibis' own action",
  'ibis/ProposeMission': 'teach workspace',
  'workspace/AddTerm': 'teach workspace',
  'workspace/UpdateTerm': 'teach workspace',
  'workspace/AnnotateSource': 'teach workspace',
  'workspace/NoteGap': 'teach workspace',
  'workspace/AddNote': 'teach workspace',
  'workspace/UpdateNote': 'teach workspace',
  'records/AddLearningRecord': 'teach workspace',
  'workspace/SetMission': 'teach workspace',
  'workspace/CorrectTerm': 'teach workspace',
  'workspace/SetSourcePurpose': 'teach workspace',
  'workspace/CloseGap': 'teach workspace',
  'workspace/SaveContact': 'teach workspace',
  'workspace/RemoveContact': 'teach workspace',
  'workspace/SaveNote': 'teach workspace',
  'workspace/RemoveNote': 'teach workspace',
  'records/CorrectLearningRecord': 'teach workspace',
};

const CASES: Record<string, Record<string, unknown>> = {
  'goals/AddAppointment': { type: 'homework', subject: 'fr', title: 'Heft', date: addDays(TODAY, 3) },
  'goals/AddGoal': { title: 'Wörter', subject: 'fr', kind: 'topic', topicIds: ['tp-b'] },
  'goals/DeleteAppointment': { appointmentId: 'a-1' },
  'goals/PlanGoal': {
    goalId: 'g-1',
    steps: [{ date: addDays(TODAY, 1), minutes: 15, kind: 'practice', title: 'Üben' }],
  },
  'goals/RemoveGoal': { goalId: 'g-1' },
  'goals/SyncAppointments': {},
  'goals/UpdateGoal': { goalId: 'g-1', title: 'Unité 3' },
  'goals/UpdatePlanStep': { stepId: 's-1', status: 'done' },
  'topics/AddTopic': { subjectId: 'fr', name: 'Unité 3' },
  'topics/MergeTopics': { topicId: 'tp-a', intoId: 'tp-b' },
  'topics/MoveMaterial': { materialId: 'm-1', topicId: 'tp-b' },
  'topics/RenameTopic': { topicId: 'tp-a', name: 'Unité 1' },
  'topics/SetTopicMethod': { topicId: 'tp-a', method: 'flashcards' },
  'topics/SetTopicStatus': { topicId: 'tp-a', status: 'done' },
  'practice/FinishPractice': {},
  'jobs/DecideJob': { jobId: 'job-1', approve: true },
  'jobs/ApproveJob': { jobId: 'job-1' },
  'jobs/RecordJobResult': { jobId: 'job-1', answer: { title: 'Unité 2', ...waitingJob('job-1').result }, pages: 1 },
  'jobs/RecordHomeworkReading': { jobId: 'job-9', answer: { tasks: [{ question: '3 + 4 =' }] } },
  'kids/UpdateProfile': { nickname: 'Kimi' },
  'subjects/AddSubject': { name: 'Mathe', book: '', color: '#000000' },
  'material/CorrectMaterial': { materialId: 'm-1', change: { subject: 'fr' } },
  'material/MakeExercises': { subjectId: 'fr', topicId: 'tp-a' },
  'material/ReportRepresentationMismatch': { taskId: 't-fig', by: 'kid' },
  'worksheets/CreateWorksheet': { subjectId: 'fr' },
  'worksheets/ComposeWorksheet': { sheet: { subject: 'fr', count: 4 } },
  'worksheets/RecordWorksheetCheck': {
    sheetId: 'ws-r',
    answer: {
      items: [
        { n: 1, read: 'mot1' },
        { n: 2, read: 'x' },
        { n: 3, read: '', unsure: true },
        { n: 4, read: 'mot4' },
      ],
    },
  },
  'worksheets/RecordSheetDiagnosis': {
    sheetId: MATH_SHEET,
    answer: { items: [{ n: 1, label: 'regrouping', step: '40 − 10 statt 30 − 10' }] },
  },
  'worksheets/GiveSheetFeedback': { sheetId: 'ws-r', n: 1, reason: 'tooHard' },
  'worksheets/ChangeSheetFeedback': { noteId: 'note-1', text: 'Mit dem Meter.' },
  'worksheets/RemoveSheetFeedback': { noteId: 'note-1' },
  'worksheets/FailWorksheetCheck': { sheetId: 'ws-r', error: 'Das Foto ist unscharf.' },
  'worksheets/CorrectWorksheetReading': { sheetId: 'ws-r', n: 2, read: 'mot2' },
  'lessons/AnswerLessonQuestion': { lessonId: 'ls-1', block: 1, answer: 'la mère' },
  'lessons/FinishLesson': { lessonId: 'ls-1' },
  'lessons/WithdrawLesson': { lessonId: 'ls-1' },
  'lessons/WithdrawReference': { referenceId: 'rf-1' },
};

const commands = findUseCases(APPLICATION).filter((u) => u.kind === 'command');

test('the table has a case for every command and no case for a command that is gone', () => {
  const found = commands.map((c) => `${c.aggregate}/${c.name}`).sort();
  assert.deepEqual([...Object.keys(CASES), ...SILENT, ...Object.keys(QUIET)].sort(), found);
});

test('every quiet and silent command names an accepted ADR that allows it', () => {
  const adrs = fs.readdirSync(ADR_DIR);
  const named = new Set([...Object.values(QUIET_BECAUSE), ...Object.values(SILENT_BECAUSE)]);
  for (const adr of named) {
    const file = adrs.find((f) => f.startsWith(adr.replace('ADR-', '') + '-'));
    assert.ok(file, `${adr} has no file in docs/adr`);
    assert.match(fs.readFileSync(path.join(ADR_DIR, file), 'utf8'), /## Status\s+Accepted/, `${adr} is not accepted`);
  }
  for (const key of SILENT)
    assert.ok(
      Object.keys(SILENT_BECAUSE).some((prefix) => key.startsWith(prefix)),
      `${key}: no ADR allows this step`,
    );
});

const written = (events: RecordingEventLog) => events.written.flatMap((w) => w.events);

test('the steps of a practice alone raise no event (ADR-005)', async () => {
  const { mediator, events } = world();
  for (const [key, step] of Object.entries(PRACTICE_STEPS)) {
    await step((type, input) => mediator.send(type, { kidId: KID, ...input }));
    assert.deepEqual(written(events), [], `${key} raised an event`);
  }
});

test('the steps of a practice with Ibis raise no event (ADR-010)', async () => {
  const w = ibisWorld();
  const episode = await w.start({ subjectId: 'ma' });
  w.events.written.length = 0;
  for (const [key, step] of Object.entries(IBIS_STEPS)) {
    await step((type, input) =>
      key === 'ibis/ActInPractice'
        ? w.as('kid').send(type, { kidId: KID, ...input })
        : w.as('ibis').send(type, { kidId: episode.kidId, token: episode.token, ...input }),
    );
    assert.deepEqual(written(w.events), [], `${key} raised an event`);
  }
});

for (const command of commands) {
  const key = `${command.aggregate}/${command.name}`;
  if (SILENT.has(key) || QUIET[key]) continue;
  test(`${key} raises a domain event with a sentence for Ibis`, async () => {
    const input = CASES[key];
    assert.ok(input, `no case for ${key} in writingHandlersRaiseEvents.test.ts`);
    const module = (await import(pathToFileURL(command.file!).href)) as Record<string, AnyRequestType>;
    const made = world();
    const { mediator, events } = made;
    await SETUP[key]?.(made);
    events.written.length = 0;
    await mediator.send(module[`${command.name}Command`], { kidId: KID, ...input });
    const raised = events.written.flatMap((w) => w.events).filter((e) => !APP_ONLY_EVENTS.includes(e.type));
    assert.ok(raised.length > 0, `${key} raised no event`);
    for (const e of raised) assert.ok(eventText(e), `no sentence for ${e.type}`);
  });
}
