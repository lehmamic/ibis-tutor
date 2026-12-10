import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AddTopicCommand } from '../../application/topics/commands/AddTopic.ts';
import { MergeTopicsCommand } from '../../application/topics/commands/MergeTopics.ts';
import { MoveMaterialCommand } from '../../application/topics/commands/MoveMaterial.ts';
import { RenameTopicCommand } from '../../application/topics/commands/RenameTopic.ts';
import { SetTopicStatusCommand } from '../../application/topics/commands/SetTopicStatus.ts';
import { GetPracticeScopesQuery } from '../../application/topics/queries/GetPracticeScopes.ts';
import { GetTopicsQuery } from '../../application/topics/queries/GetTopics.ts';
import { GetTopicStatsQuery } from '../../application/topics/queries/GetTopicStats.ts';
import { fields, id, type Register } from './channels.ts';

export function registerTopicChannels(register: Register, mediator: Mediator): void {
  register('topics:add', (kidId, subjectId, name) =>
    mediator.send(AddTopicCommand, { kidId: id(kidId), subjectId, name }),
  );
  // Why: the window sends a new name or a new status, never both, so a name alone decides.
  register('topics:update', (kidId, topicId, change) => {
    const { name, status } = fields(change);
    return name !== undefined
      ? mediator.send(RenameTopicCommand, { kidId: id(kidId), topicId, name })
      : mediator.send(SetTopicStatusCommand, { kidId: id(kidId), topicId, status });
  });
  register('topics:merge', async (kidId, topicId, intoId) => {
    await mediator.send(MergeTopicsCommand, { kidId: id(kidId), topicId, intoId });
    return true;
  });
  register('topics:moveMaterial', async (kidId, materialId, topicId) => {
    await mediator.send(MoveMaterialCommand, { kidId: id(kidId), materialId, topicId });
    return true;
  });
  register('topics:stats', (kidId) => mediator.send(GetTopicStatsQuery, { kidId: id(kidId) }));
  register('topics:list', (kidId) => mediator.send(GetTopicsQuery, { kidId: id(kidId) }));
  register('topics:scopes', (kidId) => mediator.send(GetPracticeScopesQuery, { kidId: id(kidId) }));
}
