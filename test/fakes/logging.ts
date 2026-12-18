import type { StoredLogEntry } from '../../src/main/application/abstractions/ILogFiles.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import {
  MarkStartupCommand,
  MarkStartupCommandHandler,
} from '../../src/main/application/logging/commands/MarkStartup.ts';
import { OpenLogCommand, OpenLogCommandHandler } from '../../src/main/application/logging/commands/OpenLog.ts';
import {
  OpenLogViewerCommand,
  OpenLogViewerCommandHandler,
} from '../../src/main/application/logging/commands/OpenLogViewer.ts';
import {
  ReportRendererErrorCommand,
  ReportRendererErrorCommandHandler,
} from '../../src/main/application/logging/commands/ReportRendererError.ts';
import { SaveLogCommand, SaveLogCommandHandler } from '../../src/main/application/logging/commands/SaveLog.ts';
import type { LoggingDeps } from '../../src/main/application/logging/LoggingDeps.ts';
import { ReadLogQuery, ReadLogQueryHandler } from '../../src/main/application/logging/queries/ReadLog.ts';
import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from './goals.ts';
import { MemoryLogger, silentLogger } from './MemoryLogger.ts';

export function loggingWorld(saveAs: string | null = '/tmp/saved.jsonl') {
  const actor = new FakeActor();
  const logger = new MemoryLogger();
  const opened: string[] = [];
  const exported: string[] = [];
  const startupMarks: string[] = [];
  const records: StoredLogEntry[] = [];
  let viewerShown = 0;
  let millis = Date.parse('2026-12-10T08:00:00.000Z');
  const deps: LoggingDeps = {
    logger,
    logs: {
      folder: () => '/logs',
      exportTo: async (file) => {
        exported.push(file);
      },
      excerpt: async () => '',
      records: async () => records,
      excerptOf: async (keys) => keys.join('\n'),
    },
    app: {
      version: () => '1.0.0',
      applyTheme: () => {},
      restart: () => {},
      openVoiceSettings: async () => true,
      pickFolder: async () => null,
      saveFileAs: async () => saveAs,
    },
    opener: { open: (file) => opened.push(file) },
    clock: { today: () => '2026-12-10', now: () => new Date(millis).toISOString() },
    startup: { mark: (event) => startupMarks.push(event) },
    viewer: {
      showLogViewer: () => {
        viewerShown++;
      },
    },
  };
  const mediator = createMediator(
    [
      register(ReportRendererErrorCommand, new ReportRendererErrorCommandHandler(deps)),
      register(OpenLogCommand, new OpenLogCommandHandler(deps)),
      register(SaveLogCommand, new SaveLogCommandHandler(deps)),
      register(MarkStartupCommand, new MarkStartupCommandHandler(deps)),
      register(OpenLogViewerCommand, new OpenLogViewerCommandHandler(deps)),
      register(ReadLogQuery, new ReadLogQueryHandler(deps)),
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
  return { mediator, actor, logger, opened, exported, startupMarks, records, later, viewerShown: () => viewerShown };
}
