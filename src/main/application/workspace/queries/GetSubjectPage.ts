import { z } from 'zod';

import type { SubjectPageView, WorkspaceTopic } from '../../../../shared/views/workspace.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { mockExamRunning } from '../../lessons/mockExam.ts';
import { kidId, requiredText } from '../../schemas.ts';
import { subjectWorkspace } from '../workspace.ts';
import type { WorkspaceDeps } from '../WorkspaceDeps.ts';

const schema = z.object({ kidId, subjectId: requiredText(20) });
type Input = z.output<typeof schema>;

export const GetSubjectPageQuery = defineQuery<SubjectPageView>()('GetSubjectPage', schema);

const topicView = ({ id, name, objectives, sources }: WorkspaceTopic) => ({ id, name, objectives, sources });

// Why no glossary during a mock exam: the kid works without help, so the definitions stay in the main process.
export class GetSubjectPageQueryHandler implements RequestHandler<Input, SubjectPageView> {
  private readonly deps: WorkspaceDeps;

  constructor(deps: WorkspaceDeps) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId }: Input): Promise<SubjectPageView> {
    const [ws, mockExam] = await Promise.all([
      subjectWorkspace(this.deps, kidId, subjectId, 'active'),
      mockExamRunning(this.deps, kidId),
    ]);
    return {
      mission: ws.mission,
      missionPostponed: ws.missionPostponed,
      gaps: ws.gaps,
      finds: ws.finds,
      topics: ws.topics.map(topicView),
      sourcesWithoutTopic: ws.sourcesWithoutTopic,
      glossary: mockExam ? [] : ws.glossary.map(({ id, term, definition }) => ({ id, term, definition })),
      records: ws.records.map(({ number, kind, title, text, topicIds }) => ({ number, kind, title, text, topicIds })),
      contacts: ws.contacts.map(({ id, role, name }) => ({ id, role, name })),
      notes: ws.notes.filter((n) => n.by === 'ibis' && n.subject === subjectId).map(({ id, text }) => ({ id, text })),
      mockExam,
    };
  }
}
