import { KidError } from '../../domain/KidError.ts';

export function checkTopicId(id: string): string {
  // Why a KidError: a broken id is a topic that is not there, and the kid reads it on the topic page.
  if (!/^[a-z0-9-]{1,60}$/.test(id)) throw new KidError('Dieses Thema gibt es nicht.');
  return id;
}
