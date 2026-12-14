import { Entity } from '../Entity.ts';
import { KidError } from '../KidError.ts';
import type { TopicEvent } from './events.ts';
import { canonical, cleanName, DEFAULT_TOPIC, NAME_NEEDED, sameName, Topic, TOPIC_GONE } from './Topic.ts';
import type { TopicOrigin, TopicProps, TopicStatus } from './types.ts';

export type TopicFiles = { topics: TopicProps[] };

export type NewTopic = { id: string; created: string };

export type LeaveOutcome = 'stays' | 'merged' | 'removed';

export class TopicBook extends Entity {
  #topics: Topic[];

  private constructor(kidId: string, topics: TopicProps[]) {
    super(kidId);
    this.#topics = topics.map(Topic.restore);
  }

  static restore(kidId: string, topics: TopicProps[]): TopicBook {
    return new TopicBook(kidId, topics);
  }

  list(): TopicProps[] {
    return this.#topics.map((t) => ({ ...t.state }));
  }

  toFiles(): TopicFiles {
    return { topics: this.list() };
  }

  canonical(id: string | undefined): Topic | undefined {
    return canonical(this.#topics, id);
  }

  sameAs(topic: Topic, id: string | undefined): boolean {
    return this.canonical(id) === topic;
  }

  live(): Topic[] {
    return this.#topics.filter((t) => t.isLive);
  }

  keepsSubject(subjectId: string): boolean {
    return this.#topics.some((t) => t.subject === subjectId && t.isLive && !t.fromMaterial);
  }

  dropSubject(subjectId: string): void {
    this.#topics = this.#topics.filter((t) => t.subject !== subjectId);
  }

  named(subject: string, name: string, except?: Topic): Topic | undefined {
    return this.live().find((t) => t !== except && t.subject === subject && sameName(t.name, name));
  }

  #found(id: string | undefined): Topic {
    const topic = this.canonical(id);
    if (!topic) throw new KidError(TOPIC_GONE);
    return topic;
  }

  #freeName(subject: string, name: unknown, except?: Topic): string {
    const clean = cleanName(name);
    if (!clean) throw new KidError(NAME_NEEDED);
    if (this.named(subject, clean, except)) throw new KidError(`Das Thema «${clean}» gibt es schon.`);
    return clean;
  }

  add(subject: string, name: unknown, fresh: NewTopic): Topic {
    const clean = this.#freeName(subject, name);
    const topic = Topic.create({ id: fresh.id, subject, name: clean, created: fresh.created });
    this.#topics.push(topic);
    this.#tell({ type: 'TopicAdded', topicId: topic.id, name: clean, subject });
    return topic;
  }

  // Why its own event tells nothing: the goal's event names the new topics, and the approval tells about the
  // material.
  findOrAdd(subject: string, name: unknown, origin: Exclude<TopicOrigin, 'kid'>, fresh: NewTopic): Topic {
    const clean = cleanName(name) || (origin === 'material' ? DEFAULT_TOPIC : '');
    if (!clean) throw new KidError(NAME_NEEDED);
    const found = this.named(subject, clean);
    if (found) {
      if (origin === 'material') found.reopen();
      return found;
    }
    const topic = Topic.create({
      id: fresh.id,
      subject,
      name: clean,
      created: fresh.created,
      fromMaterial: origin === 'material',
    });
    this.#topics.push(topic);
    return topic;
  }

  rename(id: string, name: unknown): Topic {
    const topic = this.#found(id);
    const before = topic.name;
    topic.rename(this.#freeName(topic.subject, name, topic));
    topic.claim();
    this.#tell({ type: 'TopicRenamed', topicId: topic.id, before, name: topic.name, status: topic.status });
    return topic;
  }

  setStatus(id: string, status: TopicStatus): Topic {
    const topic = this.#found(id);
    topic.setStatus(status);
    topic.claim();
    this.#tell({ type: 'TopicStatusChanged', topicId: topic.id, name: topic.name, status });
    return topic;
  }

  proposeMethod(id: string, method: string): 'set' | 'parentsChose' {
    const topic = this.#found(id);
    if (topic.methodBy === 'parents') return 'parentsChose';
    topic.useMethod(method, 'ibis');
    return 'set';
  }

  setMethod(id: string, method: { id: string; name: string }): Topic {
    const topic = this.#found(id);
    topic.useMethod(method.id, 'parents');
    this.#tell({ type: 'TopicMethodChanged', topicId: topic.id, name: topic.name, method: method.name });
    return topic;
  }

  addObjectives(id: string | undefined, lines: readonly unknown[]): void {
    this.canonical(id)?.addObjectives(lines);
  }

  reopen(id: string | undefined): void {
    this.canonical(id)?.reopen();
  }

  merge(fromId: string, intoId: string): { from: Topic; into: Topic } {
    const from = this.#found(fromId);
    const into = this.#found(intoId);
    if (from === into) throw new KidError('Ein Thema kann nicht in sich selbst aufgehen.');
    if (from.subject !== into.subject) throw new KidError('Nur Themen im gleichen Fach lassen sich zusammenführen.');
    from.mergeInto(into.id);
    into.addObjectives(from.objectives);
    into.claim();
    if (from.status === 'active') into.setStatus('active');
    this.#tell({
      type: 'TopicMerged',
      fromId: from.id,
      fromName: from.name,
      intoId: into.id,
      intoName: into.name,
      reason: 'kid',
    });
    return { from, into };
  }

  materialMoved(materialId: string, topicId: string, fromTopicId: string | undefined): void {
    this.#tell({ type: 'MaterialMoved', materialId, topicId, ...(fromTopicId ? { fromTopicId } : {}) });
  }

  leaving(id: string | undefined): Topic | undefined {
    const topic = this.canonical(id);
    if (!topic?.fromMaterial) return undefined;
    if (this.#topics.some((t) => t.mergedInto === topic.id && !t.fromMaterial)) return undefined;
    return topic;
  }

  leave(topic: Topic, chosen: boolean, movedTo: string | undefined): LeaveOutcome {
    if (chosen) {
      const into = this.canonical(movedTo);
      if (!into || into === topic || into.subject !== topic.subject) return 'stays';
      topic.mergeInto(into.id);
      into.addObjectives(topic.objectives);
      this.#tell({
        type: 'TopicMerged',
        fromId: topic.id,
        fromName: topic.name,
        intoId: into.id,
        intoName: into.name,
        reason: 'materialLeft',
      });
      return 'merged';
    }
    const gone = this.#topics.filter((t) => t === topic || (t.fromMaterial && this.sameAs(topic, t.id)));
    this.#topics = this.#topics.filter((t) => !gone.includes(t));
    this.#tell({
      type: 'TopicRemoved',
      topicId: topic.id,
      name: topic.name,
      removed: gone.filter((t) => t !== topic).map((t) => t.id),
    });
    return 'removed';
  }

  #tell(event: TopicEvent): void {
    this.raise(event);
  }
}
