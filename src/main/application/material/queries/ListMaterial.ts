// ListMaterial.ts – Every material of a kid with what its job knows (subject, topic, status).
import { z } from "zod";
import { defineQuery, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { MaterialEntry } from "../../../../shared/views/material.ts";
import type { MaterialDeps } from "../MaterialDeps.ts";
import { kidId } from "../../schemas.ts";

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const ListMaterialQuery = defineQuery<MaterialEntry[]>()("ListMaterial", schema);

export class ListMaterialQueryHandler implements RequestHandler<Input, MaterialEntry[]> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  handle(input: Input): Promise<MaterialEntry[]> {
    return this.deps.material.list(input.kidId);
  }
}
