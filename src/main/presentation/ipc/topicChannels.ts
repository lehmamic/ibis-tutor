// topicChannels.ts – The topics:* channels of the window. Each one only sends its command or query; checks, locks,
// saving and events happen in the behaviors (ADR-002).
import type { Mediator } from "../../application/abstractions/Mediator.ts";
import { AddTopicCommand } from "../../application/topics/commands/AddTopic.ts";
import { MergeTopicsCommand } from "../../application/topics/commands/MergeTopics.ts";
import { MoveMaterialCommand } from "../../application/topics/commands/MoveMaterial.ts";
import { RenameTopicCommand } from "../../application/topics/commands/RenameTopic.ts";
import { SetTopicStatusCommand } from "../../application/topics/commands/SetTopicStatus.ts";
import { GetTopicStatsQuery } from "../../application/topics/queries/GetTopicStats.ts";
import type { Register } from "./goalChannels.ts";

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields => (value && typeof value === "object" ? (value as Fields) : {});
// The kid id is checked by the command's schema (ValidationBehavior); here it only gets its type.
const id = (value: unknown) => value as string;

export function registerTopicChannels(register: Register, mediator: Mediator): void {
  register("topics:add", (kidId, subjectId, name) => mediator.send(AddTopicCommand, { kidId: id(kidId), subjectId, name }));
  // The window sends a new name or a new status, never both (the rename dialog, the status button).
  register("topics:update", (kidId, topicId, change) => {
    const { name, status } = fields(change);
    return name !== undefined
      ? mediator.send(RenameTopicCommand, { kidId: id(kidId), topicId, name })
      : mediator.send(SetTopicStatusCommand, { kidId: id(kidId), topicId, status });
  });
  register("topics:merge", async (kidId, topicId, intoId) => {
    await mediator.send(MergeTopicsCommand, { kidId: id(kidId), topicId, intoId });
    return true;
  });
  register("topics:moveMaterial", async (kidId, materialId, topicId) => {
    await mediator.send(MoveMaterialCommand, { kidId: id(kidId), materialId, topicId });
    return true;
  });
  register("topics:stats", (kidId) => mediator.send(GetTopicStatsQuery, { kidId: id(kidId) }));
}
