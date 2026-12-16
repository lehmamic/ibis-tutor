import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { AVATAR_TIME_LIMIT_SECONDS, type AvatarAnswer } from '../../../shared/views/setup.ts';
import type { ClaudeReply, ClaudeTask, IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import type {
  ClaudeData,
  ExercisesPrompt,
  IClaudeWork,
  JobListener,
  LessonPrompt,
  MaterialAnswer,
  MaterialPrompt,
  ReferencePrompt,
  RevisionPrompt,
  SheetToDiagnose,
  SheetToRead,
  SourceSearchPrompt,
} from '../../application/abstractions/IClaudeWork.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import { KidError } from '../../domain/KidError.ts';
import type { Job } from '../../domain/material/types.ts';
import { safeSvg } from '../../domain/svg.ts';
import { jsonFromText, WEB_TOOLS } from '../claude/claude.ts';
import { materialInFolder, originalInFolder, savedMaterial } from '../material/FileMaterialStore.ts';
import { kidFolder } from '../persistence/storage.ts';
import { readScan } from '../worksheets/worksheetCheck.ts';
import { CHECK_TIME_MS, materialTime, NO_FILE_TIME_MS } from './pdfPages.ts';
import {
  AVATAR_INSTRUCTIONS,
  chosenText,
  DIAGNOSIS_INSTRUCTIONS,
  exercisesInstructions,
  LESSON_INSTRUCTIONS,
  LIBRARY_RULE,
  MATERIAL_INSTRUCTIONS,
  REFERENCE_INSTRUCTIONS,
  REVISION_INSTRUCTIONS,
  SOURCE_SEARCH_INSTRUCTIONS,
} from './prompts.ts';

export type JobToolAccess = { mcpConfig: object; tools: string[]; close: () => void };

export type JobTools = { openJob(kidId: string, jobId: string): Promise<JobToolAccess> };

export type ClaudeWorkDeps = {
  claude: IClaudeRunner;
  logger: ILogger;
  tools?: JobTools;
  searchRoot?: string;
};

export const SEARCH_TOOLS = [...WEB_TOOLS, 'Skill'];
export const SEARCH_TIME_MS = 5 * 60_000;
export const LESSON_TIME_MS = 10 * 60_000;
export const LESSON_TOOLS = ['Read', 'Skill'];

export const UNREADABLE_RESULT = 'Claude hat kein lesbares Ergebnis geliefert.';
export const UNREADABLE_PHOTO = 'Claude konnte das Foto nicht lesen.';

const listen = (listener: JobListener): Pick<ClaudeTask, 'signal' | 'onActivity'> => ({
  signal: listener.signal,
  onActivity: (activity) => void listener.record(activity),
});

function parsed(reply: ClaudeReply, unreadable: string): ClaudeData {
  const data = reply.ok ? jsonFromText(reply.text) : null;
  if (!data) throw new KidError(reply.ok ? unreadable : reply.error);
  return data;
}

export class ClaudeWork implements IClaudeWork {
  #avatar: AbortController | null = null;
  private readonly deps: ClaudeWorkDeps;

  constructor(deps: ClaudeWorkDeps) {
    this.deps = deps;
  }

  async drawAvatar(description: string, folder: string): Promise<AvatarAnswer> {
    this.#avatar?.abort();
    const drawing = new AbortController();
    this.#avatar = drawing;
    try {
      const result = await this.deps.claude.ask({
        kind: 'avatar',
        instructions: AVATAR_INSTRUCTIONS,
        prompt: 'Beschreibung: ' + String(description).slice(0, 300),
        folder,
        tools: [],
        effort: 'low',
        timeLimitMs: AVATAR_TIME_LIMIT_SECONDS * 1000,
        signal: drawing.signal,
      });
      if (!result.ok) return { ok: false, reason: result.reason };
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

  // Why the tools only during the call: the job token must not outlive the job's Claude process.
  async #withTools<T>(kidId: string, job: Job, ask: (mcp: ClaudeTask['mcp']) => Promise<T>): Promise<T> {
    const access = await this.deps.tools?.openJob(kidId, job.id);
    try {
      return await ask(access ? { config: access.mcpConfig, tools: access.tools } : undefined);
    } finally {
      access?.close();
    }
  }

  readMaterial(kidId: string, job: Job, material: MaterialPrompt, listener: JobListener): Promise<MaterialAnswer> {
    return this.#withTools(kidId, job, (mcp) => this.#readMaterial(kidId, job, material, listener, mcp));
  }

  async #readMaterial(
    kidId: string,
    job: Job,
    material: MaterialPrompt,
    listener: JobListener,
    mcp: ClaudeTask['mcp'],
  ): Promise<MaterialAnswer> {
    const { claude } = this.deps;
    const instructions = mcp ? MATERIAL_INSTRUCTIONS + ' ' + LIBRARY_RULE : MATERIAL_INSTRUCTIONS;
    const folder = kidFolder(kidId);
    const prompt = `${JSON.stringify(material.context)}${chosenText(job)}\n\n`;
    if (job.text) {
      const answer = await claude.ask({
        kind: 'material',
        instructions,
        prompt: `${prompt}Material as text (typed by the kid or the parents):\n${job.text}`,
        folder,
        tools: ['Skill'],
        timeLimitMs: NO_FILE_TIME_MS,
        ...(mcp ? { mcp } : {}),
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
    const list = paths.join('\n');
    const answer = await claude.ask({
      kind: 'material',
      instructions,
      prompt:
        paths.length > 1
          ? `${prompt}Files (uploaded together: one material, read all of them and give one answer):\n${list}`
          : `${prompt}File: ${list}`,
      folder,
      tools: ['Read', 'Skill'],
      timeLimitMs: materialTime(pages),
      ...(mcp ? { mcp } : {}),
      ...listen(listener),
    });
    return { answer: parsed(answer, UNREADABLE_RESULT), pages };
  }

  reviseRepresentation(kidId: string, job: Job, revision: RevisionPrompt, listener: JobListener): Promise<ClaudeData> {
    return this.#withTools(kidId, job, async (mcp) => {
      const { original, photo, material, ...task } = revision;
      const files = [
        ...(original ? [`Original crop of the exercise: ${originalInFolder(original)}`] : []),
        ...(photo ? [`Photo from the feedback: ${materialInFolder(photo)}`] : []),
        ...(material.length ? [`Pages the task came from: ${material.map(materialInFolder).join(', ')}`] : []),
      ];
      const answer = await this.deps.claude.ask({
        kind: 'representation',
        instructions: REVISION_INSTRUCTIONS,
        prompt: `${JSON.stringify(task)}\n\n${files.join('\n')}`,
        folder: kidFolder(kidId),
        tools: ['Read', 'Skill'],
        timeLimitMs: CHECK_TIME_MS * 2,
        ...(mcp ? { mcp } : {}),
        ...listen(listener),
      });
      return parsed(answer, UNREADABLE_RESULT);
    });
  }

  writeLesson(kidId: string, job: Job, prompt: LessonPrompt, listener: JobListener): Promise<ClaudeData> {
    return this.#writeBlocks(kidId, job, 'lesson', LESSON_INSTRUCTIONS, prompt, listener);
  }

  writeReference(kidId: string, job: Job, prompt: ReferencePrompt, listener: JobListener): Promise<ClaudeData> {
    return this.#writeBlocks(kidId, job, 'reference', REFERENCE_INSTRUCTIONS, prompt, listener);
  }

  // Why high effort: lessons written with medium effort get thin (teach); the job runs in the background anyway.
  #writeBlocks(
    kidId: string,
    job: Job,
    kind: 'lesson' | 'reference',
    instructions: string,
    prompt: LessonPrompt | ReferencePrompt,
    listener: JobListener,
  ): Promise<ClaudeData> {
    return this.#withTools(kidId, job, async (mcp) => {
      const sources = prompt.sources.map(({ files, ...source }) => ({ ...source, files: files.map(materialInFolder) }));
      const answer = await this.deps.claude.ask({
        kind,
        instructions,
        prompt: JSON.stringify({ ...prompt, sources }),
        folder: kidFolder(kidId),
        tools: LESSON_TOOLS,
        effort: 'high',
        timeLimitMs: LESSON_TIME_MS,
        ...(mcp ? { mcp } : {}),
        ...listen(listener),
      });
      return parsed(answer, UNREADABLE_RESULT);
    });
  }

  async makeExercises(kidId: string, exercises: ExercisesPrompt, listener: JobListener): Promise<ClaudeData> {
    const { age, ...prompt } = exercises;
    const answer = await this.deps.claude.ask({
      kind: 'exercises',
      instructions: exercisesInstructions(age, prompt.topic),
      prompt: JSON.stringify(prompt),
      folder: kidFolder(kidId),
      tools: ['Skill'],
      timeLimitMs: NO_FILE_TIME_MS,
      ...listen(listener),
    });
    return parsed(answer, UNREADABLE_RESULT);
  }

  async readWorksheet(kidId: string, sheet: SheetToRead, listener: JobListener): Promise<ClaudeData> {
    return parsed(await readScan(kidId, sheet, this.deps.claude, listen(listener)), UNREADABLE_PHOTO);
  }

  // Why an empty folder of its own: the search reads the internet, so its working folder holds nothing of the kid.
  async searchSources(prompt: SourceSearchPrompt, listener: JobListener): Promise<ClaudeData> {
    const root = this.deps.searchRoot ?? os.tmpdir();
    const folder = await fs.mkdtemp(path.join(root, 'ibis-tutor-search-'));
    try {
      const answer = await this.deps.claude.ask({
        kind: 'sourceSearch',
        instructions: SOURCE_SEARCH_INSTRUCTIONS,
        prompt: JSON.stringify(prompt),
        folder,
        tools: SEARCH_TOOLS,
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

  async diagnoseSheet(kidId: string, sheet: SheetToDiagnose, listener: JobListener): Promise<ClaudeData> {
    const answer = await this.deps.claude.ask({
      kind: 'sheetDiagnosis',
      instructions: DIAGNOSIS_INSTRUCTIONS,
      prompt: JSON.stringify({ tasks: sheet.tasks }),
      folder: kidFolder(kidId),
      tools: ['Skill'],
      timeLimitMs: CHECK_TIME_MS,
      ...listen(listener),
    });
    return parsed(answer, UNREADABLE_RESULT);
  }
}
