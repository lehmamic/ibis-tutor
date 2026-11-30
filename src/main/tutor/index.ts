// tutor/index.ts – Practice with Ibis: Claude leads the whole session.
//
//   user interface ──(window.ibis.tutorAct)──▶ TutorSession ──(message)──▶ Claude Code
//         ▲                                        ▲                          │
//         └──────────(view after every change)─────┴────(MCP tools, HTTP)─────┘
//
// One session per kid at a time. Claude stays open for the whole session ("stream-json"),
// gets the skill ibis:practice-session and only the ibis tools plus Skill and Read.

import { kidFolder, readKidFile } from "../storage.ts";
import { startConversation } from "../claude.ts";
import { TutorServer } from "./server.ts";
import { TutorSession } from "./session.ts";
import type { TutorView } from "../../shared/types.ts";

const INSTRUCTIONS = [
  "You are Ibis, the friendly learning bird of the app Ibis Studio. You lead a kid (Swiss primary school) through one practice session.",
  "The kid only sees what you send with the ibis tools (say, show_task, show_variant, show_solution, finish_session). Text you write without a tool is never shown.",
  "Everything the kid reads is German with Swiss spelling (ss, never ß), short and kind.",
  "Never reveal the solution of an open task. Only use approved tasks and words, or variants of approved tasks. Never ask for private details.",
  "Messages starting with [app] come from the app, messages starting with [kid] were typed by the kid.",
  "At the start, load the skill ibis:practice-session and follow it.",
].join(" ");

const server = new TutorServer();
const active = new Map<string, TutorSession>(); // kid id → session

export async function startTutor(kidId: string, subjectId: string | null, push: (view: TutorView) => void): Promise<TutorView> {
  stopTutor(kidId);
  await server.start();
  const subjects = await readKidFile(kidId, "subjects.json", []);
  const subject = subjectId ? subjects.find((s) => s.id === subjectId) : undefined;
  if (subjectId && !subject) throw new Error("Fach nicht gefunden");
  const session = new TutorSession(kidId, subject?.id ?? null, push);
  server.add(session);
  active.set(kidId, session);
  const conversation = startConversation({
    instructions: INSTRUCTIONS,
    folder: kidFolder(kidId),
    tools: ["Skill", "Read"],
    allowed: ["mcp__ibis", "Skill"],
    mcpConfig: server.mcpConfig(session),
    model: process.env.IBIS_TUTOR_MODEL || "sonnet",
    onTurnEnd: (ok, error) => session.turnEnded(ok, error),
    onExit: (error) => { session.exited(error); server.remove(session); },
  });
  session.connect(conversation);
  session.tell(subject
    ? `[app] A new practice session starts. Subject: ${subject.name} (id ${subject.id}). Load the skill ibis:practice-session and begin.`
    : "[app] A new practice session starts. The kid did not choose a subject: pick one with choose_subject. Load the skill ibis:practice-session and begin.");
  return session.view();
}

export function tutorSession(kidId: string): TutorSession | undefined { return active.get(kidId); }

export function stopTutor(kidId: string): void {
  const s = active.get(kidId);
  if (!s) return;
  s.close();
  server.remove(s);
  active.delete(kidId);
}

export function stopAll(): void {
  for (const id of [...active.keys()]) stopTutor(id);
  server.stop();
}
