import { Entity } from '../Entity.ts';
import type { TopicSecured } from './events.ts';
import type { TopicItems } from './itemGroups.ts';
import { FIRST_BOX } from './streakRule.ts';
import type { ItemState, ItemStates, LearningProgress } from './types.ts';

// Why the highest box: an item that falls back and climbs again was learned before; only a new height is progress.
const topOf = (state: ItemState | undefined): number => Math.max(state?.box ?? FIRST_BOX, state?.top ?? FIRST_BOX);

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

  record({ answers, topics, today, session }: AnswerRound): LearningProgress {
    let boxMoves = 0;
    let newlySecure = 0;
    const securedTopicIds: string[] = [];
    for (const group of topics) {
      const own = new Set(group.items.map((i) => i.id));
      const fresh = answers.filter((a) => own.has(a.itemId) && !this.#changedBy(a.itemId, session));
      if (!fresh.length) continue;
      const before = this.#secureCount(group, today);
      const earlier = { ...this.#states };
      const changed = { ...this.#states };
      for (const { itemId, correct } of fresh) {
        const next = group.method.afterAnswer(changed[itemId], { correct, today });
        const top = topOf(changed[itemId]);
        changed[itemId] = { ...next, ...(top > next.box ? { top } : {}), ...(session ? { session } : {}) };
      }
      this.#states = changed;
      for (const item of group.items.filter((i) => fresh.some((a) => a.itemId === i.id))) {
        const gain = Math.max(0, changed[item.id].box - topOf(earlier[item.id]));
        boxMoves += gain;
        if (gain && this.#secureCount({ ...group, items: [item] }, today)) newlySecure++;
      }
      const after = this.#secureCount(group, today);
      if (before < group.items.length && after === group.items.length) {
        if (group.topic) securedTopicIds.push(group.topic.id);
        this.#tellSecured(group);
      }
    }
    return { boxMoves, newlySecure, securedTopicIds, secureWords: this.#secureWords(topics, today) };
  }

  // Why: a finish that was cut off runs again and must not count the same answers twice.
  #changedBy(itemId: string, session: string | undefined): boolean {
    return session !== undefined && this.#states[itemId]?.session === session;
  }

  #secureCount({ method, items }: TopicItems, today: string): number {
    return method.summary(items, this.#states, today).secure;
  }

  #secureWords(topics: readonly TopicItems[], today: string): number {
    return topics.reduce(
      (n, { method, items }) =>
        n +
        method.summary(
          // Why without the heard ones: «10 Wörter sicher» counts words, not the ways a word is practised.
          items.filter((i) => i.kind === 'word' && !i.heardWordId),
          this.#states,
          today,
        ).secure,
      0,
    );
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
