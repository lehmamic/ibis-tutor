import type { IbisPageTarget, IbisTarget } from '../../../shared/contracts/inputs.ts';
import type { IbisForm, IbisMessage, IbisView, TutorView } from '../../../shared/views/ibis.ts';
import type { IbisEvent } from '../../application/abstractions/IIbisEvents.ts';
import type { IIbisHost, PracticeBegin, PracticeEnd } from '../../application/abstractions/IIbisSessions.ts';
import type { ClaudeCallSettings } from '../agents/claude/claudeCall.ts';
import type { Conversation, ConversationJob } from '../claude/claude.ts';
import { eventLog } from '../events/JsonlEventLog.ts';
import { kidFolder } from '../persistence/storage.ts';
import { appLogger } from '../system/SwitchableLogger.ts';
import { PracticeEpisode } from './PracticeEpisode.ts';
import {
  freshPrompt,
  greetPrompt,
  notePrompt,
  PAUSE_TEXT,
  PRACTICE_INSTRUCTIONS,
  TALK_INSTRUCTIONS,
  warmPrompt,
} from './prompts.ts';
import { suggestionText } from './suggestionText.ts';
import { TalkEpisode } from './TalkEpisode.ts';
import { currentNumber, record, toJournal, type TranscriptFrom } from './transcript.ts';

export const TALK_IDLE_MS = 15 * 60_000;
export const TALK_MAX_TURNS = 30;
const NOTE_WAIT_MS = 20_000;
const RETRY_AFTER_MS = 2 * 60_000;
const KEEP_MESSAGES = 60;
const KID_QUESTION_LENGTH = 300;

type Episode = TalkEpisode | PracticeEpisode;
export type ServerLike = { add(e: Episode): void; remove(e: Episode): void; mcpConfig(e: Episode): object };
export type HostDeps = {
  start: (job: ConversationJob) => Conversation;
  push: (view: IbisView) => void;
  openPage: (page: IbisTarget, focus?: string, target?: IbisPageTarget) => void;
  server: ServerLike;
  call?: () => ClaudeCallSettings;
  recheckClaude?: () => void;
  handOver?: (events: IbisEvent[]) => Promise<void>;
};

// Why one map for the process: like the episodes in IbisServer, a host is found by its kid wherever it was made
// (IbisSessions or scripts/live-ibis.ts), so a window channel and an Ibis tool reach the same host.
const openHosts = new Map<string, IbisHost>();

export const hostOf = (kidId: string): IbisHost | undefined => openHosts.get(kidId);

export const allHosts = (): IbisHost[] => [...openHosts.values()];

export class IbisHost implements IIbisHost {
  readonly kidId: string;
  private deps: HostDeps;
  private messages: IbisMessage[] = [];
  private talk: TalkEpisode | null = null;
  private warm: TalkEpisode | null = null;
  private practiceEpisode: PracticeEpisode | null = null;
  private covers = '';
  private practiceView?: TutorView;
  private owner: 'talk' | 'practice' | null = null;
  private offSince = 0;
  private page = 'today';
  private sentPage = '';
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(kidId: string, deps: HostDeps) {
    this.kidId = kidId;
    this.deps = deps;
    openHosts.set(kidId, this);
  }

  view(): IbisView {
    const ep = this.owner === 'practice' ? this.practiceEpisode : this.talk;
    const status: IbisView['status'] =
      this.offSince && this.owner !== 'practice'
        ? 'off'
        : ep && (ep.status === 'starting' || ep.status === 'thinking')
          ? ep.status
          : 'waiting';
    return { status, owner: this.owner, messages: this.messages.slice(-30), practice: this.practiceView };
  }

  private changed(): void {
    this.deps.push(this.view());
  }

  private add(message: IbisMessage): void {
    this.messages.push(message);
    if (this.messages.length > KEEP_MESSAGES) this.messages.splice(0, this.messages.length - KEEP_MESSAGES);
    this.changed();
  }

  private startTalk(first: string): TalkEpisode {
    const ep: TalkEpisode = new TalkEpisode(this.kidId, {
      // Why: claude.ts does not report the end after stop(), so a failed episode must be cleaned up here.
      onChange: () => {
        if (ep.status === 'failed') this.talkGone(ep);
        this.changed();
      },
      onSay: (text, options, form) => {
        if (ep !== this.talk || this.owner === 'practice') return false;
        this.add({ from: 'ibis', text, options, form });
        this.remember(ep, 'ibis', text);
        return true;
      },
      onOpenPage: (page, focus, target) => {
        if (ep !== this.talk || this.owner === 'practice') return false;
        this.page = page;
        this.deps.openPage(page, focus, target);
        return true;
      },
      page: () => this.page,
      isCurrent: () => ep === this.talk,
    });
    this.deps.server.add(ep);
    const conversation = this.deps.start({
      kind: 'talk',
      instructions: TALK_INSTRUCTIONS,
      folder: kidFolder(this.kidId),
      tools: ['Skill', 'Read'],
      allowed: ['mcp__ibis', 'Skill'],
      mcpConfig: this.deps.server.mcpConfig(ep),
      ...this.deps.call?.(),
      onTurnEnd: (ok, error) => {
        ep.turnEnded(ok, error);
        this.handOverEvents(ep, ok);
        this.afterTurn(ep);
      },
      onExit: (error) => {
        ep.exited(error);
        this.talkGone(ep);
      },
    });
    ep.connect(conversation);
    ep.tell(first);
    return ep;
  }

  private remember(ep: TalkEpisode, from: TranscriptFrom, text: string): void {
    // Why: a full disk must not stop the talk. record() numbers the line at once, so currentNumber() is its number.
    record(this.kidId, ep.id, from, text).catch((e) =>
      appLogger.warn('ibis', 'transcript.notSaved', { kid: this.kidId, correlationId: ep.id }, e),
    );
    if (from === 'kid') ep.lastKid = currentNumber();
  }

  private keepInJournal(ep: TalkEpisode): void {
    toJournal(this.kidId, ep.id).catch((e) =>
      appLogger.warn('ibis', 'journal.notSaved', { kid: this.kidId, correlationId: ep.id }, e),
    );
  }

  // Why only after a good turn: a turn that failed may have lost the overview, so its events come again in the next.
  // Why not while warm: a warm talk may be thrown away before the kid sees it, so it keeps its events until it is the talk.
  private handOverEvents(ep: TalkEpisode, ok: boolean): void {
    if (ep === this.warm) return;
    const events = ep.takeShownEvents();
    if (!ok || !events.length || !this.deps.handOver) return;
    this.deps.handOver(events).catch((e) => appLogger.warn('ibis', 'events.notHandedOver', { kid: this.kidId }, e));
  }

  private afterTurn(ep: TalkEpisode): void {
    if (ep.okTurns && this.offSince) {
      this.offSince = 0;
      this.deps.recheckClaude?.();
    }
    if (ep === this.talk && ep.turns >= TALK_MAX_TURNS) void this.retire(ep);
    else if (ep === this.talk) this.touch();
    this.changed();
  }

  private talkGone(ep: TalkEpisode): void {
    if (ep.status !== 'failed' && ep.status !== 'done') ep.exited();
    this.deps.server.remove(ep);
    if (ep.okTurns === 0 && ep.error) {
      // Why: this runs twice for one end, so ask only once per failure.
      if (!this.claudeMissing()) this.deps.recheckClaude?.();
      this.offSince = Date.now();
    }
    if (ep === this.talk) this.talk = null;
    if (ep === this.warm) this.warm = null;
    this.keepInJournal(ep);
    this.changed();
  }

  // Why: stopped even without a note after NOTE_WAIT_MS (a late note never arrives); keepInJournal keeps the messages.
  private async retire(ep: TalkEpisode): Promise<void> {
    if (ep === this.talk) this.talk = null;
    if (ep.isOpen && ep.needsNote && ep.okTurns > 0) {
      await ep.waitForTurn(NOTE_WAIT_MS);
      ep.tell(notePrompt);
      await ep.waitForTurn(NOTE_WAIT_MS);
    }
    ep.stop();
    this.deps.server.remove(ep);
    this.keepInJournal(ep);
    this.changed();
  }

  private touch(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.talk) void this.retire(this.talk);
    }, TALK_IDLE_MS);
    this.idleTimer.unref?.();
  }

  private claudeMissing(): boolean {
    return this.offSince > 0 && Date.now() - this.offSince < RETRY_AFTER_MS;
  }

  open(page: string): void {
    this.page = page;
    if (this.owner === 'practice' || (this.talk && this.talk.isOpen) || this.claudeMissing()) return this.changed();
    this.owner = 'talk';
    this.talk = this.startTalk(greetPrompt(page));
    this.sentPage = page;
    this.touch();
    this.changed();
  }

  setPage(page: string): void {
    this.page = page;
  }

  // Why: no talk starts here but at the next open (IbisPanel.tsx opens at once), so only the kid who is there
  // gets a greeting.
  claudeBack(): void {
    this.offSince = 0;
  }

  kidSays(text: string, page: string): void {
    const t = String(text).trim().slice(0, 500);
    if (!t) return;
    this.page = page;
    if (this.owner === 'practice' && this.practiceEpisode?.isOpen) {
      this.practiceEpisode.ask(t.slice(0, KID_QUESTION_LENGTH));
      return;
    }
    this.add({ from: 'kid', text: t });
    if (this.claudeMissing()) {
      this.pausedMessage(t);
      return;
    }
    const pageNote = page !== this.sentPage ? ` (page: ${page})` : '';
    this.sentPage = page;
    this.owner = 'talk';
    if (!this.talk || !this.talk.isOpen) this.talk = this.startTalk(freshPrompt);
    this.remember(this.talk, 'kid', t);
    this.talk.tell(`[kid]${pageNote} ${t}`);
    this.touch();
  }

  private pausedMessage(text: string): void {
    this.add({ from: 'app', text: PAUSE_TEXT });
    // Why silent: tell() logs its own failures and never rejects; the catch only keeps the promise handled.
    eventLog.tell(this.kidId, { type: 'KidWroteWhileAway', text }).catch(() => {});
  }

  openForm(kind: IbisForm['kind']): IbisForm | undefined {
    return [...this.messages].reverse().find((m) => m.form?.kind === kind && !m.form.answered)?.form;
  }

  formAnswered(form: IbisForm, answered: NonNullable<IbisForm['answered']>, text: string, shown: string): void {
    Object.assign(form, { answered });
    this.add({ from: 'kid', text: shown });
    if (this.claudeMissing()) {
      this.pausedMessage('(form) ' + text);
      return;
    }
    this.owner = 'talk';
    if (!this.talk || !this.talk.isOpen) this.talk = this.startTalk(freshPrompt);
    this.remember(this.talk, 'kid', shown);
    this.talk.tell('[kid] (form) ' + text);
    this.touch();
  }

  appEvent(text: string): boolean {
    // Why: during a practice it goes into events.jsonl: the next overview reads it, and nothing is lost on a crash.
    if (this.owner === 'practice') return false;
    if (this.talk && this.talk.isOpen && !this.claudeMissing()) {
      this.remember(this.talk, 'app', text);
      this.talk.tell('[app] ' + text);
      this.touch();
      return true;
    }
    return false;
  }

  practice(): PracticeEpisode | null {
    return this.practiceEpisode;
  }

  beginPractice({ startedAt, intro, covers, view }: PracticeBegin): void {
    const before = this.practiceEpisode;
    if (before) {
      before.stop();
      this.deps.server.remove(before);
    }
    if (this.warm) {
      this.warm.stop();
      this.deps.server.remove(this.warm);
      this.warm = null;
    }
    const ep: PracticeEpisode = new PracticeEpisode(
      this.kidId,
      { startedAt, view },
      {
        onView: (v) => {
          if (ep === this.practiceEpisode) {
            this.practiceView = v;
            this.changed();
          }
        },
        onFinished: (end) => {
          if (ep === this.practiceEpisode) this.endPractice(end);
        },
      },
    );
    this.practiceEpisode = ep;
    this.covers = covers;
    this.owner = 'practice';
    this.deps.server.add(ep);
    const conversation = this.deps.start({
      kind: 'practice',
      instructions: PRACTICE_INSTRUCTIONS,
      folder: kidFolder(this.kidId),
      tools: ['Skill', 'Read'],
      allowed: ['mcp__ibis', 'Skill'],
      mcpConfig: this.deps.server.mcpConfig(ep),
      ...this.deps.call?.(),
      onTurnEnd: (ok, error) => {
        ep.turnEnded(ok, error);
        this.changed();
      },
      onExit: (error) => {
        ep.exited(error);
        this.deps.server.remove(ep);
        this.changed();
      },
    });
    ep.connect(conversation);
    ep.tell(intro);
    this.practiceView = ep.view();

    if (this.talk) void this.retire(this.talk);
    this.talk = null;
    if (!this.claudeMissing()) this.warm = this.startTalk(warmPrompt);
    this.changed();
  }

  private endPractice({ summary, right, total, suggestions = [] }: PracticeEnd): void {
    this.owner = 'talk';
    const ep = this.warm && this.warm.isOpen ? this.warm : null;
    this.warm = null;
    const message =
      `[app] Practice finished${this.covers ? ` (${this.covers})` : ''}: ${right} of ${total} right on the first try.${summary ? ' Summary: ' + summary : ''}` +
      ' Call get_overview again (there may be new events), adapt the plan if needed, tell the kid in one sentence and offer the next step.' +
      suggestionText(suggestions);
    if (this.practiceEpisode) this.deps.server.remove(this.practiceEpisode);
    if (this.claudeMissing()) {
      if (ep) {
        ep.stop();
        this.deps.server.remove(ep);
        this.keepInJournal(ep);
      }
      this.changed();
      return;
    }
    this.talk = ep ?? this.startTalk(freshPrompt);
    this.talk.tell(message);
    this.touch();
    this.changed();
  }

  close(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    for (const ep of [this.talk, this.warm, this.practiceEpisode])
      if (ep) {
        ep.stop();
        this.deps.server.remove(ep);
      }
    this.talk = this.warm = this.practiceEpisode = null;
    if (openHosts.get(this.kidId) === this) openHosts.delete(this.kidId);
  }
}
