import { AddTopicCommand } from '../../src/main/application/topics/commands/AddTopic.ts';
import { MergeTopicsCommand } from '../../src/main/application/topics/commands/MergeTopics.ts';
import { MoveMaterialCommand } from '../../src/main/application/topics/commands/MoveMaterial.ts';
import { RenameTopicCommand } from '../../src/main/application/topics/commands/RenameTopic.ts';
import { SetTopicStatusCommand } from '../../src/main/application/topics/commands/SetTopicStatus.ts';
import { GetPracticeScopeQuery } from '../../src/main/application/topics/queries/GetPracticeScope.ts';
import type { TopicProps, TopicStatus } from '../../src/main/domain/topics/types.ts';
import { mediatorFor } from '../../src/main/presentation/compositionRoot.ts';

const kid = mediatorFor('kid');

export const addTopic = (kidId: string, subjectId: string, name: string) =>
  kid.send(AddTopicCommand, { kidId, subjectId, name });

export async function updateTopic(
  kidId: string,
  topicId: string,
  change: { name?: string; status?: TopicStatus },
): Promise<TopicProps> {
  let topic: TopicProps | undefined;
  if (change.name !== undefined) topic = await kid.send(RenameTopicCommand, { kidId, topicId, name: change.name });
  if (change.status !== undefined)
    topic = await kid.send(SetTopicStatusCommand, { kidId, topicId, status: change.status });
  if (!topic) throw new Error('Nothing to change');
  return topic;
}

export const mergeTopic = (kidId: string, topicId: string, intoId: string) =>
  kid.send(MergeTopicsCommand, { kidId, topicId, intoId });

export const moveMaterial = (kidId: string, materialId: string, topicId: string) =>
  kid.send(MoveMaterialCommand, { kidId, materialId, topicId });

export const practiceScope = (
  kidId: string,
  subjectId: string,
  ask: { stepId?: string; topicId?: string; goalId?: string },
) => mediatorFor('app').send(GetPracticeScopeQuery, { kidId, subjectId, ...ask });
