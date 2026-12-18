import { realPath } from '../../skills/scratch.ts';
import { objectOf, textOf } from '../shared/jsonFields.ts';
import { skillOf } from '../shared/skillFile.ts';
import {
  type DescribedUse,
  fileUse,
  skillUse,
  type ToolUse,
  type ToolUseFolders,
  type ToolUseReader,
  toolUses,
} from '../shared/toolUse.ts';
import { READ_FILE } from './agyArgs.ts';

function described(step: Record<string, unknown>, folders: ToolUseFolders): DescribedUse | null {
  if (step.tool_name !== READ_FILE) return null;
  const file = textOf(objectOf(objectOf(step.tool_info).parameters).Path);
  const skill = folders.store ? skillOf(file, folders.store) : undefined;
  return skill ? skillUse(skill) : fileUse(file, folders);
}

// Why real paths: the adapter hands agy the real folders, so its events name files below them.
export function agyToolUseReader({ folder, store }: ToolUseFolders, onUse: (use: ToolUse) => void): ToolUseReader {
  const folders = { folder: realPath(folder), store: store && realPath(store) };
  const uses = toolUses(onUse);
  return {
    read(event) {
      const step = objectOf(event.step_update);
      if (step.step_type !== 'tool') return;
      uses.started(step.step_index, described(step, folders));
      if (step.state !== 'ACTIVE') uses.ended(step.step_index, step.state === 'DONE');
    },
    counts: uses.counts,
  };
}
