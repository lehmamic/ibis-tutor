import type { GoalContract } from "../../shared/contracts/Goal.ts";
import type { GoalView } from "../../shared/views/GoalView.ts";
import type { Legacy } from "../../shared/types.ts";

export type App = { goal?: GoalContract; view?: GoalView; legacy?: Legacy };
export const load = () => import("../../main/domain/Topic.ts");
