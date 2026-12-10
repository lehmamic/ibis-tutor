// An event handler's test sits next to it and implements no handler.
import { test } from "node:test";
import { GoalsFollowTopicMerge } from "./GoalsFollowTopicMerge.ts";

test("GoalsFollowTopicMerge", () => {
  void GoalsFollowTopicMerge;
});
