import type { IbisPageTarget, IbisTarget } from '../../../shared/contracts/inputs.ts';
import type { IbisForm, IbisMessage, IbisView, TutorView } from '../../../shared/views/ibis.ts';
import type { KidWroteWhileAway } from '../../domain/kids/events.ts';
import type { AgentEvent, AppToolAccess, IAgent } from '../abstractions/IAgent.ts';
import type { IAgentWording } from '../abstractions/IAgentWording.ts';
import type { IConversationEvents } from '../abstractions/IConversationEvents.ts';
import type { IEpisodeKeys } from '../abstractions/IEpisodeKeys.ts';
import type { IbisEvent } from '../abstractions/IIbisEvents.ts';
import type { IIbisHost, PracticeBegin, PracticeEnd } from '../abstractions/IIbisSessions.ts';
import type { IJournal } from '../abstractions/IJournal.ts';
import type { ILogger } from '../abstractions/ILogger.ts';
import type { IStopwatch } from '../abstractions/IStopwatch.ts';
import type { ITranscript, TranscriptFrom } from '../abstractions/ITranscript.ts';
import { conversationOrders, PAUSE_TEXT, practiceEndMessage } from './orders.ts';
import { PracticeEpisode } from './PracticeEpisode.ts';
import { TalkEpisode, type TalkPorts } from './TalkEpisode.ts';
import { toJournal } from './transcriptRules.ts';

export const TALK_IDLE_MS = 15 * 60_000;
export const TALK_MAX_TURNS = 30;
const NOTE_WAIT_MS = 20_000;
const RETRY_AFTER_MS = 2 * 60_000;
const KEEP_MESSAGES = 60;
const SHOWN_MESSAGES = 30;
const KID_TEXT_LENGTH = 500;
const KID_QUESTION_LENGTH = 300;

type Episode = TalkEpisode | PracticeEpisode;
export type ServerLike = { add(e: Episode): void; remove(e: Episode): void; appTools(e: Episode): AppToolAccess };

export type ConversationPorts = {
  wording: IAgentWording;
  transcript: ITranscript;
  journal: Pick<IJournal, 'append'>;
  events: IConversationEvents;
  keys: IEpisodeKeys;
  stopwatch: IStopwatch;
  logger: ILogger;
};

export type HostDeps = ConversationPorts & {
  agent: Pick<IAgent, 'converse'>;
  push: (view: IbisView) => void;
  openPage: (page: IbisTarget, focus?: string, target?: IbisPageTarget) => void;
  server: ServerLike;
  recheckAgent?: () => void;
  handOver?: (events: IbisEvent[]) => Promise<void>;
};

const sessionEnds =
  (ep: Episode, onTurnEnd: (ok: boolean, error?: string) => void, onExit: (error?: string) => void) =>
  (event: AgentEvent): void => {
    if (event.type === 'activity' && event.activity.type === 'agent') ep.agentChanged();
    if (event.type !== 'done' && event.type !== 'error') return;
    const error = event.type === 'error' ? event.message : undefined;
    if (event.ended) onExit(error);
    else onTurnEnd(event.type === 'done', error);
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
  private offSince: number | null = null;
  private page = 'today';
  private sentPage = '';
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly orders: ReturnType<typeof conversationOrders>;
  private readonly talkPorts: TalkPorts;

  constructor(kidId: string, deps: HostDeps) {
    this.kidId = kidId;
    this.deps = deps;
    this.orders = conversationOrders(deps.wording);
    this.talkPorts = { keys: deps.keys, transcript: deps.transcript, logger: deps.logger };
    openHosts.set(kidId, this);
  }

  view(): IbisView {
    const ep = this.owner === 'practice' ? this.practiceEpisode : this.talk;
    const status: IbisView['status'] =
      this.offSince !== null && this.owner !== 'practice'
        ? 'off'
        : ep && (ep.status === 'starting' || ep.status === 'thinking')
          ? ep.status
          : 'waiting';
    return { status, owner: this.owner, messages: this.messages.slice(-SHOWN_MESSAGES), practice: this.practiceView };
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
    let said = false;
    const ep: TalkEpisode = new TalkEpisode(
      this.kidId,
      {
        // Why: the agent does not report the end after close(), so a failed episode must be cleaned up here.
        onChange: () => {
          if (ep.status === 'failed') this.talkGone(ep);
          this.changed();
        },
        onSay: (text, options, form) => {
          if (ep !== this.talk || this.owner === 'practice') return false;
          said = true;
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
      },
      this.talkPorts,
    );
    this.deps.server.add(ep);
    const conversation = this.deps.agent.converse({
      kind: 'talk',
      kidId: this.kidId,
      instructions: this.orders.talk,
      appTools: this.deps.server.appTools(ep),
      recap: () => (said || ep.okTurns ? this.orders.talkRecap(this.messages) : ''),
      onEvent: sessionEnds(
        ep,
        (ok, error) => {
          ep.turnEnded(ok, error);
          this.handOverEvents(ep, ok);
          this.afterTurn(ep);
        },
        (error) => {
          ep.exited(error);
          this.talkGone(ep);
        },
      ),
    });
    ep.connect(conversation);
    ep.tell(first);
    return ep;
  }

  private remember(ep: TalkEpisode, from: TranscriptFrom, text: string): void {
    // Why: a full disk must not stop the talk. record() numbers the line at once, so lastNumber() is its number.
    this.deps.transcript
      .record(this.kidId, ep.id, from, text)
      .catch((e) => this.deps.logger.warn('ibis', 'transcript.notSaved', { kid: this.kidId, correlationId: ep.id }, e));
    if (from === 'kid') ep.lastKid = this.deps.transcript.lastNumber();
  }

  private keepInJournal(ep: TalkEpisode): void {
    toJournal(this.deps, this.kidId, ep.id).catch((e) =>
      this.deps.logger.warn('ibis', 'journal.notSaved', { kid: this.kidId, correlationId: ep.id }, e),
    );
  }

  // Why only after a good turn: a turn that failed may have lost the overview, so its events come again in the next.
  // Why not while warm: a warm talk may be thrown away before the kid sees it, so it keeps its events until it is the talk.
  private handOverEvents(ep: TalkEpisode, ok: boolean): void {
    if (ep === this.warm) return;
    const events = ep.takeShownEvents();
    if (!ok || !events.length || !this.deps.handOver) return;
    this.deps
      .handOver(events)
      .catch((e) => this.deps.logger.warn('ibis', 'events.notHandedOver', { kid: this.kidId }, e));
  }

  private afterTurn(ep: TalkEpisode): void {
    if (ep.okTurns && this.offSince !== null) {
      this.offSince = null;
      this.deps.recheckAgent?.();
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
      if (!this.agentMissing()) this.deps.recheckAgent?.();
      this.offSince = this.deps.stopwatch.millis();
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
      ep.tell(this.orders.note);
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

  private agentMissing(): boolean {
    return this.offSince !== null && this.deps.stopwatch.millis() - this.offSince < RETRY_AFTER_MS;
  }

  open(page: string): void {
    this.page = page;
    if (this.owner === 'practice' || (this.talk && this.talk.isOpen) || this.agentMissing()) return this.changed();
    this.owner = 'talk';
    this.talk = this.startTalk(this.orders.greet(page));
    this.sentPage = page;
    this.touch();
    this.changed();
  }

  setPage(page: string): void {
    this.page = page;
  }

  // Why: no talk starts here but at the next open (IbisPanel.tsx opens at once), so only the kid who is there
  // gets a greeting.
  agentBack(): void {
    this.offSince = null;
  }

  kidSays(text: string, page: string): void {
    const t = String(text).trim().slice(0, KID_TEXT_LENGTH);
    if (!t) return;
    this.page = page;
    if (this.owner === 'practice' && this.practiceEpisode?.isOpen) {
      this.practiceEpisode.ask(t.slice(0, KID_QUESTION_LENGTH));
      return;
    }
    this.add({ from: 'kid', text: t });
    if (this.agentMissing()) {
      this.pausedMessage(t);
      return;
    }
    const pageNote = page !== this.sentPage ? ` (page: ${page})` : '';
    this.sentPage = page;
    this.owner = 'talk';
    if (!this.talk || !this.talk.isOpen) this.talk = this.startTalk(this.orders.fresh);
    this.remember(this.talk, 'kid', t);
    this.talk.tell(`[kid]${pageNote} ${t}`);
    this.touch();
  }

  private pausedMessage(text: string): void {
    this.add({ from: 'app', text: PAUSE_TEXT });
    // Why silent: tell() logs its own failures and never rejects; the catch only keeps the promise handled.
    const away: KidWroteWhileAway = { type: 'KidWroteWhileAway', text };
    this.deps.events.tell(this.kidId, away).catch(() => {});
  }

  openForm(kind: IbisForm['kind']): IbisForm | undefined {
    return [...this.messages].reverse().find((m) => m.form?.kind === kind && !m.form.answered)?.form;
  }

  formAnswered(form: IbisForm, answered: NonNullable<IbisForm['answered']>, text: string, shown: string): void {
    Object.assign(form, { answered });
    this.add({ from: 'kid', text: shown });
    if (this.agentMissing()) {
      this.pausedMessage('(form) ' + text);
      return;
    }
    this.owner = 'talk';
    if (!this.talk || !this.talk.isOpen) this.talk = this.startTalk(this.orders.fresh);
    this.remember(this.talk, 'kid', shown);
    this.talk.tell('[kid] (form) ' + text);
    this.touch();
  }

  appEvent(text: string): boolean {
    // Why: during a practice it goes into events.jsonl: the next overview reads it, and nothing is lost on a crash.
    if (this.owner === 'practice') return false;
    if (this.talk && this.talk.isOpen && !this.agentMissing()) {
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
    const start = intro(this.deps.wording);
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
      this.talkPorts,
    );
    this.practiceEpisode = ep;
    this.covers = covers;
    this.owner = 'practice';
    this.deps.server.add(ep);
    const conversation = this.deps.agent.converse({
      kind: 'practice',
      kidId: this.kidId,
      instructions: this.orders.practice,
      appTools: this.deps.server.appTools(ep),
      recap: () => (ep.hasBegun ? this.orders.practiceRecap(start, ep.view()) : ''),
      onEvent: sessionEnds(
        ep,
        (ok, error) => {
          ep.turnEnded(ok, error);
          this.changed();
        },
        (error) => {
          ep.exited(error);
          this.deps.server.remove(ep);
          this.changed();
        },
      ),
    });
    ep.connect(conversation);
    ep.tell(start);
    this.practiceView = ep.view();

    if (this.talk) void this.retire(this.talk);
    this.talk = null;
    if (!this.agentMissing()) this.warm = this.startTalk(this.orders.warm);
    this.changed();
  }

  private endPractice(end: PracticeEnd): void {
    this.owner = 'talk';
    const ep = this.warm && this.warm.isOpen ? this.warm : null;
    this.warm = null;
    const message = practiceEndMessage(this.covers, end);
    if (this.practiceEpisode) this.deps.server.remove(this.practiceEpisode);
    if (this.agentMissing()) {
      if (ep) {
        ep.stop();
        this.deps.server.remove(ep);
        this.keepInJournal(ep);
      }
      this.changed();
      return;
    }
    this.talk = ep ?? this.startTalk(this.orders.fresh);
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
