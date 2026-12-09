// SystemClock.ts – The computer's clock and the app's ids.
import { today } from "../../../shared/contracts/dates.ts";
import { newId } from "../events/learning.ts";
import type { IClock } from "../../application/abstractions/IClock.ts";
import type { IIdGenerator } from "../../application/abstractions/IIdGenerator.ts";

export const systemClock: IClock = { today, now: () => new Date().toISOString() };

export const idGenerator: IIdGenerator = { newId };
