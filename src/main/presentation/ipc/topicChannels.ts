import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { AddTopicCommand } from '../../application/topics/commands/AddTopic.ts';
import { MergeTopicsCommand } from '../../application/topics/commands/MergeTopics.ts';
import { MoveMaterialCommand } from '../../application/topics/commands/MoveMaterial.ts';
import { RenameTopicCommand } from '../../application/topics/commands/RenameTopic.ts';
import { SetTopicMethodCommand } from '../../application/topics/commands/SetTopicMethod.ts';
import { SetTopicStatusCommand } from '../../application/topics/commands/SetTopicStatus.ts';
import { GetContentCountsQuery } from '../../application/topics/queries/GetContentCounts.ts';
import { GetPracticeScopesQuery } from '../../application/topics/queries/GetPracticeScopes.ts';
import { GetTopicDetailsQuery } from '../../application/topics/queries/GetTopicDetails.ts';
import { GetTopicsQuery } from '../../application/topics/queries/GetTopics.ts';
import { GetTopicStatsQuery } from '../../application/topics/queries/GetTopicStats.ts';
import { id, type Register } from './channels.ts';

export function registerTopicChannels(register: Register, mediator: Mediator): void {
  register('topics:add', (kidId, subjectId, name) =>
    mediator.send(AddTopicCommand, { kidId: id(kidId), subjectId, name }),
  );
  register('topics:rename', (kidId, topicId, name) =>
    mediator.send(RenameTopicCommand, { kidId: id(kidId), topicId, name }),
  );
  register('topics:setStatus', (kidId, topicId, status) =>
    mediator.send(SetTopicStatusCommand, { kidId: id(kidId), topicId, status }),
  );
  register('topics:setMethod', (kidId, topicId, method) =>
    mediator.send(SetTopicMethodCommand, { kidId: id(kidId), topicId, method: method as string }),
  );
  register('topics:merge', async (kidId, topicId, intoId) => {
    await mediator.send(MergeTopicsCommand, { kidId: id(kidId), topicId, intoId });
    return true;
  });
  register('topics:moveMaterial', async (kidId, materialId, topicId) => {
    await mediator.send(MoveMaterialCommand, { kidId: id(kidId), materialId, topicId });
    return true;
  });
  register('topics:stats', (kidId) => mediator.send(GetTopicStatsQuery, { kidId: id(kidId) }));
  register('content:counts', (kidId) => mediator.send(GetContentCountsQuery, { kidId: id(kidId) }));
  register('topics:details', (kidId, topicId) => mediator.send(GetTopicDetailsQuery, { kidId: id(kidId), topicId }));
  register('topics:list', (kidId) => mediator.send(GetTopicsQuery, { kidId: id(kidId) }));
  register('topics:scopes', (kidId) => mediator.send(GetPracticeScopesQuery, { kidId: id(kidId) }));
}
