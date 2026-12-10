import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { MarkStartupCommand } from '../../application/logging/commands/MarkStartup.ts';
import { OpenLogCommand } from '../../application/logging/commands/OpenLog.ts';
import { OpenLogViewerCommand } from '../../application/logging/commands/OpenLogViewer.ts';
import { ReportRendererErrorCommand } from '../../application/logging/commands/ReportRendererError.ts';
import { SaveLogCommand } from '../../application/logging/commands/SaveLog.ts';
import { ReadLogQuery } from '../../application/logging/queries/ReadLog.ts';
import { fields, type Register, sendFromWindow } from './channels.ts';

export function registerLogChannels(register: Register, mediator: Mediator): void {
  register('log:renderer', (report) => mediator.send(ReportRendererErrorCommand, fields(report)));
  register('log:open', () => mediator.send(OpenLogCommand, {}));
  register('log:save', () => mediator.send(SaveLogCommand, {}));
  register('log:viewer', () => mediator.send(OpenLogViewerCommand, {}));
  register('log:read', (request) => sendFromWindow(mediator, ReadLogQuery, fields(request)));
  register('log:startup', (mark) => sendFromWindow(mediator, MarkStartupCommand, { mark }));
}
