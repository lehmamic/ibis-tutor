import type { ClaudeTestResult, ToolsView } from '../../../shared/views/setup.ts';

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
  test(): Promise<ClaudeTestResult>;
}
