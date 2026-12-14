import { AVATAR_TIME_LIMIT_SECONDS, type AvatarAnswer } from '../../../shared/views/setup.ts';
import type { ClaudeReply, ClaudeTask, IClaudeRunner } from '../../application/abstractions/IClaudeRunner.ts';
import type {
  ClaudeData,
  ExercisesPrompt,
  IClaudeWork,
  JobListener,
  MaterialAnswer,
  MaterialPrompt,
  SheetToDiagnose,
  SheetToRead,
} from '../../application/abstractions/IClaudeWork.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import { KidError } from '../../domain/KidError.ts';
import type { Job } from '../../domain/material/types.ts';
import { safeSvg } from '../../domain/svg.ts';
import { jsonFromText } from '../claude/claude.ts';
import { savedMaterial } from '../material/FileMaterialStore.ts';
import { kidFolder } from '../persistence/storage.ts';
import { readScan } from '../worksheets/worksheetCheck.ts';
import { CHECK_TIME_MS, materialTime, NO_FILE_TIME_MS } from './pdfPages.ts';
import {
  AVATAR_INSTRUCTIONS,
  chosenText,
  DIAGNOSIS_INSTRUCTIONS,
  exercisesInstructions,
  MATERIAL_INSTRUCTIONS,
} from './prompts.ts';

export type ClaudeWorkDeps = {
  claude: IClaudeRunner;
  logger: ILogger;
};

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
    const list = paths.join('\n');
    const answer = await claude.ask({
      kind: 'material',
      instructions: MATERIAL_INSTRUCTIONS,
      prompt:
        paths.length > 1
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
      timeLimitMs: NO_FILE_TIME_MS,
      ...listen(listener),
    });
    return parsed(answer, UNREADABLE_RESULT);
  }

  async readWorksheet(kidId: string, sheet: SheetToRead, listener: JobListener): Promise<ClaudeData> {
    return parsed(await readScan(kidId, sheet, this.deps.claude, listen(listener)), UNREADABLE_PHOTO);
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
