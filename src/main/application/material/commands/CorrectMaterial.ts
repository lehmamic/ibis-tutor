// CorrectMaterial.ts – Subject, topic, tags or goal of material are corrected: by the kid while it waits for approval, by the
// parents always (the store checks it). Ibis hears what the kid changed.
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import { materialChange } from "../materialSchemas.ts";
import type { MaterialEntry } from "../../../../shared/views/material.ts";
import type { MaterialCorrected } from "../../../domain/material/events.ts";
import type { MaterialDeps } from "../MaterialDeps.ts";
import { kidId, text } from "../../schemas.ts";

const schema = z.object({ kidId, materialId: text(60), change: materialChange });
type Input = z.output<typeof schema>;

export const CorrectMaterialCommand = defineCommand<MaterialEntry>()("CorrectMaterial", schema, { unitOfWork: false });

export class CorrectMaterialCommandHandler implements RequestHandler<Input, MaterialEntry> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<MaterialEntry> {
    const parents = this.deps.actor.parentsPresent();
    const entry = await this.deps.material.correct(input.kidId, input.materialId, input.change, parents);
    if (!parents) {
      const event: MaterialCorrected = { type: "MaterialCorrected", materialId: entry.id, jobId: entry.jobId, subject: entry.subject, ...(entry.topicId ? { topicId: entry.topicId } : {}) };
      await this.deps.events.write(input.kidId, [event]);
    }
    return entry;
  }
}
