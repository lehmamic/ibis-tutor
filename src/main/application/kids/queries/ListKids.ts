// ListKids.ts – The kids for the start page. The adults' own profile is not a kid (IAppMode.hiddenFromList).
// Answers while the data folder is missing (an empty list).
import { z } from "zod";
import { defineQuery, type RequestHandler } from "../../abstractions/Mediator.ts";
import type { Profile } from "../../../../shared/views/kids.ts";
import type { KidDeps } from "../KidDeps.ts";

const schema = z.object({});
type Input = z.output<typeof schema>;

export const ListKidsQuery = defineQuery<Profile[]>()("ListKids", schema, { folder: "none" });

export class ListKidsQueryHandler implements RequestHandler<Input, Profile[]> {
  private readonly deps: KidDeps;

  constructor(deps: KidDeps) {
    this.deps = deps;
  }

  async handle(_input: Input): Promise<Profile[]> {
    return (await this.deps.kids.list()).filter((k) => !this.deps.mode.hiddenFromList(k.id));
  }
}
