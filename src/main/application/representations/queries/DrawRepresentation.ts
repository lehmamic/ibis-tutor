import { z } from 'zod';

import { cleanCropBox, CROP_LIMITS } from '../../../domain/representations/cropBox.ts';
import { materialFileName } from '../../../domain/representations/linkTemplates.ts';
import { resolveRepresentation } from '../../../domain/representations/resolve.ts';
import { cleanTemplate } from '../../../domain/representations/template.ts';
import type { ParamValues } from '../../../domain/representations/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId, token } from '../../schemas.ts';
import type { RepresentationDeps } from '../RepresentationDeps.ts';

export const MAX_DRAW_ROUNDS = 3;
const MAX_FILE = 120;
const BAD_BOX =
  'original.box must lie on the page, be at least 3 % wide and high and at most 60 % high (only the exercise).';

export const drawRepresentationArgs = {
  template: z.looseObject({}).describe('The template in the representation language.'),
  values: z.looseObject({}).describe('A value for every param of the template.'),
  original: z
    .object({
      file: z
        .string()
        .max(MAX_FILE)
        .describe(
          'The material file name without the folder, or in a revision the stored crop of the task (originals/…, no box).',
        ),
      box: z
        .object({
          x: z.number().min(0).max(1),
          y: z.number().min(0).max(1),
          w: z.number().min(0).max(1),
          h: z.number().min(0).max(CROP_LIMITS.maxHeight),
        })
        .refine((box) => cleanCropBox(box) !== null, BAD_BOX)
        .describe(
          'The exercise on the page in fractions of width and height; only the exercise, never the head of the sheet.',
        )
        .optional(),
    })
    .optional(),
};

const schema = z.object({ kidId, token, ...drawRepresentationArgs });
type Input = z.output<typeof schema>;

export type DrawnImage = { data: string; mimeType: 'image/png' };
export type Drawing = { text: string; images: DrawnImage[] };

export const DrawRepresentationQuery = defineQuery<Drawing>()('DrawRepresentation', schema);

type Deps = Pick<RepresentationDeps, 'images' | 'sessions' | 'jobs' | 'content' | 'material'>;
type Original = NonNullable<Input['original']>;

const png = (bytes: Uint8Array): DrawnImage => ({
  data: btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')),
  mimeType: 'image/png',
});

export class DrawRepresentationQueryHandler implements RequestHandler<Input, Drawing> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, token, template, values, original }: Input): Promise<Drawing> {
    const episode = this.deps.sessions.job(token, kidId);
    const clean = cleanTemplate(template);
    const scene = resolveRepresentation({ template: clean, values: values as ParamValues });
    const crop = original ? await this.#crop(kidId, episode.jobId, original) : null;
    const round = episode.drawn(clean.name);
    if (round > MAX_DRAW_ROUNDS)
      throw new Error(
        `Template "${clean.name}" was drawn ${MAX_DRAW_ROUNDS} times already. Stop correcting: answer with the best version.`,
      );
    const images = [png(await this.deps.images.draw(scene))];
    if (crop) images.push(png(crop));
    const left = MAX_DRAW_ROUNDS - round;
    return {
      text:
        `Round ${round} of ${MAX_DRAW_ROUNDS}. The first image is the template drawn with the values` +
        (crop ? '; the second is the exercise cut from the photo. Compare them with the fidelity checklist.' : '.') +
        (original && !crop ? ' The photo could not be cut; compare with your own reading of the page.' : '') +
        (left ? '' : ' This was the last round.'),
      images,
    };
  }

  // Why before the round counts: a refused original is Claude's mistake about the files, not a drawing round.
  async #crop(kidId: string, jobId: string, original: Original): Promise<Uint8Array | null> {
    const job = await this.deps.jobs.read(kidId, jobId);
    const revision = job?.kind === 'representation' ? job.revision : undefined;
    const stored = revision ? (await this.deps.content.read(kidId)).task(revision.taskId)?.original : undefined;
    if (stored && original.file.split('/').pop() === stored) return this.deps.material.originalBytes(kidId, stored);
    const files = revision ? (revision.files ?? []) : (job?.run?.files.map((f) => f.file) ?? []);
    const file = materialFileName(original.file);
    if (!files.includes(file)) {
      const choices = [...files, ...(stored ? [`originals/${stored}`] : [])];
      throw new Error(`original.file must be one of the job's files: ${choices.join(', ') || 'none'}.`);
    }
    if (!original.box) throw new Error('original.box is needed to cut the exercise from a page or photo.');
    return this.deps.images.crop(kidId, file, original.box);
  }
}
