import { z } from 'zod';

import { KidError } from '../../../domain/KidError.ts';
import { isHomework } from '../../../domain/material/homework.ts';
import { JOB_NOT_FOUND } from '../../../domain/material/messages.ts';
import type { Job } from '../../../domain/material/types.ts';
import { liveScope, liveTopics } from '../../../domain/topics/scope.ts';
import { schoolWays } from '../../../domain/workspace/schoolWays.ts';
import type { IAgentWording } from '../../abstractions/IAgentWording.ts';
import type { MaterialPrompt } from '../../abstractions/IAgentWork.ts';
import type { MaterialOrder } from '../../abstractions/IAgentWork.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { knownLanguages } from '../../content/knownLanguages.ts';
import {
  LANGUAGE_RULE,
  LEARNER,
  LIBRARY_SECTION,
  LISTENING_RULE,
  mathsRule,
  SCHOOL_WAY_RULE,
} from '../../content/orderRules.ts';
import { kidId } from '../../schemas.ts';
import { homeworkRules } from '../homeworkOrder.ts';
import type { JobDeps } from '../JobDeps.ts';
import { JOB_ID } from '../jobSchemas.ts';

const materialRules = (w: IAgentWording) =>
  `You help in a learning app for ${LEARNER}. Use the skill «${w.skill('material')}». ` +
  "Find the subject (one of the kid's subjects), the topic (one of the subject's topics, or a name for a new one), the tags and the learning goal the material fits, and make words and exercises. " +
  LANGUAGE_RULE +
  LISTENING_RULE +
  mathsRule(w) +
  SCHOOL_WAY_RULE +
  `Answer ${w.jsonOnly}, in the format of the skill. ` +
  'Never copy names, addresses, e-mails or other private details of the kid or the family.';

const libraryRule = (w: IAgentWording) =>
  `For every figure follow the skill «${w.skill('representations')}», section "${LIBRARY_SECTION}": search the library with find_representations first and use an approved template; build a new one only when none fits, check it with draw_representation against the exercise on the photo (at most three rounds) and give every task from a photo its «original». `;

export function chosenText(job: Job): string {
  if (!job.chosen || !(job.subjectId || job.suggestedSubject)) return '';
  const subject = job.subjectId
    ? `subject «${job.subject}» (${job.subjectId})`
    : `a new subject «${job.suggestedSubject}»`;
  const topic =
    job.chosen !== 'topic'
      ? ''
      : job.topicId
        ? ` and the topic ${job.topicId}`
        : job.suggestedTopic
          ? ` and a new topic «${job.suggestedTopic}»`
          : '';
  return `\n\nThe kid chose this for the ${subject}${topic}. Use ${topic ? 'them' : 'it'} as they are; find only the rest.`;
}

export function materialOrder(job: Job, context: MaterialPrompt['context']): MaterialOrder {
  const head = `${JSON.stringify(context)}${chosenText(job)}\n\n`;
  return {
    instructions: (w, library) => {
      if (isHomework(job)) return homeworkRules(w);
      return library ? materialRules(w) + ' ' + libraryRule(w) : materialRules(w);
    },
    fromText: (text) => `${head}Material as text (typed by the kid or the parents):\n${text}`,
    fromFiles: (paths) =>
      paths.length > 1
        ? `${head}Files (uploaded together: one material, read all of them and give one answer):\n${paths.join('\n')}`
        : `${head}File: ${paths.join('\n')}`,
  };
}

export const FILE_GONE = 'Die Datei ist nicht mehr da. Lade sie bitte nochmals hoch.';

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const GetMaterialPromptQuery = defineQuery<MaterialPrompt>()('GetMaterialPrompt', schema);

type Deps = Pick<JobDeps, 'jobs' | 'subjects' | 'topics' | 'goals' | 'materials' | 'notes'>;

export class GetMaterialPromptQueryHandler implements RequestHandler<Input, MaterialPrompt> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<MaterialPrompt> {
    const job = await this.deps.jobs.read(kidId, jobId);
    if (!job) throw new KidError(JOB_NOT_FOUND);
    const [subjects, book, goalBook, notes] = await Promise.all([
      this.deps.subjects.read(kidId),
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.notes.read(kidId),
    ]);
    const all = book.list();
    const goals = goalBook.goals.map((g) => g.state).filter((g) => g.status === 'active');
    const context: MaterialPrompt['context'] = {
      subjects: subjects.list().map((s) => {
        const ways = schoolWays(notes.list(), all, { subjectId: s.id });
        return { id: s.id, name: s.name, ...knownLanguages(s.languages), ...(ways.length ? { schoolWays: ways } : {}) };
      }),
      // Why: merged topics are only pointers, Claude must never see them.
      topics: liveTopics(all).map((t) => ({
        id: t.id,
        subject: t.subject,
        name: t.name,
        ...(t.status === 'done' ? { done: true as const } : {}),
      })),
      goals: goals.map((g) => {
        // Why `all`, not the live topics: a merged id must lead on to the topic it went into.
        const topicIds = liveScope(all, g.scope.topicIds);
        return {
          id: g.id,
          title: g.title,
          subject: g.subject,
          date: g.targetDate,
          ...(topicIds.length ? { topicIds } : {}),
          ...(g.scope.limit ? { limit: g.scope.limit.text } : {}),
          ...(g.aim ? { aim: g.aim } : {}),
        };
      }),
    };
    return {
      context,
      files: job.text ? [] : await this.#files(kidId, job),
      order: materialOrder(job, context),
    };
  }

  async #files(kidId: string, job: Job): Promise<string[]> {
    const entry = job.materialId
      ? (await this.deps.materials.list(kidId)).find((e) => e.id === job.materialId)
      : undefined;
    const files = entry?.files.length ? entry.files : job.file ? [job.file] : [];
    if (!files.length) throw new KidError(FILE_GONE);
    return files;
  }
}
