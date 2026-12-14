import type { DomainEvent } from '../DomainEvent.ts';

export interface TopicSecured extends DomainEvent {
  type: 'TopicSecured';
  topicId: string;
  name: string;
  subject: string;
  items: number;
  method: string;
}

export type MethodEvent = TopicSecured;
