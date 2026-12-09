// plan.ts – Plan step kinds both sides treat alike.
import type { StepKind } from "../views/goals.ts";

// The steps the kid can also do alone in the app (a practice round or the flashcards); doing them alone ticks
// them off. A practice test needs Ibis or paper, a worksheet paper, homework is just ticked off.
export const ALONE_KINDS: StepKind[] = ["practice", "review", "flashcards"];
