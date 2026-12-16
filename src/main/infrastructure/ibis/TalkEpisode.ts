import type { IbisPageTarget, IbisTarget } from '../../../shared/contracts/inputs.ts';
import type { IbisForm } from '../../../shared/views/ibis.ts';
import type { IbisEvent } from '../../application/abstractions/IIbisEvents.ts';
import type { ITalkEpisode } from '../../application/abstractions/IIbisSessions.ts';
import { appLogger } from '../system/SwitchableLogger.ts';
import { Episode } from './Episode.ts';
import { forget } from './transcript.ts';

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
  hasNote = false;
  notedUntil = 0;
  lastKid = 0;
  #shownEvents: IbisEvent[] = [];

  constructor(kidId: string, hooks: TalkHooks) {
    super(kidId);
    this.hooks = hooks;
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
    await forget(this.kidId, this.id, this.turnSentNumber).catch((e) =>
      appLogger.warn('ibis', 'transcript.notTrimmed', { kid: this.kidId, correlationId: this.id }, e),
    );
  }
}
