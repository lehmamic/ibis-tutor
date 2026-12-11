import type { IAccessContext } from '../abstractions/IAccessContext.ts';
import type { IAfterCommitSteps } from '../abstractions/IAfterCommit.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { IDataFolder } from '../abstractions/IDataFolder.ts';
import type { IDomainEventHandler } from '../abstractions/IDomainEventHandler.ts';
import type { IEventLog } from '../abstractions/IEventLog.ts';
import type { ILockManager } from '../abstractions/ILockManager.ts';
import type { ILogger } from '../abstractions/ILogger.ts';
import type { IStopwatch } from '../abstractions/IStopwatch.ts';
import type { IUnitOfWorkParticipant } from '../abstractions/IUnitOfWork.ts';
import { AuthorizationBehavior, type Conversations } from './AuthorizationBehavior.ts';
import type { Behavior } from './Behavior.ts';
import { DataFolderBehavior } from './DataFolderBehavior.ts';
import { RequestLoggingBehavior } from './RequestLoggingBehavior.ts';
import { UnitOfWorkBehavior } from './UnitOfWorkBehavior.ts';
import { ValidationBehavior } from './ValidationBehavior.ts';

export type BehaviorDeps = {
  logger: ILogger;
  actor: ICurrentActor;
  folder: IDataFolder;
  locks: ILockManager;
  participants: IUnitOfWorkParticipant[];
  events: IEventLog;
  eventHandlers?: IDomainEventHandler[];
  access?: IAccessContext;
  afterCommitSteps?: IAfterCommitSteps;
  conversations: Conversations;
  stopwatch?: IStopwatch;
};

const STOPPED: IStopwatch = { millis: () => 0 };

export const standardBehaviors = (deps: BehaviorDeps): Behavior[] => [
  new RequestLoggingBehavior(deps.logger, deps.actor, deps.stopwatch ?? STOPPED),
  new DataFolderBehavior(deps.folder),
  new ValidationBehavior(),
  new AuthorizationBehavior(deps.actor, deps.conversations, deps.access),
  new UnitOfWorkBehavior(
    deps.locks,
    deps.participants,
    deps.events,
    deps.actor,
    deps.logger,
    deps.eventHandlers,
    deps.afterCommitSteps,
  ),
];
