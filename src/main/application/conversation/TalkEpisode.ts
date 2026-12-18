import type { IbisPageTarget, IbisTarget } from '../../../shared/contracts/inputs.ts';
import type { IbisForm } from '../../../shared/views/ibis.ts';
import type { IbisEvent } from '../abstractions/IIbisEvents.ts';
import type { ITalkEpisode } from '../abstractions/IIbisSessions.ts';
import type { ILogger } from '../abstractions/ILogger.ts';
import type { ITranscript } from '../abstractions/ITranscript.ts';
import { Episode, type EpisodePorts } from './Episode.ts';
import { withoutCovered } from './transcriptRules.ts';

export type TalkPorts = EpisodePorts & { transcript: ITranscript; logger: ILogger };

export type TalkHooks = {
  onChange: () => void;
  onSay: (text: string, options?: string[], form?: IbisForm) => boolean;
  onOpenPage: (page: IbisTarget, focus?: string, target?: IbisPageTarget) => boolean;
  page: () => string;
  isCurrent: () => boolean;
};

export class TalkEpisode extends Episode implements ITalkEpisode {
  readonly kind = 'talk';
  private readonly hooks: TalkHooks;
  private readonly talkPorts: TalkPorts;
  hasNote = false;
  notedUntil = 0;
  lastKid = 0;
  #shownEvents: IbisEvent[] = [];

  constructor(kidId: string, hooks: TalkHooks, ports: TalkPorts) {
    super(kidId, ports);
    this.hooks = hooks;
    this.talkPorts = ports;
  }

  protected changed(): void {
    this.hooks.onChange();
  }

  isCurrent(): boolean {
    return this.hooks.isCurrent();
  }

  page(): string {
    return this.hooks.page();
  }

  say(text: string, options?: string[]): boolean {
    return this.hooks.onSay(text, options);
  }

  showForm(text: string, form: IbisForm): boolean {
    return this.hooks.onSay(text, undefined, form);
  }

  openPage(page: IbisTarget, focus?: string, target?: IbisPageTarget): boolean {
    return this.hooks.onOpenPage(page, focus, target);
  }

  // Why replace: a second overview in the same turn shows all events of the first one again.
  eventsShown(events: IbisEvent[]): void {
    this.#shownEvents = [...events];
  }

  // Why dropped: only the agent before saw them; the next overview shows them again to the one that works now.
  override agentChanged(): void {
    this.#shownEvents = [];
    super.agentChanged();
  }

  takeShownEvents(): IbisEvent[] {
    const events = this.#shownEvents;
    this.#shownEvents = [];
    return events;
  }

  get needsNote(): boolean {
    return !this.hasNote || this.lastKid > this.notedUntil;
  }

  async noted(): Promise<void> {
    this.hasNote = true;
    // Why: the note covers only what Claude had seen when this turn started; a message typed since then stays.
    this.notedUntil = this.turnSentNumber;
    const seenUntil = this.turnSentNumber;
    await this.talkPorts.transcript
      .change(this.kidId, async (lines) => withoutCovered(lines, this.id, seenUntil))
      .catch((e) =>
        this.talkPorts.logger.warn('ibis', 'transcript.notTrimmed', { kid: this.kidId, correlationId: this.id }, e),
      );
  }
}
