// tools.ts – The tools Claude gets in a practice session (MCP server "ibis").
//
// MCP (Model Context Protocol) is how Claude Code uses tools of other programs. Each tool has
// a name, a description for Claude and the shape of its input (written with zod).
// Every tool calls a method of the TutorSession, so what Claude does shows up on the screen at once.
// Claude sees the tools as mcp__ibis__show_task, mcp__ibis__say …

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { TutorSession } from "./session.ts";

const part = z.union([z.string(), z.object({ big: z.string(), lang: z.string().optional() })]);

export function registerTools(server: McpServer, session: TutorSession): void {
  // Same helper as in Magpie: an error becomes a tool error Claude can read, never a crash.
  const tool = <S extends z.ZodRawShape>(name: string, description: string, shape: S, run: (a: z.infer<z.ZodObject<S>>) => Promise<unknown> | unknown) => {
    server.registerTool(name, { description, inputSchema: shape }, (async (args: z.infer<z.ZodObject<S>>) => {
      try {
        const out = await run(args);
        return { content: [{ type: "text", text: typeof out === "string" ? out : JSON.stringify(out) }] };
      } catch (e) {
        return { isError: true, content: [{ type: "text", text: (e as Error).message }] };
      }
    }) as never);
  };

  tool("get_learner", "The kid's profile, subjects (level, stumbling blocks, number of tasks and words, due words), exams in the next 4 weeks and the last sessions. Call it first.",
    {}, () => session.learner());

  tool("choose_subject", "Pick the subject of this session. Only needed when no subject was given at the start. Use an id from get_learner.",
    { subjectId: z.string() }, (a) => session.chooseSubject(a.subjectId));

  tool("list_tasks", "Approved tasks of the subject: id, topic, level (1–5), kind, question, and how often they were answered right or wrong in the last sessions.",
    { topic: z.string().optional(), level: z.number().int().min(1).max(5).optional(), limit: z.number().int().min(1).max(60).optional() },
    (a) => session.listTasks(a));

  tool("list_due_words", "Flashcard words of the subject that are due today (spaced repetition), lowest box first. `box` is null for new words.",
    { limit: z.number().int().min(1).max(30).optional() }, (a) => session.dueWords(a.limit));

  tool("show_task", "Put one approved task (taskId) or one flashcard (wordId) on the kid's screen. It replaces the task shown before. Returns the solution for you: never tell it to the kid before the task is over.",
    { taskId: z.string().optional(), wordId: z.string().optional() },
    (a) => {
      if (!!a.taskId === !!a.wordId) throw new Error("Give either taskId or wordId.");
      return session.showTask(a);
    });

  tool("show_variant", "Put a variant of an approved task on the screen: same kind and topic, new numbers or a new sentence, no picture. Solve and check it yourself first. For kind choice, solutions[0] must be one of the choices. question is a list of parts: text, or {big} for the important part.",
    {
      baseTaskId: z.string(), question: z.array(part).min(1).max(6), choices: z.array(z.string()).max(5).optional(),
      solutions: z.array(z.string()).min(1).max(6), hint: z.string(), explain: z.string(), level: z.number().int().min(1).max(5).optional(),
    }, (a) => session.showVariant(a));

  tool("say", "Show a message from Ibis in the speech bubble. German, Swiss spelling, at most 3 short sentences. This is the only way to talk to the kid.",
    { text: z.string() }, (a) => session.say(a.text));

  tool("show_solution", "Show the solution and the explanation of the task on the screen. The task is over then.",
    {}, () => session.showSolution());

  tool("finish_session", "End the session: saves stars and results and shows the end screen. summary: 2–3 sentences for the parents. level: the subject's new level, if it should change (at most one step).",
    { summary: z.string(), level: z.number().int().min(1).max(5).optional() }, (a) => session.finish(a));
}
