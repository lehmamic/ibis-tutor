// GetIbisView.ts – What the Ibis panel shows now.
import { z } from "zod";
import { defineQuery, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { IbisView } from "../../../../shared/views/ibis.ts";
import type { IbisDeps } from "../IbisDeps.ts";
import { kidId } from "../../schemas.ts";

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetIbisViewQuery = defineQuery<IbisView>()("GetIbisView", schema);

export class GetIbisViewQueryHandler implements RequestHandler<Input, IbisView> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<IbisView> {
    return (await this.deps.ibis.host(input.kidId)).view();
  }
}
