import { Entity } from '../Entity.ts';
import type { TopicSecured } from './events.ts';
import type { TopicItems } from './itemGroups.ts';
import type { ItemStates } from './types.ts';

export type LearningStateFiles = { states: ItemStates };

export type ItemAnswer = { itemId: string; correct: boolean };

export type AnswerRound = {
  answers: readonly ItemAnswer[];
  topics: readonly TopicItems[];
  today: string;
  session?: string;
};

export class LearningStates extends Entity {
  #states: ItemStates;

  private constructor(kidId: string, states: ItemStates) {
    super(kidId);
    this.#states = { ...states };
  }

  static restore(kidId: string, states: ItemStates | null | undefined): LearningStates {
    return new LearningStates(kidId, states && typeof states === 'object' ? states : {});
  }

  get states(): ItemStates {
    return { ...this.#states };
  }

  record({ answers, topics, today, session }: AnswerRound): void {
    for (const group of topics) {
      const own = new Set(group.items.map((i) => i.id));
      const fresh = answers.filter((a) => own.has(a.itemId) && !this.#changedBy(a.itemId, session));
      if (!fresh.length) continue;
      const before = this.#isSecure(group, today);
      const changed = { ...this.#states };
      for (const { itemId, correct } of fresh)
        changed[itemId] = {
          ...group.method.afterAnswer(changed[itemId], { correct, today }),
          ...(session ? { session } : {}),
        };
      this.#states = changed;
      if (!before && this.#isSecure(group, today)) this.#tellSecured(group);
    }
  }

  // Why: a finish that was cut off runs again and must not count the same answers twice.
  #changedBy(itemId: string, session: string | undefined): boolean {
    return session !== undefined && this.#states[itemId]?.session === session;
  }

  #isSecure({ method, items }: TopicItems, today: string): boolean {
    return method.summary(items, this.#states, today).secure === items.length;
  }

  #tellSecured({ topic, method, items }: TopicItems): void {
    if (!topic) return;
    const event: TopicSecured = {
      type: 'TopicSecured',
      topicId: topic.id,
      name: topic.name,
      subject: topic.subject,
      items: items.length,
      method: method.name,
    };
    this.raise(event);
  }

  toFiles(): LearningStateFiles {
    return { states: this.states };
  }
}
