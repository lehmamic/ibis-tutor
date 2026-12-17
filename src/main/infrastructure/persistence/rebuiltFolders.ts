// Why: the app writes these folders again at every start (skillStore.ts), and the «.venv» links inside would break a
// copy on a drive without links. claude-plugin stays listed because the backup runs before migration 023 removes it.
export const REBUILT_FOLDERS: ReadonlySet<string> = new Set(['agent-skills', 'claude-plugin']);
