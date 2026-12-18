import type { DomainEvent } from '../../domain/DomainEvent.ts';
import type { GoalEvent, LimitFacts, NamedTopic } from '../../domain/goals/events.ts';
import type { KidEvent } from '../../domain/kids/events.ts';
import type { LessonEvent } from '../../domain/lessons/events.ts';
import type { MaterialEvent } from '../../domain/material/events.ts';
import type { MethodEvent } from '../../domain/methods/events.ts';
import type { PracticeEvent } from '../../domain/practice/events.ts';
import type { RepresentationEvent } from '../../domain/representations/events.ts';
import type { SubjectEvent } from '../../domain/subjects/events.ts';
import type { TopicEvent } from '../../domain/topics/events.ts';
import type { TopicStatus } from '../../domain/topics/types.ts';
import type { WorksheetEvent } from '../../domain/worksheets/events.ts';
import type { SheetFeedbackChanged, SheetFeedbackGiven, SheetFeedbackRemoved } from '../../domain/workspace/events.ts';
import type { SheetFeedbackReason } from '../../domain/workspace/types.ts';

type SheetFeedbackEvent = SheetFeedbackGiven | SheetFeedbackChanged | SheetFeedbackRemoved;

export type KnownEvent =
  | GoalEvent
  | TopicEvent
  | KidEvent
  | SubjectEvent
  | MaterialEvent
  | WorksheetEvent
  | PracticeEvent
  | MethodEvent
  | RepresentationEvent
  | LessonEvent
  | SheetFeedbackEvent;

const named = (topics: NamedTopic[]) => topics.map((t) => `«${t.name}» (${t.id})`).join(', ');
const topicNow = (id: string, name: string, status: TopicStatus) =>
  `Kid changed topic ${id}: now «${name}», ${status === 'done' ? 'done (only for repeating)' : 'active'}.`;

const OPEN_LIMIT = (goalId: string) =>
  ` Its limit is not resolved yet: resolve it with resolve_scope, ask the kid, then save it with update_goal (${goalId}); until then practice uses the topics.`;

const SHORT_TEXT = 50;
const ASK_IN_EVENT = 80;
const short = (text: string) => (text.length > SHORT_TEXT ? text.slice(0, SHORT_TEXT - 1) + '…' : text);

const limitNow = (limit: LimitFacts | undefined) =>
  limit ? `limit "${short(limit.text)}"${limit.open ? ' (open)' : ''}` : 'no limit';

const limitMoved = (a: LimitFacts | undefined, b: LimitFacts | undefined) => a?.text !== b?.text || a?.open !== b?.open;

const formSlips = (notes: readonly { n: number; note: string }[]) =>
  ` Task ${notes.map((f) => f.n).join(', ')} counted as right with a small form slip; mention it briefly: ${[...new Set(notes.map((f) => f.note))].join(' ')}`;

const FEEDBACK_SAYS: Record<SheetFeedbackReason, string> = {
  otherWay: 'school solves it another way',
  looksDifferent: 'it looks different from school',
  tooHard: 'it was too hard',
  tooEasy: 'it was too easy',
  unclear: 'the task was unclear',
};

const FEEDBACK_VERB: Record<SheetFeedbackEvent['type'], string> = {
  SheetFeedbackGiven: 'said',
  SheetFeedbackChanged: 'changed the feedback',
  SheetFeedbackRemoved: 'took the feedback back',
};

function sheetFeedbackText(e: SheetFeedbackEvent): string {
  const where = `worksheet ${e.code}${e.n ? `, task ${e.n}` : ''}`;
  const words = e.type === 'SheetFeedbackRemoved' ? '' : ` ("${short(e.text)}")`;
  const use =
    e.reason === 'otherWay' && e.type !== 'SheetFeedbackRemoved'
      ? ' Explain it this way from now on (schoolWays in get_topic_state and get_learner).'
      : '';
  return `Kid ${FEEDBACK_VERB[e.type]} about ${where}: ${FEEDBACK_SAYS[e.reason]}${words}.${use}`;
}

export function eventText(event: DomainEvent): string | undefined {
  const e = event as KnownEvent;
  switch (e.type) {
    case 'GoalAdded':
      return `Kid added goal "${e.title}" (${e.goalId})${e.date ? ' for ' + e.date : ''}${e.newTopics.length ? ` with the new topic(s) ${named(e.newTopics)}` : ''}${e.limit ? `, ${limitNow(e.limit)}` : ''}${e.aim ? `, aim "${short(e.aim)}"` : ''}. A first plan with ${e.steps} steps was made by the fixed rule.${e.limit?.open ? OPEN_LIMIT(e.goalId) : ''}`;
    case 'GoalChanged': {
      const { before, after } = e;
      const what = [
        before.title !== after.title && `title "${before.title}" → "${after.title}"`,
        before.date !== after.date && `date ${before.date ?? 'none'} → ${after.date ?? 'none'}`,
        before.topicIds.join() !== after.topicIds.join() &&
          `topicIds [${before.topicIds.join(', ')}] → [${after.topicIds.join(', ')}]`,
        e.newTopics.length && `new topic(s) ${named(e.newTopics)}`,
        limitMoved(before.limit, after.limit) && `${limitNow(before.limit)} → ${limitNow(after.limit)}`,
        before.aim !== after.aim && (after.aim ? `aim "${short(after.aim)}"` : 'aim removed'),
      ]
        .filter(Boolean)
        .join(', ');
      return `Kid changed goal "${after.title}" (${e.goalId})${what ? ': ' + what : ''}.${e.removedSteps ? ` ${e.removedSteps} open steps on or after the new date were removed.` : ''} Check the plan and re-plan if needed.${after.limit?.open && limitMoved(before.limit, after.limit) ? OPEN_LIMIT(e.goalId) : ''}`;
    }
    case 'GoalRemoved':
      return `Kid deleted goal "${e.title}" (${e.goalId}). Its open steps are gone.`;
    case 'PlanWritten':
      return `The plan of goal "${e.title}" (${e.goalId}) was written: ${e.steps} steps.`;
    case 'PlanStepChanged':
      return `Kid ${e.change === 'moved' ? 'moved to ' + e.date : e.change} step "${e.title}" (${e.stepId}).`;
    case 'ExamPlannedByRule':
      return `There is an exam "${e.title}" on ${e.date}. A first plan was made by the fixed rule.`;
    case 'HomeworkAdded':
      return `Kid added homework "${e.title}" for ${e.date}.`;
    case 'AppointmentDeleted':
      return `Kid deleted the ${e.kind} "${e.title}" on ${e.date}.`;
    case 'TopicAdded':
      return `Kid added topic «${e.name}» (${e.topicId}) to subject ${e.subject}.`;
    case 'TopicRenamed':
      return topicNow(e.topicId, e.name, e.status);
    case 'TopicStatusChanged':
      return topicNow(e.topicId, e.name, e.status);
    case 'TopicMethodChanged':
      return `The parents chose the learning method «${e.method}» for topic «${e.name}» (${e.topicId}). Keep it.`;
    case 'TopicSecured':
      return `Evidence: all ${e.items} items of topic «${e.name}» (${e.topicId}, subject ${e.subject}) are secure with the method «${e.method}». Praise the kid and write it down with add_learning_record (kind understood).`;
    case 'TopicMerged':
      return e.reason === 'kid'
        ? `Kid merged topic «${e.fromName}» (${e.fromId}) into «${e.intoName}» (${e.intoId}); its material, words and tasks moved along.`
        : `Topic «${e.fromName}» (${e.fromId}) lost its material and went into «${e.intoName}» (${e.intoId}), where the material went; its goals and steps followed.`;
    case 'MaterialMoved':
      return `Kid moved material ${e.materialId} to topic ${e.topicId}.`;
    case 'TopicRemoved':
      return `Topic «${e.name}» (${e.topicId}) was removed: no material is left in it${e.removed.length ? ` (with the topics merged into it: ${e.removed.join(', ')})` : ''}.`;
    case 'ProfileChanged': {
      const changed = [
        e.nickname !== undefined && `name "${e.nickname}"`,
        e.grade !== undefined && `class/course "${e.grade}"`,
        (e.about ?? e.goal) !== undefined && `about the kid "${e.about ?? e.goal}"`,
        e.maxMinutes !== undefined && `at most ${e.maxMinutes} minutes per day`,
        e.age !== undefined && `age ${e.age}`,
      ].filter(Boolean);
      return 'The profile was changed: ' + changed.join(', ') + '.';
    }
    case 'PracticeFinished':
      // Why: result first, names after it, because an event holds only 300 characters (learning.ts).
      return `Kid practised alone: ${e.right} of ${e.total} right (${e.mode}, ${e.subjectName}${e.covers ? ', ' + e.covers : ''}).`;
    case 'KidWroteWhileAway':
      return 'While Ibis was away, the kid wrote: ' + e.text;
    case 'PracticeInterrupted':
      return `Practice was interrupted after ${e.total} tasks (${e.right} right on the first try). It was saved. Offer to continue with a new practice in the same scope: start_practice with ${JSON.stringify(e.start)}.`;
    case 'WorksheetCheckFailed':
      return `Worksheet ${e.code} (${e.sheetId}) could not be checked: ${e.error} Tell the kid kindly and ask for a new photo («Blatt zurückgeben»).`;
    case 'WorksheetChecked':
      return (
        `Worksheet ${e.code} (${e.sheetId}) ${e.added ? 'checked again with added photos' : 'checked'}: ${e.right} of ${e.total} right` +
        (e.unsure.length
          ? `, ${e.unsure.length} unsure (task ${e.unsure.join(', ')}: ask the kid, then resolve_unsure)`
          : '') +
        '.' +
        (e.step ? ` It did plan step "${e.step.title}" (${e.step.id}), which is ticked off now.` : '') +
        (e.formNotes?.length ? formSlips(e.formNotes) : '')
      );
    case 'WorksheetReadingCorrected':
      return `Worksheet ${e.code} (${e.sheetId}): the kid typed what is on the sheet for task ${e.n}; the app judged it ${e.correct ? 'right' : 'wrong'}. It counts now.`;
    case 'SheetFeedbackGiven':
    case 'SheetFeedbackChanged':
    case 'SheetFeedbackRemoved':
      return sheetFeedbackText(e);
    case 'WorksheetDiagnosed':
      return `Worksheet ${e.code} (${e.sheetId}): first wrong steps found, ${e.found.map((f) => `task ${f.n} ${f.label}`).join(', ')}. They count as stumbling blocks of the topic; use them for the plan and the next practice.`;
    case 'MaterialRead':
      return `Material "${e.title}" was read (${e.subject || 'no subject found'}${e.topics.length ? ': ' + e.topics.join(', ') : ''}, ${e.tasks} tasks). ${e.adults ? 'It could not be taken over yet.' : "It waits for the parents' approval."}`;
    case 'HomeworkRead':
      // Why the rule first: an event holds only 300 characters, and the kid's words come last.
      return `Kid showed a maths homework photo (job ${e.jobId}): ${e.tasks} exercises${e.unsure ? `, ${e.unsure} unsure` : ''}. Call get_photo_reading and help with the next thinking step only, never a result.${e.ask ? ` The kid is stuck: "${e.ask.length > ASK_IN_EVENT ? e.ask.slice(0, ASK_IN_EVENT - 1) + '…' : e.ask}"` : ''}`;
    case 'HomeworkApproved':
      return `${e.by === 'learner' ? 'The learner' : 'The parents'} asked for similar exercises from homework photo ${e.jobId}. They are being made and wait for approval; the homework itself stays unsolved.`;
    case 'SubjectAdded':
      return `Kid added subject «${e.name}» (${e.subjectId}).`;
    case 'MaterialCorrected':
      return `Kid corrected material ${e.materialId} (job ${e.jobId}): subject ${e.subject ?? 'none'}, topic ${e.topicId ?? 'made on approval'}.`;
    case 'ExercisesRequested':
      return `Kid asked for new exercises for topic ${e.topicId} (job ${e.jobId}).`;
    case 'MaterialApproved':
      return `${e.by === 'learner' ? 'The learner approved' : 'The parents approved'} material "${e.title}" (${e.subject}): ${e.tasks} tasks and ${e.words} words can be practised now.`;
    case 'SourcesFound':
      return e.count
        ? `The ${e.byParents ? 'page the parents suggested' : `web search for subject ${e.subject}${e.topicId ? ', topic ' + e.topicId : ''}`} found ${e.count} source(s). They wait for the parents' approval; do not use them before.`
        : `The ${e.byParents ? 'page the parents suggested gave no usable source' : `web search for subject ${e.subject}${e.topicId ? ', topic ' + e.topicId : ''} found no good source`}. Tell the kid the parents can bring material.`;
    case 'SourceApproved':
      return `${e.by === 'learner' ? 'The learner took over' : 'The parents approved'} the web source "${e.title.slice(0, 60)}" (${e.materialId}, subject ${e.subject}${e.topicId ? ', topic ' + e.topicId : ''}). Its summary is in list_sources; explain and make exercises from it in your own words.`;
    case 'SourceRejected':
      return `The parents said no to a web source for subject ${e.subject}${e.topicId ? ', topic ' + e.topicId : ''}. Do not use it.`;
    case 'MaterialNotForGoal':
      // Why: action first, names cut short, because an event holds only 300 characters.
      return `Ask the kid whether goal ${e.goalId} should practise topic ${e.topicId} ("${e.topicName.slice(0, 40)}") too (update_goal topicIds): material "${e.title.slice(0, 40)}" is for the goal, but its topic is not one of the goal's topics.`;
    case 'RepresentationMismatchReported':
      return `${e.by === 'kid' ? 'Kid' : 'The parents'} said the figure of task ${e.taskId} looks different from school${e.photo ? ' and added a photo' : ''}. Claude revises the representation (job ${e.jobId}); the new version waits for approval.`;
    case 'RepresentationApproved':
      return `A new representation version was approved (job ${e.jobId}: ${e.templates.map((t) => `${t.id} v${t.version}`).join(', ')}); ${e.upgraded} task(s) now use it.`;
    case 'WorksheetMade':
      return `Kid made worksheet ${e.code} (${e.sheetId}) «${e.title}» by hand${e.stepId ? ' for step ' + e.stepId : ''}.`;
    case 'LessonReady':
      return `Lesson «${short(e.title)}» (${e.lessonId}) for topic ${e.topicId} is ready${e.by === 'app' ? ", shown directly by the parents' setting" : ''}. Offer it with show_lesson when the topic is new or a stumbling block stays.`;
    case 'LessonWithdrawn':
      return `The parents withdrew lesson «${short(e.title)}» (${e.lessonId}, topic ${e.topicId}). Do not offer it again.`;
    case 'LessonAnswered':
      return `Kid answered question ${e.block} of lesson ${e.lessonId} ${e.correct ? 'right' : 'wrong'}.`;
    case 'LessonFinished':
      return `Kid finished lesson «${short(e.title)}» (${e.lessonId}, topic ${e.topicId}). Practise the topic next so it sticks.`;
    case 'ReferenceUpdated':
      return `Version ${e.version} of the reference sheet «${short(e.title)}» for topic ${e.topicId} is ready${e.by === 'app' ? ", shown directly by the parents' setting" : ''}. Offer it with open_page reference when the kid wants to look something up or print it.`;
    case 'ReferenceWithdrawn':
      return `The reference sheet «${short(e.title)}» of topic ${e.topicId} was withdrawn. Do not offer it until a new version is ready.`;
    default:
      return undefined;
  }
}

export const APP_ONLY_EVENTS: readonly string[] = ['JobQueued', 'MissionConfirmed'];

export const ibisEventText = (event: DomainEvent): string | null | undefined =>
  APP_ONLY_EVENTS.includes(event.type) ? null : eventText(event);
