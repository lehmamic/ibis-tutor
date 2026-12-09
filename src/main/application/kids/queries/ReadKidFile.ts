// ReadKidFile.ts – The window reads one of a kid's files (only those in KidFiles). It never writes them: every change goes
// through a command that reads the file fresh under its lock.
import { z } from "zod";
import { defineQuery, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { KidFileName, KidFiles } from "../../../../shared/contracts/kidFiles.ts";
import type { KidDeps } from "../KidDeps.ts";
import { kidId } from "../../schemas.ts";

const FILES = ["profile.json", "subjects.json", "appointments.json", "flashcards.json", "words.json", "tasks.json", "goals.json", "plan.json", "material.json", "days.json", "topics.json"] as const satisfies readonly KidFileName[];

const schema = z.object({ kidId, name: z.enum(FILES), fallback: z.unknown() });
type Input = z.output<typeof schema>;

export const ReadKidFileQuery = defineQuery<unknown>()("ReadKidFile", schema);

export class ReadKidFileQueryHandler implements RequestHandler<Input, unknown> {
  private readonly deps: KidDeps;

  constructor(deps: KidDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<unknown> {
    return this.deps.kids.read(input.kidId, input.name, input.fallback as KidFiles[KidFileName]);
  }
}
