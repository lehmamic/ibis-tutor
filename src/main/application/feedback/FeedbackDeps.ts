import type { IAppLifecycle } from '../abstractions/IAppLifecycle.ts';
import type { IClaudeSetup } from '../abstractions/IClaudeSetup.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { IFeedbackCaptures, IFeedbackDesk, IFeedbackStore } from '../abstractions/IFeedback.ts';
import type { IIdGenerator } from '../abstractions/IIdGenerator.ts';
import type { ILogFiles } from '../abstractions/ILogFiles.ts';
import type { ILogger } from '../abstractions/ILogger.ts';
import type { IUpdates } from '../abstractions/IUpdater.ts';
import type { IWindow } from '../abstractions/IWindow.ts';

export type FeedbackDeps = {
  desk: IFeedbackDesk;
  captures: IFeedbackCaptures;
  store: IFeedbackStore;
  logs: Pick<ILogFiles, 'excerpt' | 'excerptOf'>;
  app: Pick<IAppLifecycle, 'version'>;
  setup: Pick<IClaudeSetup, 'view'>;
  updates: IUpdates;
  window: IWindow;
  clock: IClock;
  ids: IIdGenerator;
  logger: ILogger;
};
