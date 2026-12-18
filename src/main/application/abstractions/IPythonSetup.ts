import type { ToolsView } from '../../../shared/views/setup.ts';

export interface IPythonSetup {
  install(): Promise<ToolsView>;
  xcode(): Promise<ToolsView>;
  openDownload(): void;
}
