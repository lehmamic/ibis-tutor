import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import {
  MarkStartupCommand,
  MarkStartupCommandHandler,
} from '../../src/main/application/logging/commands/MarkStartup.ts';
import { OpenLogCommand, OpenLogCommandHandler } from '../../src/main/application/logging/commands/OpenLog.ts';
import {
  ReportRendererErrorCommand,
  ReportRendererErrorCommandHandler,
} from '../../src/main/application/logging/commands/ReportRendererError.ts';
import { SaveLogCommand, SaveLogCommandHandler } from '../../src/main/application/logging/commands/SaveLog.ts';
import type { LoggingDeps } from '../../src/main/application/logging/LoggingDeps.ts';
import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from './goals.ts';
import { MemoryLogger, silentLogger } from './MemoryLogger.ts';

export function loggingWorld(saveAs: string | null = '/tmp/saved.jsonl') {
  const actor = new FakeActor();
  const logger = new MemoryLogger();
  const opened: string[] = [];
  const exported: string[] = [];
  const startupMarks: string[] = [];
  let millis = Date.parse('2026-12-10T08:00:00.000Z');
  const deps: LoggingDeps = {
    logger,
    logs: {
      folder: () => '/logs',
      exportTo: async (file) => {
        exported.push(file);
      },
      excerpt: async () => '',
    },
    app: {
      version: () => '1.0.0',
      applyTheme: () => {},
      restart: () => {},
      pickFolder: async () => null,
      saveFileAs: async () => saveAs,
    },
    opener: { open: (file) => opened.push(file) },
    clock: { today: () => '2026-12-10', now: () => new Date(millis).toISOString() },
    startup: { mark: (event) => startupMarks.push(event) },
  };
  const mediator = createMediator(
    [
      register(ReportRendererErrorCommand, new ReportRendererErrorCommandHandler(deps)),
      register(OpenLogCommand, new OpenLogCommandHandler(deps)),
      register(SaveLogCommand, new SaveLogCommandHandler(deps)),
      register(MarkStartupCommand, new MarkStartupCommandHandler(deps)),
    ],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: silentLogger,
      actor,
      folder: { missing: true, moving: false },
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
    }),
  );
  const later = (ms: number) => {
    millis += ms;
  };
  return { mediator, actor, logger, opened, exported, startupMarks, later };
}
