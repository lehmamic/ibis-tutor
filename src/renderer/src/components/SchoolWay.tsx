import { SCHOOL_WAY_INTRO } from '../../../shared/views/workspace.ts';
import { Icon, NotebookPen } from './Icon.tsx';

export function SchoolWay({ way }: { way?: string }) {
  if (!way) return null;
  return (
    <span>
      <Icon of={NotebookPen} size={16} /> <b>{SCHOOL_WAY_INTRO}</b> {way}
    </span>
  );
}
