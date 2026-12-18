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
import { ITEM, NOTIFICATION } from './codexProtocol.ts';

const TOOLS: readonly unknown[] = [ITEM.appTool, ITEM.dynamicTool];
const COMPLETED = 'completed';

function described(item: Record<string, unknown>, folders: ToolUseFolders): DescribedUse | null {
  if (item.type !== ITEM.dynamicTool) return null;
  const file = textOf(objectOf(item.arguments).path);
  const skill = folders.store ? skillOf(file, folders.store) : undefined;
  return skill ? skillUse(skill) : fileUse(file, folders);
}

// Why real paths: the instructions name the real folders, so the calls name files below them.
export function codexToolUseReader({ folder, store }: ToolUseFolders, onUse: (use: ToolUse) => void): ToolUseReader {
  const folders = { folder: realPath(folder), store: store && realPath(store) };
  const uses = toolUses(onUse);
  return {
    read({ method, params }) {
      if (method !== NOTIFICATION.itemStarted && method !== NOTIFICATION.itemCompleted) return;
      const item = objectOf(objectOf(params).item);
      if (!TOOLS.includes(item.type)) return;
      uses.started(item.id, described(item, folders));
      if (method === NOTIFICATION.itemCompleted) uses.ended(item.id, item.status === COMPLETED);
    },
    counts: uses.counts,
  };
}
