// talkTools.ts – The tools Claude gets in a talk episode (planning, greeting, questions).
// Claude sees them as mcp__ibis__get_overview, mcp__ibis__say …
// Every tool calls a method of the TalkEpisode or of goals.ts, so changes show up at once.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { toolMaker } from "./toolMaker.ts";
import { addGoal, planGoal, updateStep } from "../goals.ts";
import { findSubject, listDueWords, listTasks } from "./library.ts";
import type { TalkEpisode } from "./talk.ts";

export function registerTalkTools(server: McpServer, talk: TalkEpisode): void {
  const tool = toolMaker(server);

  tool("get_overview", "Everything you need to start: the kid, subjects, learning goals with progress and next steps, today's steps, homework, open worksheets, last sessions, your journal notes from earlier conversations, the page the kid has open, and new events since your last conversation. Call it first.",
    {}, () => talk.overview());

  tool("say", "Show a message from Ibis in the panel. German, Swiss spelling, at most 3 short sentences. options: up to 4 short answers the kid can click (the click comes back as a [kid] message).",
    { text: z.string(), options: z.array(z.string()).optional() }, (a) => talk.say(a.text, a.options));

  tool("note", "Write 2–3 lines into your journal: what happened, what was decided, what to do next time. The next conversation reads it. Call it when the app asks you to.",
    { text: z.string() }, (a) => talk.note(a.text));

  tool("open_page", "Open a page of the app for the kid. focus: the id of a plan step or worksheet to highlight.",
    { page: z.string(), focus: z.string().optional() }, (a) => talk.openPage(a.page, a.focus));

  const id = talk.kidId;
  const stepKind = z.enum(["practice", "flashcards", "worksheet", "practiceTest", "review", "homework"]);

  tool("add_goal", "Add a learning goal: an exam (kind exam, needs date YYYY-MM-DD) or a topic to learn (kind topic, date optional). It gets a first plan by the fixed rule; change it with plan_goal.",
    { title: z.string(), subject: z.string(), kind: z.enum(["exam", "topic"]), date: z.string().optional(), topics: z.array(z.string()).optional() },
    (a) => addGoal(id, a, "ibis"));

  tool("plan_goal", "Write the plan of one goal from today on: it replaces the goal's open steps (done steps stay). The app checks the rules: no past dates, nothing on free days or on/after the exam, at most maxMinutes per day over all goals, 5–60 minutes per step. kind: practice (with Ibis), flashcards, worksheet (on paper), practiceTest, review, homework.",
    { goalId: z.string(), steps: z.array(z.object({ date: z.string(), minutes: z.number(), kind: stepKind, title: z.string(), focus: z.array(z.string()).optional() })).max(30) },
    (a) => planGoal(id, a.goalId, a.steps));

  tool("update_step", "Change one plan step: tick it off (done), skip it, open it again, move it to another date, or set the medium of a practice test (paper or screen).",
    { stepId: z.string(), status: z.enum(["open", "done", "skipped"]).optional(), date: z.string().optional(), medium: z.enum(["paper", "screen"]).optional() },
    (a) => updateStep(id, a.stepId, a, "ibis"));

  tool("list_tasks", "Approved tasks of a subject: id, topic, level, kind, question, and how often they were answered right or wrong lately.",
    { subjectId: z.string(), topic: z.string().optional(), level: z.number().int().min(1).max(5).optional(), limit: z.number().int().min(1).max(60).optional() },
    async (a) => listTasks(id, await findSubject(id, a.subjectId), a));

  tool("list_due_words", "Flashcard words of a subject that are due today (spaced repetition).",
    { subjectId: z.string(), limit: z.number().int().min(1).max(30).optional() }, async (a) => listDueWords(id, (await findSubject(id, a.subjectId)).id, a.limit));

  tool("start_practice", "Start a practice session with Ibis. Give the stepId of a plan step (best), or a subjectId. mode test: a practice test on screen (no hints, solutions at the end). The panel then belongs to the practice; you hear back when it is finished.",
    { stepId: z.string().optional(), subjectId: z.string().optional(), mode: z.enum(["learn", "test"]).optional() }, (a) => talk.startPractice(a));
}
