import { kidScene } from './kidScene.ts';
import { resolveRepresentation } from './resolve.ts';
import { cleanTemplate } from './template.ts';
import type { KidScene, ParamValues } from './types.ts';

export const ONLY_SHOWS = 'A model only shows something: leave answers out.';

export function modelScene(template: unknown, values: unknown): KidScene {
  const scene = resolveRepresentation({ template: cleanTemplate(template), values: values as ParamValues });
  if (scene.fields.length) throw new Error(ONLY_SHOWS);
  return kidScene(scene, false);
}
