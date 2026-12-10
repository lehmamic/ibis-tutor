// Topic.ts – One topic of a subject: its name, whether it is current, who made it, and where it went when merged.
//
// A merged topic is never deleted: it stays with mergedInto, so an id that a running job, an open practice or a
// saved session still holds leads to the topic that took over (canonical). The window has the same read helpers
// in src/shared/views/topics.ts; Topic.test.ts keeps both the same.
import { Entity } from '../Entity.ts';
import { KidError } from '../KidError.ts';
import type { TopicProps, TopicStatus } from './types.ts';

// The topic for everything from before topics existed (migration v5) and for material without a topic name.
export const DEFAULT_TOPIC = 'Bisheriger Stoff';
// The kid reads these messages on the topic page: German.
export const TOPIC_GONE = 'Dieses Thema gibt es nicht mehr. Lade die Seite neu.';
export const NAME_NEEDED = 'Gib dem Thema einen Namen.';

// Two names are the same when they differ only in capitals or accents («unité» = «Unite»).
export const sameName = (a: string, b: string): boolean => a.localeCompare(b, 'de', { sensitivity: 'base' }) === 0;

// A topic name as it is saved: one line, single spaces, at most 40 characters.
export const cleanName = (name: unknown): string =>
  String(name ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);

type TopicLike = { id: string; mergedInto?: string };

// The live topic for an id (following merges), or undefined when there is none.
export function canonical<T extends TopicLike>(topics: readonly T[], id: string | undefined): T | undefined {
  let topic = id ? topics.find((t) => t.id === id) : undefined;
  for (let hops = 0; topic?.mergedInto && hops < 50; hops++) topic = topics.find((t) => t.id === topic!.mergedInto); // 50: never loop on a broken file
  return topic && !topic.mergedInto ? topic : undefined;
}

export class Topic extends Entity {
  #props: TopicProps;

  private constructor(props: TopicProps) {
    super(props.id);
    this.#props = props;
  }

  static restore(props: TopicProps): Topic {
    return new Topic(props);
  }

  static create(props: Omit<TopicProps, 'status' | 'mergedInto'>): Topic {
    return new Topic({
      id: props.id,
      subject: props.subject,
      name: props.name,
      status: 'active',
      created: props.created,
      ...(props.fromMaterial ? { fromMaterial: true } : {}),
    });
  }

  get state(): Readonly<TopicProps> {
    return this.#props;
  }

  get name(): string {
    return this.#props.name;
  }

  get subject(): string {
    return this.#props.subject;
  }

  get status(): TopicStatus {
    return this.#props.status;
  }

  get isLive(): boolean {
    return !this.#props.mergedInto;
  }

  get mergedInto(): string | undefined {
    return this.#props.mergedInto;
  }

  get fromMaterial(): boolean {
    return this.#props.fromMaterial === true;
  }

  rename(name: string): void {
    this.#props.name = name;
  }

  setStatus(status: TopicStatus): void {
    if (status !== 'active' && status !== 'done') throw new KidError('Ein Thema ist «aktuell» oder «abgeschlossen».');
    this.#props.status = status;
  }

  // New material for a closed topic: it is current again.
  reopen(): void {
    if (this.#props.status === 'done') this.#props.status = 'active';
  }

  // The kid decided about it: it is the kid's now and never goes away by itself.
  claim(): void {
    delete this.#props.fromMaterial;
  }

  mergeInto(intoId: string): void {
    this.#props.mergedInto = intoId;
  }
}
