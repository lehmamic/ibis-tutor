// events.ts – What happens to topics. The event log turns each into one English sentence for Ibis.
import type { DomainEvent } from '../DomainEvent.ts';
import type { TopicStatus } from './types.ts';

export interface TopicAdded extends DomainEvent {
  type: 'TopicAdded';
  topicId: string;
  name: string;
  subject: string;
}

export interface TopicRenamed extends DomainEvent {
  type: 'TopicRenamed';
  topicId: string;
  before: string;
  name: string;
  status: TopicStatus;
}

export interface TopicStatusChanged extends DomainEvent {
  type: 'TopicStatusChanged';
  topicId: string;
  name: string;
  status: TopicStatus;
}

// "kid": the kid merged two topics. "materialLeft": a topic Ibis made lost its material and went into the topic
// the material went to, because a goal or a step is about it.
export interface TopicMerged extends DomainEvent {
  type: 'TopicMerged';
  fromId: string;
  fromName: string;
  intoId: string;
  intoName: string;
  reason: 'kid' | 'materialLeft';
}

export interface MaterialMoved extends DomainEvent {
  type: 'MaterialMoved';
  materialId: string;
  topicId: string;
  fromTopicId?: string;
}

// A topic Ibis made lost its last material; removed lists the topics Ibis merged into it before, which go too.
export interface TopicRemoved extends DomainEvent {
  type: 'TopicRemoved';
  topicId: string;
  name: string;
  removed: string[];
}

export type TopicEvent = TopicAdded | TopicRenamed | TopicStatusChanged | TopicMerged | MaterialMoved | TopicRemoved;
