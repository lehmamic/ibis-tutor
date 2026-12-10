// TopicBook.ts – All topics of one kid: the rules that span topics (a name is unique among the live topics of a
// subject, a merge stays in one subject, an id leads to the live topic) and the domain events they raise.
import { Entity } from '../Entity.ts';
import { KidError } from '../KidError.ts';
import type { TopicEvent } from './events.ts';
import { canonical, cleanName, DEFAULT_TOPIC, NAME_NEEDED, sameName, Topic, TOPIC_GONE } from './Topic.ts';
import type { TopicOrigin, TopicProps, TopicStatus } from './types.ts';

export type TopicFiles = { topics: TopicProps[] };

export type NewTopic = { id: string; created: string };

// What happens to a topic Ibis made once its material left (moved, corrected to another subject, withdrawn, rejected).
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

  // Every topic, merged ones included, as saved.
  list(): TopicProps[] {
    return this.#topics.map((t) => ({ ...t.state }));
  }

  toFiles(): TopicFiles {
    return { topics: this.list() };
  }

  // The live topic an id stands for (following merges).
  canonical(id: string | undefined): Topic | undefined {
    return canonical(this.#topics, id);
  }

  // Do these ids stand for the same live topic?
  sameAs(topic: Topic, id: string | undefined): boolean {
    return this.canonical(id) === topic;
  }

  live(): Topic[] {
    return this.#topics.filter((t) => t.isLive);
  }

  // Did the kid make or decide about a topic of the subject (one Ibis made only leads the material)? Then it stays.
  keepsSubject(subjectId: string): boolean {
    return this.#topics.some((t) => t.subject === subjectId && t.isLive && !t.fromMaterial);
  }

  // A subject went away: its topics go with it (merged ones too).
  dropSubject(subjectId: string): void {
    this.#topics = this.#topics.filter((t) => t.subject !== subjectId);
  }

  // The live topic with this name in the subject.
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

  // The kid adds a topic on the subject page: the name must be new in the subject.
  add(subject: string, name: unknown, fresh: NewTopic): Topic {
    const clean = this.#freeName(subject, name);
    const topic = Topic.create({ id: fresh.id, subject, name: clean, created: fresh.created });
    this.#topics.push(topic);
    this.#tell({ type: 'TopicAdded', topicId: topic.id, name: clean, subject });
    return topic;
  }

  // A topic named in the goal form or for approved material: the live topic of that name, else a new one. Its own
  // event tells nothing: the goal's event names the new topics, and the approval tells about the material.
  // Material always gets a topic (DEFAULT_TOPIC), and a closed topic it comes into is current again.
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

  // Done: only for repeating. Active: current again.
  setStatus(id: string, status: TopicStatus): Topic {
    const topic = this.#found(id);
    topic.setStatus(status);
    topic.claim();
    this.#tell({ type: 'TopicStatusChanged', topicId: topic.id, name: topic.name, status });
    return topic;
  }

  // New material came into the topic: a closed topic is current again.
  reopen(id: string | undefined): void {
    this.canonical(id)?.reopen();
  }

  // Merge a topic into another one of the same subject. The old topic stays as a pointer (mergedInto). What was
  // current stays current in the topic it went into, and the kid decided about that one, so it is the kid's now.
  merge(fromId: string, intoId: string): { from: Topic; into: Topic } {
    const from = this.#found(fromId);
    const into = this.#found(intoId);
    if (from === into) throw new KidError('Ein Thema kann nicht in sich selbst aufgehen.');
    if (from.subject !== into.subject) throw new KidError('Nur Themen im gleichen Fach lassen sich zusammenführen.');
    from.mergeInto(into.id);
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

  // One material went to another topic.
  materialMoved(materialId: string, topicId: string, fromTopicId: string | undefined): void {
    this.#tell({ type: 'MaterialMoved', materialId, topicId, ...(fromTopicId ? { fromTopicId } : {}) });
  }

  // The topic a material left, if it may go away now: Ibis made it (fromMaterial) and no topic of the kid went into
  // it (also before a merge cleared fromMaterial: the kid decided about it). Whether content still uses it is asked
  // outside (leave runs only when nothing does).
  leaving(id: string | undefined): Topic | undefined {
    const topic = this.canonical(id);
    if (!topic?.fromMaterial) return undefined;
    if (this.#topics.some((t) => t.mergedInto === topic.id && !t.fromMaterial)) return undefined;
    return topic;
  }

  // The one rule for a topic whose material left and that no content uses any more:
  //  • a learning goal or an open step is about it (chosen): with a topic of the same subject the material went to
  //    (movedTo), it goes into that one like a merge (goals and steps follow TopicMerged); else it stays.
  //  • else it is removed, together with the topics Ibis merged into it earlier (they only led to it).
  leave(topic: Topic, chosen: boolean, movedTo: string | undefined): LeaveOutcome {
    if (chosen) {
      const into = this.canonical(movedTo);
      if (!into || into === topic || into.subject !== topic.subject) return 'stays';
      topic.mergeInto(into.id);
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
