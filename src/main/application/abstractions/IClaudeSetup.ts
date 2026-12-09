// IClaudeSetup.ts – Claude Code and Python for the skills on this computer: checking, installing, logging in.
import type { ToolsView } from "../../../shared/views/setup.ts";

export interface IClaudeSetup {
  view(): ToolsView;
  check(): Promise<ToolsView>;
  install(): Promise<ToolsView>;
  login(): Promise<ToolsView>;
  sendCode(code: string): Promise<ToolsView>;
  openLoginPage(): void;
  cancel(): Promise<ToolsView>;
  installPython(): Promise<ToolsView>;
  xcode(): Promise<ToolsView>;
  openPythonDownload(): void;
  terminal(kind: "install" | "login"): Promise<ToolsView>;
}
