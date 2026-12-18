import { type ToolsView } from '../../../shared/views/setup.ts';
import { activeAgentOf, agentNotReady, agentsChecked } from './agentState.ts';

export type StartOfApp = { fresh: boolean; firstStart: boolean };

const pythonNotReady = ({ python }: ToolsView): boolean => python.state === 'missing' || python.state === 'noPackages';

// Why: after the first start the app does not wait for the check; a problem shows in Ibis' panel instead.
export const setupIsOpen = ({ fresh, firstStart }: StartOfApp): boolean => fresh || firstStart;

export function setupDecision(view: ToolsView | null, start: StartOfApp): 'unknown' | 'show' | 'done' {
  if (!setupIsOpen(start)) return 'done';
  if (!view || !agentsChecked(view) || view.python.state === 'checking') return 'unknown';
  return start.fresh || agentNotReady(activeAgentOf(view)) || pythonNotReady(view) ? 'show' : 'done';
}
