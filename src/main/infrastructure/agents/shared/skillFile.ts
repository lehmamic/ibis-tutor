import path from 'node:path';

import { AGENT_SKILLS } from '../skillStore.ts';

export function skillOf(file: string, store: string): string | undefined {
  const [name, skillFile, ...deeper] = path.relative(path.join(store, AGENT_SKILLS), file).split(path.sep);
  return skillFile === 'SKILL.md' && !deeper.length ? name : undefined;
}
