import fs from 'node:fs/promises';
import path from 'node:path';

import { AVATAR_TIME_LIMIT_SECONDS, type AvatarAnswer } from '../../../shared/views/setup.ts';
import type { ClaudeReply, ClaudeTask, IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import type {
  ClaudeData,
  ExercisesPrompt,
  IClaudeWork,
  JobListener,
  MaterialAnswer,
  MaterialPrompt,
  SheetToRead,
} from '../../application/abstractions/IClaudeWork.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import { KidError } from '../../domain/KidError.ts';
import type { Job } from '../../domain/material/types.ts';
import { safeSvg } from '../../domain/svg.ts';
import { jsonFromText } from '../claude/claude.ts';
import { materialPages } from '../material/FileMaterialStore.ts';
import { kidFolder } from '../persistence/storage.ts';
import { readScan } from '../worksheets/worksheetCheck.ts';
import { materialTime } from './pdfPages.ts';
import { AVATAR_INSTRUCTIONS, chosenText, exercisesInstructions, MATERIAL_INSTRUCTIONS } from './prompts.ts';

export type ClaudeWorkDeps = {
  claude: IClaudeRunner;
  logger: ILogger;
};

export const UNREADABLE_RESULT = 'Claude hat kein lesbares Ergebnis geliefert.';
export const UNREADABLE_PHOTO = 'Claude konnte das Foto nicht lesen.';

const listen = ({ signal, record }: JobListener): Pick<ClaudeTask, 'signal' | 'onActivity'> => ({
  signal,
  onActivity: (activity) => void record(activity),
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

  async readMaterial(
    kidId: string,
    job: Job,
    material: MaterialPrompt,
    listener: JobListener,
  ): Promise<MaterialAnswer> {
    const { claude } = this.deps;
    const folder = kidFolder(kidId);
    const prompt = `${JSON.stringify(material.context)}${chosenText(job)}\n\n`;
    if (job.text) {
      const answer = await claude.ask({
        kind: 'material',
        instructions: MATERIAL_INSTRUCTIONS,
        prompt: `${prompt}Material as text (typed by the kid or the parents):\n${job.text}`,
        folder,
        tools: ['Skill'],
        ...listen(listener),
      });
      return { answer: parsed(answer, UNREADABLE_RESULT), pages: 1 };
    }
    const files = material.files.map((f) => path.basename(f));
    for (const file of files) {
      try {
        await fs.access(path.join(folder, 'material', file));
      } catch {
        throw new KidError(
          files.length > 1
            ? 'Eine der Dateien ist nicht mehr da. Lade das Material bitte nochmals hoch.'
            : 'Die Datei ist nicht mehr da. Lade sie bitte nochmals hoch.',
        );
      }
    }
    const pages = await materialPages(kidId, files);
    await listener.record({ type: 'files', files, pages });
    const list = files.map((f) => 'material/' + f).join('\n');
    const answer = await claude.ask({
      kind: 'material',
      instructions: MATERIAL_INSTRUCTIONS,
      prompt:
        files.length > 1
          ? `${prompt}Files (uploaded together: one material, read all of them and give one answer):\n${list}`
          : `${prompt}File: ${list}`,
      folder,
      tools: ['Read', 'Skill'],
      timeLimitMs: materialTime(pages),
      ...listen(listener),
    });
    return { answer: parsed(answer, UNREADABLE_RESULT), pages };
  }

  async makeExercises(kidId: string, exercises: ExercisesPrompt, listener: JobListener): Promise<ClaudeData> {
    const { age, ...prompt } = exercises;
    const answer = await this.deps.claude.ask({
      kind: 'exercises',
      instructions: exercisesInstructions(age, prompt.topic),
      prompt: JSON.stringify(prompt),
      folder: kidFolder(kidId),
      tools: ['Skill'],
      ...listen(listener),
    });
    return parsed(answer, UNREADABLE_RESULT);
  }

  async readWorksheet(kidId: string, sheet: SheetToRead, listener: JobListener): Promise<ClaudeData> {
    return parsed(await readScan(kidId, sheet, this.deps.claude, listen(listener)), UNREADABLE_PHOTO);
  }
}
