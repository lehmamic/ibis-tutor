// Why: the view types (src/shared/views) and the saved domain shapes are written twice, because shared code
// may not import the main process. `npm run typecheck` fails here when they drift.
import type * as DomainJobNotices from '../src/main/application/abstractions/IJobNotices.ts';
import type * as DomainContent from '../src/main/domain/content/types.ts';
import type * as DomainFeedback from '../src/main/domain/feedback/types.ts';
import type * as DomainGoals from '../src/main/domain/goals/types.ts';
import type * as DomainKids from '../src/main/domain/kids/types.ts';
import type * as DomainLessons from '../src/main/domain/lessons/types.ts';
import type * as DomainMaterial from '../src/main/domain/material/types.ts';
import type * as DomainMethods from '../src/main/domain/methods/types.ts';
import type * as DomainPractice from '../src/main/domain/practice/types.ts';
import type * as DomainRewards from '../src/main/domain/progress/rewards.ts';
import type * as DomainRecords from '../src/main/domain/records/types.ts';
import type * as DomainRepresentations from '../src/main/domain/representations/types.ts';
import type * as DomainTopics from '../src/main/domain/topics/types.ts';
import type * as DomainWorksheets from '../src/main/domain/worksheets/types.ts';
import type * as DomainWorkspace from '../src/main/domain/workspace/types.ts';
import type * as ViewContent from '../src/shared/views/content.ts';
import type * as ViewFeedback from '../src/shared/views/feedback.ts';
import type * as ViewGoals from '../src/shared/views/goals.ts';
import type * as ViewKids from '../src/shared/views/kids.ts';
import type * as ViewLessons from '../src/shared/views/lessons.ts';
import type * as ViewMaterial from '../src/shared/views/material.ts';
import type * as ViewPractice from '../src/shared/views/practice.ts';
import type * as ViewRepresentations from '../src/shared/views/representations.ts';
import type * as ViewTopics from '../src/shared/views/topics.ts';
import type * as ViewWorksheets from '../src/shared/views/worksheets.ts';
import type * as ViewWorkspace from '../src/shared/views/workspace.ts';

type Fits<D, V> = [D] extends [V] ? true : false;
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

export const fits: true[] = [
  true as Same<DomainLessons.LessonProps, ViewLessons.Lesson>,
  true as Same<DomainLessons.LessonDraft, ViewLessons.LessonDraft>,
  true as Same<DomainLessons.ReferenceProps, ViewLessons.Reference>,
  true as Same<DomainLessons.ReferenceDraft, ViewLessons.ReferenceDraft>,
  true as Same<DomainKids.Profile, ViewKids.Profile>,
  true as Same<DomainKids.Subject, ViewKids.Subject>,
  true as Same<DomainKids.OwnAvatar, ViewKids.OwnAvatar>,
  true as Same<DomainKids.Session, ViewKids.Session>,
  true as Same<DomainMethods.ItemState, ViewKids.ItemState>,
  true as Same<DomainContent.Word, ViewContent.Word>,
  true as Same<DomainContent.Task, ViewContent.Task>,
  true as Same<DomainRepresentations.Representation, ViewRepresentations.Representation>,
  true as Same<DomainRepresentations.KidScene, ViewRepresentations.KidScene>,
  true as Same<DomainPractice.TextDiff, ViewPractice.TextDiff>,
  true as Same<DomainRewards.RewardPart, ViewPractice.RewardPartView>,
  true as Same<DomainMaterial.MaterialFile, ViewMaterial.MaterialFile>,
  true as Same<DomainMaterial.MaterialEntry, ViewMaterial.MaterialEntry>,
  true as Same<DomainMaterial.Job, ViewMaterial.Job>,
  true as Same<DomainMaterial.InboxJob, ViewMaterial.InboxJob>,
  true as Same<DomainMaterial.JobTimingReport, ViewMaterial.JobTimingReport>,
  true as Same<DomainJobNotices.JobEndNote, ViewMaterial.JobEndNoteView>,
  true as Same<DomainMaterial.MaterialTree, ViewMaterial.MaterialTree>,
  true as Same<DomainWorksheets.WorksheetRecord, ViewWorksheets.WorksheetRecord>,
  true as Fits<DomainGoals.GoalProps, ViewGoals.Goal>,
  true as Fits<DomainGoals.PlanStepProps, ViewGoals.PlanStep>,
  true as Fits<DomainGoals.AppointmentProps, ViewGoals.Appointment>,
  true as Fits<DomainTopics.TopicProps, ViewTopics.Topic>,
  true as Same<DomainWorkspace.Mission, ViewWorkspace.Mission>,
  true as Same<DomainWorkspace.MissionEntry, ViewWorkspace.MissionEntry>,
  true as Same<DomainWorkspace.GlossaryTerm, ViewWorkspace.GlossaryTerm>,
  true as Same<DomainWorkspace.SourceNotesFile, ViewWorkspace.SourceNotesFile>,
  true as Same<DomainWorkspace.Note, ViewWorkspace.Note>,
  true as Same<DomainRecords.LearningRecord, ViewWorkspace.LearningRecord>,
  true as Same<DomainFeedback.FeedbackText, ViewFeedback.FeedbackText>,
  true as Same<DomainFeedback.FeedbackChoices, ViewFeedback.FeedbackChoices>,
  true as Same<DomainFeedback.TechDetail, ViewFeedback.TechDetail>,
];
