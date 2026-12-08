import { z } from "zod";
import { defineQuery, type RequestHandler } from "../../../../../../../../src/main/application/abstractions/Mediator.ts";
import { formatName } from "./formatName.ts";

export type GoalListResponse = { names: string[] };
export const GoalListQuery = defineQuery<GoalListResponse>()("GoalList", z.object({ kidId: z.string() }));

export const GoalListQueryHandler: RequestHandler<{ kidId: string }, GoalListResponse> = {
  handle: async () => ({ names: [formatName("Test")] }),
};
