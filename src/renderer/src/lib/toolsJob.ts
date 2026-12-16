import { type ToolsView } from '../../../shared/views/setup.ts';

export const pythonInstalling = (view: ToolsView | null): boolean => view?.job?.kind === 'python' && view.job.running;
