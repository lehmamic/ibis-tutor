// talkTools.ts – The tools Claude gets in a talk episode (planning, greeting, questions).
// Claude sees them as mcp__ibis__get_overview, mcp__ibis__say …
// Every tool calls a method of the TalkEpisode or of goals.ts, so changes show up at once.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { toolMaker } from "./toolMaker.ts";
import { addGoal, dropGoal, planGoal, updateGoal, updateStep } from "../goals.ts";
import { checkTopicFor, findSubject, listDueWords, listTasks } from "./library.ts";
import { clarifyItem } from "../worksheetCheck.ts";
import { addMaterialText } from "../jobs.ts";
import type { TalkEpisode } from "./talk.ts";

export function registerTalkTools(server: McpServer, talk: TalkEpisode): void {
  const tool = toolMaker(server);

  tool("get_overview", "Everything you need to start: the kid, subjects with their topics (ids for start_practice), learning goals with progress and next steps, today's steps, homework, open worksheets, last sessions, your journal notes from earlier conversations, the page the kid has open, and new events since your last conversation. Call it first.",
    {}, () => talk.overview());

  tool("say", "Show a message from Ibis in the panel. German, Swiss spelling, at most 3 short sentences. options: up to 4 short answers the kid can click (the click comes back as a [kid] message).",
    { text: z.string(), options: z.array(z.string()).optional() }, (a) => talk.say(a.text, a.options));

  tool("note", "Write 2–3 lines into your journal: what happened, what was decided, what to do next time. The next conversation reads it. Call it when the app asks you to.",
    { text: z.string() }, (a) => talk.note(a.text));

  tool("open_page", "Open a page of the app for the kid. focus: the id of a plan step or worksheet to highlight.",
    { page: z.string(), focus: z.string().optional() }, (a) => talk.openPage(a.page, a.focus));

  const id = talk.kidId;
  const stepKind = z.enum(["practice", "flashcards", "worksheet", "practiceTest", "review", "homework"]);

  tool("add_goal", "Add a learning goal: an exam (kind exam, needs date YYYY-MM-DD) or a topic to learn (kind topic, date optional). topicIds: the topics of the subject it is about (ids from get_overview); practice and worksheets for it stay inside them. topics: what comes in it, one line each. It gets a first plan by the fixed rule; change it with plan_goal.",
    { title: z.string(), subject: z.string(), kind: z.enum(["exam", "topic"]), date: z.string().optional(), topics: z.array(z.string()).optional(), topicIds: z.array(z.string()).max(10).optional() },
    (a) => addGoal(id, a, "ibis"));

  tool("ask_days", "Planning together, step 1: show the kid a small form with the days until the exam (or until `to`), where it picks how many minutes it has each day (0 = no time). Its answer is saved and comes back as a [kid] (form) message. Free week days are shown as free.",
    { text: z.string(), goalId: z.string().optional(), to: z.string().optional() }, (a) => talk.askDays(a));

  tool("ask_topics", "Planning together, step 2: show the topics of a goal with the buttons «kann ich», «unsicher», «neu». The answer is saved (topicLevels) and comes back as a [kid] (form) message.",
    { text: z.string(), goalId: z.string() }, (a) => talk.askTopics(a));

  tool("update_goal", "Change a goal when the kid tells you (exam moved, other topics, new title). topicIds replaces the topics it is about. For an exam the appointment moves along; open steps on or after a new exam date are removed, so call plan_goal afterwards.",
    { goalId: z.string(), title: z.string().optional(), date: z.string().optional(), topics: z.array(z.string()).optional(), topicIds: z.array(z.string()).max(10).optional() },
    (a) => updateGoal(id, a.goalId, a, "ibis"));

  tool("drop_goal", "Delete a goal (e.g. the exam was cancelled). Only when the kid clearly wants it. Its open steps go away.",
    { goalId: z.string() }, async (a) => { await dropGoal(id, a.goalId, "ibis"); return "Deleted."; });

  tool("plan_goal", "Write the plan of one goal from today on: it replaces the goal's open steps (done steps stay). The app checks the rules: no past dates, nothing on free days or on/after the exam, at most maxMinutes per day over all goals, 5–60 minutes per step. kind: practice (with Ibis), flashcards, worksheet (on paper), practiceTest, review, homework. topicId: the topic a step practises, one of the goal's topicIds (add a topic to the goal with update_goal first); practice and sheets of the step use only its tasks and words. Leave it out for a step mixed over all the goal's topics (the whole subject when the goal has none).",
    { goalId: z.string(), steps: z.array(z.object({ date: z.string(), minutes: z.number(), kind: stepKind, title: z.string(), focus: z.array(z.string()).optional(), topicId: z.string().optional() })).max(30) },
    (a) => planGoal(id, a.goalId, a.steps));

  tool("update_step", "Change one plan step: tick it off (done), skip it, open it again, move it to another date, or set the medium of a practice test (paper or screen).",
    { stepId: z.string(), status: z.enum(["open", "done", "skipped"]).optional(), date: z.string().optional(), medium: z.enum(["paper", "screen"]).optional() },
    (a) => updateStep(id, a.stepId, a, "ibis"));

  tool("list_tasks", "Approved tasks of a subject: id, topic, level, kind, question, and how often they were answered right or wrong lately. topicId: only the tasks of that topic (for a sheet of a step on a topic).",
    { subjectId: z.string(), topicId: z.string().optional(), topic: z.string().optional(), level: z.number().int().min(1).max(5).optional(), limit: z.number().int().min(1).max(60).optional() },
    async (a) => {
      const subject = await findSubject(id, a.subjectId);
      return listTasks(id, subject, a, a.topicId ? [await checkTopicFor(id, subject, a.topicId)] : undefined);
    });

  tool("list_due_words", "Flashcard words of a subject that are due today (spaced repetition).",
    { subjectId: z.string(), limit: z.number().int().min(1).max(30).optional() }, async (a) => listDueWords(id, (await findSubject(id, a.subjectId)).id, a.limit));

  const part = z.union([z.string(), z.object({ big: z.string(), lang: z.string().optional() })]);
  tool("create_worksheet", "Make a worksheet to print, for any plan step (stepId: practice, review, worksheet or practice test), or a free one for a goal (goalId, subject) with focus = the topics on it (none = mixed). topicId: the topic (from get_overview) a free sheet is about; without it, a sheet whose tasks all come from one topic is of that topic. A sheet for a step or a goal uses only the tasks of what it practises (the step's topic, else the goal's topics) and takes that topic when it is one (leave topicId out). A step on a topic is only ticked off by a sheet of that topic. A free sheet ticks off the next open step with the same topic when it comes back checked. taskIds: 4–20 approved tasks (list_tasks); variants: tasks you made from an approved task (same kind and topic, solve and check them first). test: a practice test sheet (no hints, with a time goal). The PDF opens for the kid; the sheet has a code the kid gives back with a photo.",
    {
      stepId: z.string().optional(), subject: z.string().optional(), goalId: z.string().optional(), topicId: z.string().optional(), focus: z.array(z.string()).max(10).optional(), title: z.string().optional(), test: z.boolean().optional(), minutes: z.number().optional(),
      taskIds: z.array(z.string()).max(20),
      variants: z.array(z.object({ baseTaskId: z.string(), question: z.array(part).min(1).max(6), choices: z.array(z.string()).max(5).optional(), solutions: z.array(z.string()).min(1).max(6), hint: z.string(), explain: z.string(), level: z.number().int().min(1).max(5).optional() })).max(20).optional(),
    }, (a) => talk.createWorksheet(a));

  tool("list_worksheets", "The last worksheets: id, code, title, status (created, returned, checked), step, goal, focus.", {}, () => talk.worksheets());

  tool("resolve_unsure", "After a worksheet check with unsure items: you asked the kid what was written at task n, and you know whether it is right. Then this item counts.",
    { worksheetId: z.string(), n: z.number().int().min(1), correct: z.boolean() }, (a) => clarifyItem(id, a.worksheetId, a.n, a.correct));

  tool("add_material_text", "The kid typed topics or examples to learn (e.g. «Dezimalzahlen, Stellenwerte, 3.456 = …»). Claude reads it in the background and makes exercises; the parents approve them. 10–4000 characters.",
    { text: z.string() }, async (a) => { await addMaterialText(id, a.text, talk.newsHook()); return "Sent. You will hear when it is read; then the parents must approve it."; });

  tool("start_practice", "Start a practice session with Ibis. Give the stepId of a plan step (best), or a topicId (only the tasks and words of that topic), or a subjectId. mode test: a practice test on screen (no hints, solutions at the end). The panel then belongs to the practice; you hear back when it is finished.",
    { stepId: z.string().optional(), topicId: z.string().optional(), subjectId: z.string().optional(), mode: z.enum(["learn", "test"]).optional() }, (a) => talk.startPractice(a));
}
