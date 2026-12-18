import type {
  FeedbackAttachments,
  IFeedbackDesk,
  IFeedbackStore,
  StoredFeedback,
} from '../../src/main/application/abstractions/IFeedback.ts';
import type { IUpdater } from '../../src/main/application/abstractions/IUpdater.ts';
import type { NewsArea } from '../../src/main/application/abstractions/IWindow.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import {
  CopyFeedbackCommand,
  CopyFeedbackCommandHandler,
} from '../../src/main/application/feedback/commands/CopyFeedback.ts';
import {
  DiscardFeedbackCommand,
  DiscardFeedbackCommandHandler,
} from '../../src/main/application/feedback/commands/DiscardFeedback.ts';
import {
  PrepareFeedbackCommand,
  PrepareFeedbackCommandHandler,
} from '../../src/main/application/feedback/commands/PrepareFeedback.ts';
import {
  SendFeedbackCommand,
  SendFeedbackCommandHandler,
} from '../../src/main/application/feedback/commands/SendFeedback.ts';
import {
  ShowFeedbackFilesCommand,
  ShowFeedbackFilesCommandHandler,
} from '../../src/main/application/feedback/commands/ShowFeedbackFiles.ts';
import {
  SubmitFeedbackCommand,
  SubmitFeedbackCommandHandler,
} from '../../src/main/application/feedback/commands/SubmitFeedback.ts';
import type { FeedbackDeps } from '../../src/main/application/feedback/FeedbackDeps.ts';
import {
  GetFeedbackDraftQuery,
  GetFeedbackDraftQueryHandler,
} from '../../src/main/application/feedback/queries/GetFeedbackDraft.ts';
import {
  ListFeedbackDraftsQuery,
  ListFeedbackDraftsQueryHandler,
} from '../../src/main/application/feedback/queries/ListFeedbackDrafts.ts';
import { newestSentFirst } from '../../src/main/domain/feedback/sentOrder.ts';
import type { FeedbackRecord, FeedbackText } from '../../src/main/domain/feedback/types.ts';
import { MemoryFeedbackCaptures } from '../../src/main/infrastructure/feedback/MemoryFeedbackCaptures.ts';
import type { ToolsView } from '../../src/shared/views/setup.ts';
import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from './goals.ts';
import { MemoryLogger, silentLogger } from './MemoryLogger.ts';

export class MemoryFeedbackStore implements IFeedbackStore {
  readonly entries = new Map<string, StoredFeedback>();

  async write(record: FeedbackRecord, attachments: FeedbackAttachments): Promise<void> {
    this.entries.set(record.id, { record: structuredClone(record), attachments });
  }

  async read(id: string): Promise<StoredFeedback | null> {
    return this.entries.get(id) ?? null;
  }

  async list(): Promise<FeedbackRecord[]> {
    return [...this.entries.values()].map((e) => e.record);
  }

  async remove(id: string): Promise<void> {
    this.entries.delete(id);
  }

  folderOf(id: string): string {
    return `/feedback/${id}`;
  }

  async pruneSent(kept: number): Promise<void> {
    const sent = (await this.list()).filter((r) => r.status === 'sent').sort(newestSentFirst);
    for (const old of sent.slice(kept)) this.entries.delete(old.id);
  }
}

export class FakeDesk implements IFeedbackDesk {
  screenshot: Buffer | null = Buffer.from('png');
  failCapture = false;
  failOpen = false;
  readonly opened: string[] = [];
  readonly folders: string[] = [];
  clipboard: { image?: Buffer; text?: string } = {};

  async captureWindow(): Promise<Buffer | null> {
    if (this.failCapture) throw new Error('no window');
    return this.screenshot;
  }

  osVersion(): string {
    return '15.2';
  }

  async copyImage(png: Buffer): Promise<void> {
    this.clipboard = { image: png };
  }

  async copyText(text: string): Promise<void> {
    this.clipboard = { text };
  }

  async openIssue(url: string): Promise<void> {
    if (this.failOpen) throw new Error('no browser');
    this.opened.push(url);
  }

  showFolder(folder: string): void {
    this.folders.push(folder);
  }
}

export const BUG: FeedbackText = {
  kind: 'bug',
  title: 'Knopf fehlt',
  description: 'Nach der Aufgabe fehlt «Weiter».',
  steps: 'Üben',
  actual: 'Nichts',
  expected: 'Weiter',
};

export const ALL_CHOSEN = { screenshot: true, log: true, details: ['app', 'os', 'claude', 'page', 'channel'] as const };

export function feedbackWorld() {
  const actor = new FakeActor();
  const logger = new MemoryLogger();
  const desk = new FakeDesk();
  const store = new MemoryFeedbackStore();
  const news: NewsArea[] = [];
  let id = 0;
  let tools: ToolsView | null = {
    agents: [{ id: 'claude', program: 'Claude Code', state: 'ready', version: '2.1.0' }],
    active: 'claude',
  } as ToolsView;
  let log = '2026-12-10T08:00:00.000Z WARN [startup] slow';
  let now = '2026-12-10T08:00:00.000Z';
  const updater = { view: () => ({ channel: 'prerelease' }) } as IUpdater;
  const deps: FeedbackDeps = {
    desk,
    captures: new MemoryFeedbackCaptures(),
    store,
    logs: { excerpt: async () => log, excerptOf: async (keys) => keys.map((key) => `chosen ${key}`).join('\n') },
    app: { version: () => '1.0.0-alpha.5' },
    setup: {
      view: () => {
        if (!tools) throw new Error('The setup is not plugged in');
        return tools;
      },
    },
    updates: { current: () => updater },
    window: { news: (area) => news.push(area) },
    clock: { today: () => now.slice(0, 10), now: () => now },
    ids: { newId: (prefix) => `${prefix}-${++id}` },
    logger,
  };
  const mediator = createMediator(
    [
      register(PrepareFeedbackCommand, new PrepareFeedbackCommandHandler(deps)),
      register(SendFeedbackCommand, new SendFeedbackCommandHandler(deps)),
      register(SubmitFeedbackCommand, new SubmitFeedbackCommandHandler(deps)),
      register(DiscardFeedbackCommand, new DiscardFeedbackCommandHandler(deps)),
      register(ShowFeedbackFilesCommand, new ShowFeedbackFilesCommandHandler(deps)),
      register(CopyFeedbackCommand, new CopyFeedbackCommandHandler(deps)),
      register(ListFeedbackDraftsQuery, new ListFeedbackDraftsQueryHandler(deps)),
      register(GetFeedbackDraftQuery, new GetFeedbackDraftQueryHandler(deps)),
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
  const prepare = (page = 'practice') => mediator.send(PrepareFeedbackCommand, { page });
  return {
    mediator,
    actor,
    logger,
    desk,
    store,
    news,
    prepare,
    setNow: (time: string) => {
      now = time;
    },
    setLog: (text: string) => {
      log = text;
    },
    unplugClaude: () => {
      tools = null;
    },
  };
}
