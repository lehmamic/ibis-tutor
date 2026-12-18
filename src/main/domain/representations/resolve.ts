import { own } from './expressionSyntax.ts';
import { RepresentationError } from './RepresentationError.ts';
import { SceneCache } from './SceneCache.ts';
import { SceneResolver } from './SceneResolver.ts';
import { cleanTemplate } from './template.ts';
import type { Param, ParamValues, Representation, Scene } from './types.ts';

export { onCircle, SCENE_LIMITS } from './geometry.ts';

const MAX_CACHED_SCENES = 2000;
const cachedScenes = new SceneCache(MAX_CACHED_SCENES);

export function checkValues(params: Readonly<Record<string, Param>>, values: unknown): ParamValues {
  if (!values || typeof values !== 'object' || Array.isArray(values))
    throw new RepresentationError('"values" must be an object with a value for every param.');
  const given = values as Record<string, unknown>;
  for (const key of Object.keys(given))
    if (!own(params, key)) throw new RepresentationError(`values.${key}: the template has no such param.`);
  return Object.fromEntries(
    Object.entries(params).map(([name, p]) => [name, checkValue(p, given[name], `values.${name}`)]),
  );
}

function checkValue(p: Param, v: unknown, where: string): number | string | readonly number[] {
  if (p.type === 'text') {
    if (typeof v !== 'string' || v.length > p.max || /[<>]/.test(v))
      throw new RepresentationError(`${where} must be a text of at most ${p.max} characters without < or >.`);
    if (p.options && !p.options.includes(v))
      throw new RepresentationError(`${where} must be one of ${p.options.join(', ')}.`);
    return v;
  }
  const one = (n: unknown, at: string) => {
    if (typeof n !== 'number' || !Number.isFinite(n)) throw new RepresentationError(`${at} must be a number.`);
    if (n < p.min - 1e-9 || n > p.max + 1e-9) throw new RepresentationError(`${at} must be from ${p.min} to ${p.max}.`);
    if (p.step && Math.abs((n - p.min) / p.step - Math.round((n - p.min) / p.step)) > 1e-6)
      throw new RepresentationError(`${at} must be ${p.min} plus a multiple of ${p.step}.`);
    return n;
  };
  if (p.type === 'number') return one(v, where);
  if (!Array.isArray(v) || v.length < p.count[0] || v.length > p.count[1])
    throw new RepresentationError(`${where} must be a list of ${p.count[0]} to ${p.count[1]} numbers.`);
  return v.map((n, i) => one(n, `${where}[${i}]`));
}

export function resolveRepresentation(representation: Representation): Scene {
  const values = checkValues(representation.template.params, representation.values);
  return new SceneResolver().scene(representation.template, values);
}

export function sceneOf(representation: unknown): Scene | null {
  if (!representation || typeof representation !== 'object') return null;
  const { template, values } = representation as { template?: unknown; values?: unknown };
  return cachedScenes.get(JSON.stringify([template, values]), () => sceneOrNull(template, values));
}

function sceneOrNull(template: unknown, values: unknown): Scene | null {
  try {
    return resolveRepresentation({ template: cleanTemplate(template), values: values as ParamValues });
  } catch (e) {
    // Why silent: a stored template that no longer resolves is shown without its figure instead of breaking the page.
    if (e instanceof RepresentationError) return null;
    throw e;
  }
}
