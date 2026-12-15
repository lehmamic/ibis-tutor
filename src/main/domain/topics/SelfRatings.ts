import { Entity } from '../Entity.ts';
import { liveLevels } from './scope.ts';
import { canonical } from './Topic.ts';
import { SELF_RATING_LEVELS, type SelfRating, type SelfRatingFile, type SelfRatingLevel } from './types.ts';

type TopicLike = { id: string; mergedInto?: string };

export type SelfRatingFiles = { ratings: SelfRatingFile };

export const isSelfRatingLevel = (x: unknown): x is SelfRatingLevel =>
  SELF_RATING_LEVELS.includes(x as SelfRatingLevel);

export class SelfRatings extends Entity {
  #ratings: SelfRatingFile;

  private constructor(kidId: string, ratings: SelfRatingFile) {
    super(kidId);
    this.#ratings = { ...ratings };
  }

  static restore(kidId: string, ratings: SelfRatingFile | null | undefined): SelfRatings {
    return new SelfRatings(kidId, ratings && typeof ratings === 'object' ? ratings : {});
  }

  toFiles(): SelfRatingFiles {
    return { ratings: { ...this.#ratings } };
  }

  // Why under the live topic: a rating kept under a merged id must count for the topic that took it over.
  all(topics: readonly TopicLike[]): Record<string, SelfRating> {
    return liveLevels(topics, this.#ratings);
  }

  of(topics: readonly TopicLike[], topicId: string): SelfRating | undefined {
    const live = canonical(topics, topicId)?.id ?? topicId;
    return this.all(topics)[live];
  }

  rate(
    levels: Record<string, unknown>,
    today: string,
    topics: readonly TopicLike[],
    allowed: readonly string[],
  ): Record<string, SelfRatingLevel> {
    const saved: Record<string, SelfRatingLevel> = {};
    for (const [given, level] of Object.entries(levels)) {
      const topic = canonical(topics, given)?.id;
      if (!topic || !allowed.includes(topic) || !isSelfRatingLevel(level)) continue;
      this.#ratings[topic] = { level, date: today };
      saved[topic] = level;
    }
    return saved;
  }
}
