import { ibisEventText } from '../../src/main/application/conversation/eventText.ts';
import type { ConversationPorts } from '../../src/main/application/conversation/IbisHost.ts';
import { claudeWording } from '../../src/main/infrastructure/agents/claude/claudeWording.ts';
import { JsonlEventLog } from '../../src/main/infrastructure/events/JsonlEventLog.ts';
import { FileJournal } from '../../src/main/infrastructure/ibis/FileJournal.ts';
import { fileTranscript } from '../../src/main/infrastructure/ibis/FileTranscript.ts';
import { episodeKeys } from '../../src/main/infrastructure/system/episodeKeys.ts';
import { appLogger } from '../../src/main/infrastructure/system/SwitchableLogger.ts';
import { systemStopwatch } from '../../src/main/infrastructure/system/SystemClock.ts';

// Why the real files: these integration tests check what lands in the kid folder, so only the agent is faked.
export const fileConversationPorts = (): ConversationPorts => ({
  wording: claudeWording,
  transcript: fileTranscript,
  journal: new FileJournal(),
  events: new JsonlEventLog(appLogger, ibisEventText),
  keys: episodeKeys,
  stopwatch: systemStopwatch,
  logger: appLogger,
});
