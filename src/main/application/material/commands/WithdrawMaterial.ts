// WithdrawMaterial.ts – The parents take material back: its tasks and words go, its job is rejected.
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { MaterialDeps } from "../MaterialDeps.ts";
import { kidId, text } from "../../schemas.ts";

const schema = z.object({ kidId, materialId: text(60) });
type Input = z.output<typeof schema>;

export const WithdrawMaterialCommand = defineCommand<true>()("WithdrawMaterial", schema, { access: "parents", unitOfWork: false });

export class WithdrawMaterialCommandHandler implements RequestHandler<Input, true> {
  private readonly deps: MaterialDeps;

  constructor(deps: MaterialDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<true> {
    await this.deps.material.withdraw(input.kidId, input.materialId);
    return true;
  }
}
