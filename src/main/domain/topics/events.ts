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

export interface TopicMethodChanged extends DomainEvent {
  type: 'TopicMethodChanged';
  topicId: string;
  name: string;
  method: string;
}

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

export interface TopicRemoved extends DomainEvent {
  type: 'TopicRemoved';
  topicId: string;
  name: string;
  removed: string[];
}

export type TopicEvent =
  TopicAdded | TopicRenamed | TopicStatusChanged | TopicMethodChanged | TopicMerged | MaterialMoved | TopicRemoved;
