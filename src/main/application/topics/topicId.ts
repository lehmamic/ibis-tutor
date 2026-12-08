// topicId.ts – A topic id from the window or from Ibis. A broken one is a topic that is not there (German: the
// kid reads it on the topic page).
import { KidError } from "../../domain/KidError.ts";

export function checkTopicId(id: string): string {
  if (!/^[a-z0-9-]{1,60}$/.test(id)) throw new KidError("Dieses Thema gibt es nicht.");
  return id;
}
