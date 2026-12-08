import type { Ipc } from "../presentation/ipc.ts";
import type { Mediator } from "../application/abstractions/Mediator.ts";

export type Files = { ipc?: Ipc; mediator?: Mediator };
