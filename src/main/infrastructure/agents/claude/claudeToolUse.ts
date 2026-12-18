import {
  type DescribedUse,
  fileUse,
  skillUse,
  type ToolUse,
  type ToolUseFolders,
  type ToolUseReader,
  toolUses,
} from '../shared/toolUse.ts';
import { type Block, blocksOf, field, skillOf } from './claudeActivity.ts';

function described(block: Block, folders: ToolUseFolders): DescribedUse | null {
  if (block.name === 'Read') return fileUse(field(block.input, 'file_path') ?? '', folders);
  return block.name === 'Skill' ? skillUse(skillOf(block.input)) : null;
}

export function toolUseReader(folders: ToolUseFolders, onUse: (use: ToolUse) => void): ToolUseReader {
  const uses = toolUses(onUse);
  return {
    read(event) {
      for (const block of blocksOf(event)) {
        if (event.type === 'assistant' && block.type === 'tool_use' && typeof block.id === 'string')
          uses.started(block.id, described(block, folders));
        if (event.type === 'user' && block.type === 'tool_result')
          uses.ended(block.tool_use_id, block.is_error !== true);
      }
    },
    counts: uses.counts,
  };
}
