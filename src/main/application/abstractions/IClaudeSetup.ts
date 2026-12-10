// IClaudeSetup.ts – Claude Code and Python for the skills on this computer: checking, installing, logging in.
import type { ToolsView } from '../../../shared/views/setup.ts';

export interface IClaudeSetup {
  view(): ToolsView;
  check(): Promise<ToolsView>;
  install(): ToolsView;
  login(): ToolsView;
  sendCode(code: string): ToolsView;
  openLoginPage(): void;
  cancel(): ToolsView;
  installPython(): Promise<ToolsView>;
  xcode(): Promise<ToolsView>;
  openPythonDownload(): void;
  terminal(kind: 'install' | 'login'): Promise<ToolsView>;
}
