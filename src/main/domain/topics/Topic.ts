import { Entity } from '../Entity.ts';
import { KidError } from '../KidError.ts';
import type { TopicProps, TopicStatus } from './types.ts';

// Why this topic: content from before topics existed (migration v5) and material without a topic name need one.
export const DEFAULT_TOPIC = 'Bisheriger Stoff';
export const TOPIC_GONE = 'Dieses Thema gibt es nicht mehr. Lade die Seite neu.';
export const NAME_NEEDED = 'Gib dem Thema einen Namen.';

export const sameName = (a: string, b: string): boolean => a.localeCompare(b, 'de', { sensitivity: 'base' }) === 0;

export const cleanName = (name: unknown): string =>
  String(name ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);

type TopicLike = { id: string; mergedInto?: string };

// Why a limit: a broken file could hold a cycle of mergedInto, and canonical must never loop on it.
const MAX_MERGE_HOPS = 50;

// Why the same helpers twice: the window has them in src/shared/views/topics.ts; Topic.test.ts keeps both equal.
export function canonical<T extends TopicLike>(topics: readonly T[], id: string | undefined): T | undefined {
  let topic = id ? topics.find((t) => t.id === id) : undefined;
  for (let hops = 0; topic?.mergedInto && hops < MAX_MERGE_HOPS; hops++)
    topic = topics.find((t) => t.id === topic!.mergedInto);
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

  reopen(): void {
    if (this.#props.status === 'done') this.#props.status = 'active';
  }

  claim(): void {
    delete this.#props.fromMaterial;
  }

  mergeInto(intoId: string): void {
    this.#props.mergedInto = intoId;
  }
}
