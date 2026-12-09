// AddSubject.ts – The kid adds a subject on the Fächer page (a name that is there already is an error the kid sees).
// The subject store keeps the content lock of its own; Ibis hears about the new subject.
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { Subject } from "../../../../shared/views/kids.ts";
import type { SubjectAdded } from "../../../domain/subjects/events.ts";
import type { MaterialDeps } from "../../material/MaterialDeps.ts";
import { kidId, text } from "../../schemas.ts";

const schema = z.object({ kidId, name: text(30), book: text(60), color: text(7) });
type Input = z.output<typeof schema>;

export const AddSubjectCommand = defineCommand<Subject>()("AddSubject", schema, { unitOfWork: false });

export class AddSubjectCommandHandler implements RequestHandler<Input, Subject> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<Subject> {
    const subject = await this.deps.subjects.add(input.kidId, { name: input.name, book: input.book, color: input.color });
    const event: SubjectAdded = { type: "SubjectAdded", subjectId: subject.id, name: subject.name };
    await this.deps.events.write(input.kidId, [event]);
    return subject;
  }
}
