// practiceChannels.ts – The practice:* channels of the window for a practice alone. Each one only sends its command:
// the window sends what the kid did (start, an answer, «Weiter», the end), never a result, stars or a level.
import type { Mediator } from "../../application/abstractions/Mediator.ts";
import { FinishPracticeCommand } from "../../application/practice/commands/FinishPractice.ts";
import { NextTaskCommand } from "../../application/practice/commands/NextTask.ts";
import { StartPracticeCommand } from "../../application/practice/commands/StartPractice.ts";
import { SubmitAnswerCommand } from "../../application/practice/commands/SubmitAnswer.ts";
import type { PracticeAnswerView, PracticeEndView } from "../../../shared/views/practice.ts";
import type { Register } from "./goalChannels.ts";

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields => (value && typeof value === "object" ? (value as Fields) : {});
// The kid id is checked by the command's schema (ValidationBehavior); here it only gets its type.
const id = (value: unknown) => value as string;

export function registerPracticeChannels(register: Register, mediator: Mediator): void {
  register("practice:start", (kidId, start) => {
    const { subjectId, mode, stepId, goalId, topicId, wholeSubject } = fields(start);
    return mediator.send(StartPracticeCommand, { kidId: id(kidId), subjectId, mode: mode as "mixed", stepId, goalId, topicId, wholeSubject: wholeSubject === true });
  });
  register("practice:answer", async (kidId, text): Promise<PracticeAnswerView> => {
    const { outcome, view } = await mediator.send(SubmitAnswerCommand, { kidId: id(kidId), kind: "alone", text });
    return { view: view!, ...(outcome.hint && !outcome.counted ? { hint: outcome.hint } : {}), ...(outcome.levelChange ? { levelChange: outcome.levelChange } : {}) };
  });
  register("practice:next", (kidId) => mediator.send(NextTaskCommand, { kidId: id(kidId) }));
  register("practice:finish", async (kidId): Promise<PracticeEndView | null> => {
    const done = await mediator.send(FinishPracticeCommand, { kidId: id(kidId), kind: "alone" });
    return done && { right: done.right, total: done.total, stars: done.stars };
  });
}

// At start: a practice alone that a crash left is saved (what was answered counts, no step is ticked).
export async function recoverPracticeAlone(mediator: Mediator, kidId: string): Promise<boolean> {
  return !!(await mediator.send(FinishPracticeCommand, { kidId, kind: "alone", recovered: true }));
}
