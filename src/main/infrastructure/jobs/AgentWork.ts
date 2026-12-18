import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { AVATAR_TIME_LIMIT_SECONDS, type AvatarAnswer } from '../../../shared/views/setup.ts';
import type {
  AgentAccess,
  AgentReply,
  AgentTask,
  AppToolAccess,
  AppToolName,
  IAgent,
} from '../../application/abstractions/IAgent.ts';
import type {
  AgentData,
  AvatarOrder,
  ExercisesPrompt,
  IAgentWork,
  JobListener,
  LessonPrompt,
  MaterialAnswer,
  MaterialPrompt,
  ReferencePrompt,
  RevisionPrompt,
  SheetToDiagnose,
  SheetToRead,
  SourceSearchPrompt,
} from '../../application/abstractions/IAgentWork.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import { KidError } from '../../domain/KidError.ts';
import type { Job } from '../../domain/material/types.ts';
import { safeSvg } from '../../domain/svg.ts';
import { materialInFolder, originalInFolder, savedMaterial } from '../material/FileMaterialStore.ts';
import { kidFolder } from '../persistence/storage.ts';
import { readScan } from '../worksheets/worksheetCheck.ts';
import { jsonFromText } from './jsonFromText.ts';
import { CHECK_TIME_MS, materialTime, NO_FILE_TIME_MS } from './pdfPages.ts';

export type JobToolAccess = { appTools: AppToolAccess; close: () => void };

export type JobTools = {
  openJob(kidId: string, jobId: string, tools?: readonly AppToolName[]): Promise<JobToolAccess>;
};

const SCRIPTS_ONLY: readonly AppToolName[] = [];

export type AgentWorkDeps = {
  agent: IAgent;
  logger: ILogger;
  tools?: JobTools;
  searchRoot?: string;
};

export const SEARCH_ACCESS: AgentAccess = { web: true, skills: true };
export const SKILLS_ACCESS: AgentAccess = { skills: true, skillScripts: true };
export const FILES_ACCESS: AgentAccess = { readFiles: true, ...SKILLS_ACCESS };
export const SEARCH_TIME_MS = 5 * 60_000;
export const LESSON_TIME_MS = 10 * 60_000;

export const UNREADABLE_RESULT = 'Claude hat kein lesbares Ergebnis geliefert.';
export const UNREADABLE_PHOTO = 'Claude konnte das Foto nicht lesen.';

export const listen = (listener: JobListener): Pick<AgentTask, 'jobId' | 'signal' | 'onEvent'> => ({
  jobId: listener.jobId,
  signal: listener.signal,
  onEvent: (event) => {
    if (event.type === 'activity') void listener.record(event.activity);
  },
});

const withAppTools = (access: AgentAccess, appTools: AppToolAccess | undefined): AgentAccess =>
  appTools ? { ...access, appTools } : access;

function parsed(reply: AgentReply, unreadable: string): AgentData {
  const data = reply.ok ? jsonFromText(reply.text) : null;
  if (!data) throw new KidError(reply.ok ? unreadable : reply.error);
  return data;
}

export class AgentWork implements IAgentWork {
  #avatar: AbortController | null = null;
  private readonly deps: AgentWorkDeps;

  constructor(deps: AgentWorkDeps) {
    this.deps = deps;
  }

  async drawAvatar(order: AvatarOrder, folder: string): Promise<AvatarAnswer> {
    this.#avatar?.abort();
    const drawing = new AbortController();
    this.#avatar = drawing;
    try {
      const result = await this.deps.agent.ask({
        kind: 'avatar',
        instructions: order.instructions,
        prompt: order.prompt,
        folder,
        effort: 'low',
        timeLimitMs: AVATAR_TIME_LIMIT_SECONDS * 1000,
        signal: drawing.signal,
      });
      if (!result.ok) return { ok: false, reason: result.setup ?? result.kind };
      const svg = safeSvg(result.text);
      if (svg) return { ok: true, svg };
      this.deps.logger.warn('claude', 'avatar.badAnswer', { length: result.text.length });
      return { ok: false, reason: 'badAnswer' };
    } finally {
      if (this.#avatar === drawing) this.#avatar = null;
    }
  }

  cancelAvatar(): void {
    this.#avatar?.abort();
  }

  // Why the tools only during the call: the job token must not outlive the job's agent process.
  async #withTools<T>(
    kidId: string,
    job: Pick<Job, 'id'>,
    ask: (appTools: AppToolAccess | undefined) => Promise<T>,
    tools?: readonly AppToolName[],
  ): Promise<T> {
    const access = await this.deps.tools?.openJob(kidId, job.id, tools);
    try {
      return await ask(access?.appTools);
    } finally {
      access?.close();
    }
  }

  // Why an episode of its own: the skill scripts run through the app tool, which needs a live token.
  #withScripts<T>(kidId: string, ask: (appTools: AppToolAccess | undefined) => Promise<T>): Promise<T> {
    return this.#withTools(kidId, { id: randomUUID() }, ask, SCRIPTS_ONLY);
  }

  readMaterial(kidId: string, job: Job, material: MaterialPrompt, listener: JobListener): Promise<MaterialAnswer> {
    return this.#withTools(kidId, job, (appTools) => this.#readMaterial(kidId, job, material, listener, appTools));
  }

  async #readMaterial(
    kidId: string,
    job: Job,
    material: MaterialPrompt,
    listener: JobListener,
    appTools: AppToolAccess | undefined,
  ): Promise<MaterialAnswer> {
    const { agent } = this.deps;
    const instructions = material.order.instructions(agent.wording, !!appTools);
    const folder = kidFolder(kidId);
    if (job.text) {
      const answer = await agent.ask({
        kind: 'material',
        instructions,
        prompt: material.order.fromText(job.text),
        folder,
        access: withAppTools(SKILLS_ACCESS, appTools),
        timeLimitMs: NO_FILE_TIME_MS,
        ...listen(listener),
      });
      return { answer: parsed(answer, UNREADABLE_RESULT), pages: 1 };
    }
    const saved = await savedMaterial(kidId, material.files);
    if (!saved)
      throw new KidError(
        material.files.length > 1
          ? 'Eine der Dateien ist nicht mehr da. Lade das Material bitte nochmals hoch.'
          : 'Die Datei ist nicht mehr da. Lade sie bitte nochmals hoch.',
      );
    const { files, paths, pages } = saved;
    await listener.record({ type: 'files', files, pages });
    const answer = await agent.ask({
      kind: 'material',
      instructions,
      prompt: material.order.fromFiles(paths),
      folder,
      access: withAppTools(FILES_ACCESS, appTools),
      timeLimitMs: materialTime(pages),
      ...listen(listener),
    });
    return { answer: parsed(answer, UNREADABLE_RESULT), pages };
  }

  reviseRepresentation(kidId: string, job: Job, revision: RevisionPrompt, listener: JobListener): Promise<AgentData> {
    return this.#withTools(kidId, job, async (appTools) => {
      const { order, original, photo, material, ...task } = revision;
      const files = order.files({
        ...(original ? { original: originalInFolder(original) } : {}),
        ...(photo ? { photo: materialInFolder(photo) } : {}),
        material: material.map(materialInFolder),
      });
      const answer = await this.deps.agent.ask({
        kind: 'representation',
        instructions: order.instructions(this.deps.agent.wording),
        prompt: `${JSON.stringify(task)}\n\n${files.join('\n')}`,
        folder: kidFolder(kidId),
        access: withAppTools(FILES_ACCESS, appTools),
        timeLimitMs: CHECK_TIME_MS * 2,
        ...listen(listener),
      });
      return parsed(answer, UNREADABLE_RESULT);
    });
  }

  writeLesson(kidId: string, job: Job, prompt: LessonPrompt, listener: JobListener): Promise<AgentData> {
    return this.#writeBlocks(kidId, job, 'lesson', prompt, listener);
  }

  writeReference(kidId: string, job: Job, prompt: ReferencePrompt, listener: JobListener): Promise<AgentData> {
    return this.#writeBlocks(kidId, job, 'reference', prompt, listener);
  }

  // Why high effort: lessons written with medium effort get thin (teach); the job runs in the background anyway.
  #writeBlocks(
    kidId: string,
    job: Job,
    kind: 'lesson' | 'reference',
    { order, schoolWayPhotos, ...prompt }: LessonPrompt | ReferencePrompt,
    listener: JobListener,
  ): Promise<AgentData> {
    return this.#withTools(kidId, job, async (appTools) => {
      const sources = prompt.sources.map(({ files, ...source }) => ({ ...source, files: files.map(materialInFolder) }));
      const answer = await this.deps.agent.ask({
        kind,
        instructions: order(this.deps.agent.wording),
        prompt: JSON.stringify({
          ...prompt,
          sources,
          ...(schoolWayPhotos ? { schoolWayPhotos: schoolWayPhotos.map(materialInFolder) } : {}),
        }),
        folder: kidFolder(kidId),
        access: withAppTools(FILES_ACCESS, appTools),
        effort: 'high',
        timeLimitMs: LESSON_TIME_MS,
        ...listen(listener),
      });
      return parsed(answer, UNREADABLE_RESULT);
    });
  }

  makeExercises(kidId: string, exercises: ExercisesPrompt, listener: JobListener): Promise<AgentData> {
    const { age: _age, order, ...prompt } = exercises;
    return this.#withScripts(kidId, async (appTools) => {
      const answer = await this.deps.agent.ask({
        kind: 'exercises',
        instructions: order(this.deps.agent.wording),
        prompt: JSON.stringify(prompt),
        folder: kidFolder(kidId),
        access: withAppTools(SKILLS_ACCESS, appTools),
        timeLimitMs: NO_FILE_TIME_MS,
        ...listen(listener),
      });
      return parsed(answer, UNREADABLE_RESULT);
    });
  }

  readWorksheet(kidId: string, sheet: SheetToRead, listener: JobListener): Promise<AgentData> {
    return this.#withScripts(kidId, async (appTools) =>
      parsed(
        await readScan(kidId, sheet, this.deps.agent, listen(listener), appTools, (files, pages) =>
          listener.record({ type: 'files', files, pages }),
        ),
        UNREADABLE_PHOTO,
      ),
    );
  }

  // Why an empty folder of its own: the search reads the internet, so its working folder holds nothing of the kid.
  async searchSources({ order, ...prompt }: SourceSearchPrompt, listener: JobListener): Promise<AgentData> {
    const root = this.deps.searchRoot ?? os.tmpdir();
    const folder = await fs.mkdtemp(path.join(root, 'ibis-tutor-search-'));
    try {
      const answer = await this.deps.agent.ask({
        kind: 'sourceSearch',
        instructions: order(this.deps.agent.wording),
        prompt: JSON.stringify(prompt),
        folder,
        access: SEARCH_ACCESS,
        timeLimitMs: SEARCH_TIME_MS,
        ...listen(listener),
      });
      return parsed(answer, UNREADABLE_RESULT);
    } finally {
      await fs
        .rm(folder, { recursive: true, force: true })
        .catch((e: unknown) => this.deps.logger.warn('claude', 'search.folderNotRemoved', {}, e));
    }
  }

  diagnoseSheet(
    kidId: string,
    { order, sheetId: _sheetId, ...prompt }: SheetToDiagnose,
    listener: JobListener,
  ): Promise<AgentData> {
    return this.#withScripts(kidId, async (appTools) => {
      const answer = await this.deps.agent.ask({
        kind: 'sheetDiagnosis',
        instructions: order(this.deps.agent.wording),
        prompt: JSON.stringify(prompt),
        folder: kidFolder(kidId),
        access: withAppTools(SKILLS_ACCESS, appTools),
        timeLimitMs: CHECK_TIME_MS,
        ...listen(listener),
      });
      return parsed(answer, UNREADABLE_RESULT);
    });
  }
}
