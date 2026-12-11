import { TemplateCleaner } from './TemplateCleaner.ts';
import type { RepresentationTemplate } from './types.ts';

export { RepresentationError } from './RepresentationError.ts';
export { TEMPLATE_LIMITS } from './templateRules.ts';

export function cleanTemplate(x: unknown): RepresentationTemplate {
  return new TemplateCleaner().template(x);
}
