// talkTools.ts – The tools Claude gets in a talk episode (planning, greeting, questions).
// Claude sees them as mcp__ibis__get_overview, mcp__ibis__say …
// Every tool only sends its request; the handler finds the talk by the token the tool came with.

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AddGoalCommand } from '../../application/goals/commands/AddGoal.ts';
import { PlanGoalCommand } from '../../application/goals/commands/PlanGoal.ts';
import { RemoveGoalCommand } from '../../application/goals/commands/RemoveGoal.ts';
import { UpdateGoalCommand } from '../../application/goals/commands/UpdateGoal.ts';
import { UpdatePlanStepCommand } from '../../application/goals/commands/UpdatePlanStep.ts';
import { AskDaysCommand } from '../../application/ibis/commands/AskDays.ts';
import { AskTopicsCommand } from '../../application/ibis/commands/AskTopics.ts';
import { CreateIbisWorksheetCommand } from '../../application/ibis/commands/CreateIbisWorksheet.ts';
import { OpenPageCommand } from '../../application/ibis/commands/OpenPage.ts';
import { StartPracticeFromTalkCommand } from '../../application/ibis/commands/StartPracticeFromTalk.ts';
import { TalkSayCommand } from '../../application/ibis/commands/TalkSay.ts';
import { WriteNoteCommand } from '../../application/ibis/commands/WriteNote.ts';
import { GetTalkOverviewQuery } from '../../application/ibis/queries/GetTalkOverview.ts';
import { ListDueWordsQuery } from '../../application/ibis/queries/ListDueWords.ts';
import { ListIbisWorksheetsQuery } from '../../application/ibis/queries/ListIbisWorksheets.ts';
import { ListTasksQuery } from '../../application/ibis/queries/ListTasks.ts';
import { AddMaterialTextCommand } from '../../application/material/commands/AddMaterialText.ts';
import { ClarifyWorksheetItemCommand } from '../../application/worksheets/commands/ClarifyWorksheetItem.ts';
import { toolMaker, type ToolSession } from './toolMaker.ts';

export function registerTalkTools(server: McpServer, session: ToolSession, ibis: Mediator): void {
  const tool = toolMaker(server);
  const id = session.kidId;
  const own = { kidId: id, token: session.token };

  tool(
    'get_overview',
    "Everything you need to start: the kid, subjects with their topics (ids for start_practice), learning goals with progress and next steps, today's steps, homework, open worksheets, last sessions, your journal notes from earlier conversations, the page the kid has open, and new events since your last conversation. Call it first.",
    {},
    () => ibis.send(GetTalkOverviewQuery, { ...own, args: {} }),
  );

  tool(
    'say',
    'Show a message from Ibis in the panel. German, Swiss spelling, at most 3 short sentences. options: up to 4 short answers the kid can click (the click comes back as a [kid] message).',
    { text: z.string(), options: z.array(z.string()).optional() },
    (a) => ibis.send(TalkSayCommand, { ...own, args: a }),
  );

  tool(
    'note',
    'Write 2–3 lines into your journal: what happened, what was decided, what to do next time. The next conversation reads it. Call it when the app asks you to.',
    { text: z.string() },
    (a) => ibis.send(WriteNoteCommand, { ...own, args: a }),
  );

  tool(
    'open_page',
    'Open a page of the app for the kid. focus: the id of a plan step or worksheet to highlight.',
    { page: z.string(), focus: z.string().optional() },
    (a) => ibis.send(OpenPageCommand, { ...own, args: a }),
  );

  const stepKind = z.enum(['practice', 'flashcards', 'worksheet', 'practiceTest', 'review', 'homework']);

  tool(
    'add_goal',
    'Add a learning goal: an exam (kind exam, needs date YYYY-MM-DD) or a topic to learn (kind topic, date optional). topicIds: the topics of the subject it is about (ids from get_overview); practice and worksheets for it stay inside them. topics: what comes in it, one line each. It gets a first plan by the fixed rule; change it with plan_goal.',
    {
      title: z.string(),
      subject: z.string(),
      kind: z.enum(['exam', 'topic']),
      date: z.string().optional(),
      topics: z.array(z.string()).optional(),
      topicIds: z.array(z.string()).max(10).optional(),
    },
    (a) => ibis.send(AddGoalCommand, { ...a, kidId: id }),
  );

  tool(
    'ask_days',
    'Planning together, step 1: show the kid a small form with the days until the exam (or until `to`), where it picks how many minutes it has each day (0 = no time). Its answer is saved and comes back as a [kid] (form) message. Free week days are shown as free.',
    { text: z.string(), goalId: z.string().optional(), to: z.string().optional() },
    (a) => ibis.send(AskDaysCommand, { ...own, args: a }),
  );

  tool(
    'ask_topics',
    'Planning together, step 2: show the topics of a goal with the buttons «kann ich», «unsicher», «neu». The answer is saved (topicLevels) and comes back as a [kid] (form) message.',
    { text: z.string(), goalId: z.string() },
    (a) => ibis.send(AskTopicsCommand, { ...own, args: a }),
  );

  tool(
    'update_goal',
    'Change a goal when the kid tells you (exam moved, other topics, new title). topicIds replaces the topics it is about. For an exam the appointment moves along; open steps on or after a new exam date are removed, so call plan_goal afterwards.',
    {
      goalId: z.string(),
      title: z.string().optional(),
      date: z.string().optional(),
      topics: z.array(z.string()).optional(),
      topicIds: z.array(z.string()).max(10).optional(),
    },
    (a) => ibis.send(UpdateGoalCommand, { ...a, kidId: id }),
  );

  tool(
    'drop_goal',
    'Delete a goal (e.g. the exam was cancelled). Only when the kid clearly wants it. Its open steps go away.',
    { goalId: z.string() },
    async (a) => {
      await ibis.send(RemoveGoalCommand, { kidId: id, goalId: a.goalId });
      return 'Deleted.';
    },
  );

  tool(
    'plan_goal',
    "Write the plan of one goal from today on: it replaces the goal's open steps (done steps stay). The app checks the rules: no past dates, nothing on free days or on/after the exam, at most maxMinutes per day over all goals, 5–60 minutes per step. kind: practice (with Ibis), flashcards, worksheet (on paper), practiceTest, review, homework. topicId: the topic a step practises, one of the goal's topicIds (add a topic to the goal with update_goal first); practice and sheets of the step use only its tasks and words. Leave it out for a step mixed over all the goal's topics (the whole subject when the goal has none).",
    {
      goalId: z.string(),
      steps: z
        .array(
          z.object({
            date: z.string(),
            minutes: z.number(),
            kind: stepKind,
            title: z.string(),
            focus: z.array(z.string()).optional(),
            topicId: z.string().optional(),
          }),
        )
        .max(30),
    },
    (a) => ibis.send(PlanGoalCommand, { kidId: id, goalId: a.goalId, steps: a.steps }),
  );

  tool(
    'update_step',
    'Change one plan step: tick it off (done), skip it, open it again, move it to another date, or set the medium of a practice test (paper or screen).',
    {
      stepId: z.string(),
      status: z.enum(['open', 'done', 'skipped']).optional(),
      date: z.string().optional(),
      medium: z.enum(['paper', 'screen']).optional(),
    },
    (a) => ibis.send(UpdatePlanStepCommand, { ...a, kidId: id }),
  );

  // The scope asked for: a step's (its topic, else its goal's topics), or one topic, else the whole subject.
  tool(
    'list_tasks',
    "Approved tasks of a subject: id, topicId, topic (a short tag), level, kind, question, and how often they were answered right or wrong lately. stepId: only what that plan step practises (its topic, else its goal's topics) – use it for a sheet of a step. topicId: only the tasks of that topic.",
    {
      subjectId: z.string(),
      stepId: z.string().optional(),
      topicId: z.string().optional(),
      topic: z.string().optional(),
      level: z.number().int().min(1).max(5).optional(),
      limit: z.number().int().min(1).max(60).optional(),
    },
    (a) =>
      ibis.send(ListTasksQuery, {
        kidId: id,
        subjectId: a.subjectId,
        filter: a,
        ...(a.stepId ? { stepId: a.stepId } : a.topicId ? { topicId: a.topicId } : {}),
      }),
  );

  tool(
    'list_due_words',
    'Flashcard words of a subject that are due today (spaced repetition). stepId or topicId: only the words of what that step practises, or of that topic.',
    {
      subjectId: z.string(),
      stepId: z.string().optional(),
      topicId: z.string().optional(),
      limit: z.number().int().min(1).max(30).optional(),
    },
    (a) =>
      ibis.send(ListDueWordsQuery, {
        kidId: id,
        subjectId: a.subjectId,
        limit: a.limit,
        ...(a.stepId ? { stepId: a.stepId } : a.topicId ? { topicId: a.topicId } : {}),
      }),
  );

  const part = z.union([z.string(), z.object({ big: z.string(), lang: z.string().optional() })]);
  tool(
    'create_worksheet',
    "Make a worksheet to print, for any plan step (stepId: practice, review, worksheet or practice test), or a free one for a goal (goalId, subject) or a subject. What it may hold: a step's sheet only tasks of what the step practises (its topic, else its goal's topics; list_tasks with stepId), a goal's free sheet only tasks of the goal's topics; a goal without topics, the whole subject. topicId: the topic a free sheet is about (else the one all its tasks come from). focus: short words printed on the sheet. A free sheet ticks off the next open step whose scope holds all its tasks, when it comes back checked. Too few tasks in the scope: make variants of its tasks, or tell the kid (new material, or new exercises on the topic page); only if the kid wants the whole subject instead, set wholeSubject true. taskIds: 4–20 approved tasks (list_tasks); variants: tasks you made from an approved task (same kind and topic, solve and check them first). test: a practice test sheet (no hints, with a time goal). The PDF opens for the kid; the sheet has a code the kid gives back with a photo.",
    {
      stepId: z.string().optional(),
      subject: z.string().optional(),
      goalId: z.string().optional(),
      topicId: z.string().optional(),
      wholeSubject: z.boolean().optional(),
      focus: z.array(z.string()).max(10).optional(),
      title: z.string().optional(),
      test: z.boolean().optional(),
      minutes: z.number().optional(),
      taskIds: z.array(z.string()).max(20),
      variants: z
        .array(
          z.object({
            baseTaskId: z.string(),
            question: z.array(part).min(1).max(6),
            choices: z.array(z.string()).max(5).optional(),
            solutions: z.array(z.string()).min(1).max(6),
            hint: z.string(),
            explain: z.string(),
            level: z.number().int().min(1).max(5).optional(),
          }),
        )
        .max(20)
        .optional(),
    },
    (a) => ibis.send(CreateIbisWorksheetCommand, { ...own, args: a }),
  );

  tool(
    'list_worksheets',
    'The last worksheets: id, code, title, status (created, returned, checked), step, goal, focus.',
    {},
    () => ibis.send(ListIbisWorksheetsQuery, { ...own, args: {} }),
  );

  tool(
    'resolve_unsure',
    'After a worksheet check with unsure items: you asked the kid what was written at task n, and you know whether it is right. Then this item counts.',
    { worksheetId: z.string(), n: z.number().int().min(1), correct: z.boolean() },
    (a) => ibis.send(ClarifyWorksheetItemCommand, { kidId: id, ...a }),
  );

  tool(
    'add_material_text',
    'The kid typed topics or examples to learn (e.g. «Dezimalzahlen, Stellenwerte, 3.456 = …»). Claude reads it in the background and makes exercises; the parents approve them. 10–4000 characters.',
    { text: z.string() },
    async (a) => {
      await ibis.send(AddMaterialTextCommand, { kidId: id, text: a.text });
      return 'Sent. You will hear when it is read; then the parents must approve it.';
    },
  );

  tool(
    'start_practice',
    "Start a practice session with Ibis. Give the stepId of a plan step (best: it practises the step's topic, else its goal's topics), or a goalId (the goal's topics mixed, the whole subject when it has none), or a topicId (only that topic), or a subjectId. When the step's topics have nothing to practise yet, the start fails: tell the kid; only if the kid wants to practise the whole subject instead, start again with wholeSubject true. mode test: a practice test on screen (no hints, solutions at the end). The panel then belongs to the practice; you hear back when it is finished.",
    {
      stepId: z.string().optional(),
      goalId: z.string().optional(),
      topicId: z.string().optional(),
      subjectId: z.string().optional(),
      mode: z.enum(['learn', 'test']).optional(),
      wholeSubject: z.boolean().optional(),
    },
    (a) => ibis.send(StartPracticeFromTalkCommand, { ...own, args: a }),
  );
}
