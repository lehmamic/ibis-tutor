// talkTools.ts – The tools Claude gets in a talk episode (planning, greeting, questions).
// Claude sees them as mcp__ibis__get_overview, mcp__ibis__say …
// Every tool calls a method of the TalkEpisode or of goals.ts, so changes show up at once.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { toolMaker } from "./toolMaker.ts";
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

  tool("start_practice", "Start a practice session with Ibis. Give the stepId of a plan step (best), or a subjectId. mode test: a practice test on screen (no hints, solutions at the end). The panel then belongs to the practice; you hear back when it is finished.",
    { stepId: z.string().optional(), subjectId: z.string().optional(), mode: z.enum(["learn", "test"]).optional() }, (a) => talk.startPractice(a));
}
