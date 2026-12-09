// index.ts – The behaviors in the order of ADR-002. The composition root builds the mediator with this chain.
import type { IAccessContext } from "../abstractions/IAccessContext.ts";
import type { ICurrentActor } from "../abstractions/ICurrentActor.ts";
import type { IDataFolder } from "../abstractions/IDataFolder.ts";
import type { IDomainEventHandler } from "../abstractions/IDomainEventHandler.ts";
import type { IEventLog } from "../abstractions/IEventLog.ts";
import type { ILockManager } from "../abstractions/ILockManager.ts";
import type { ILogger } from "../abstractions/ILogger.ts";
import type { IUnitOfWorkParticipant } from "../abstractions/IUnitOfWork.ts";
import { AuthorizationBehavior } from "./AuthorizationBehavior.ts";
import type { Behavior } from "./Behavior.ts";
import { DataFolderBehavior } from "./DataFolderBehavior.ts";
import { RequestLoggingBehavior } from "./RequestLoggingBehavior.ts";
import { UnitOfWorkBehavior } from "./UnitOfWorkBehavior.ts";
import { ValidationBehavior } from "./ValidationBehavior.ts";

export type BehaviorDeps = {
  logger: ILogger;
  actor: ICurrentActor;
  folder: IDataFolder;
  locks: ILockManager;
  participants: IUnitOfWorkParticipant[];
  events: IEventLog;
  eventHandlers?: IDomainEventHandler[];
  access?: IAccessContext;
};

export const standardBehaviors = (deps: BehaviorDeps): Behavior[] => [
  new RequestLoggingBehavior(deps.logger, deps.actor),
  new DataFolderBehavior(deps.folder),
  new ValidationBehavior(),
  new AuthorizationBehavior(deps.actor, deps.access),
  new UnitOfWorkBehavior(deps.locks, deps.participants, deps.events, deps.actor, deps.logger, deps.eventHandlers),
];
