// jobChannels.ts – The inbox:decide channel of the window: the parents approve or reject a job. It only sends
// DecideJob; the parents' lock, the checks, the locks and the events are the behaviors' (ADR-002).
import type { Mediator } from "../../application/abstractions/Mediator.ts";
import { DecideJobCommand } from "../../application/jobs/commands/DecideJob.ts";
import type { Register } from "./goalChannels.ts";

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields => (value && typeof value === "object" ? (value as Fields) : {});
// The kid id is checked by the command's schema (ValidationBehavior); here it only gets its type.
const id = (value: unknown) => value as string;

export function registerJobChannels(register: Register, mediator: Mediator, decided: () => void): void {
  register("inbox:decide", async (kidId, jobId, approve, newSubject) => {
    const subject = newSubject === undefined || newSubject === null ? undefined : fields(newSubject);
    await mediator.send(DecideJobCommand, { kidId: id(kidId), jobId: String(jobId), approve: approve === true, newSubject: subject });
    decided(); // e.g. the number next to «Freigaben»
    return true;
  });
}
