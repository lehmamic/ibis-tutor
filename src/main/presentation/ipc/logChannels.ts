import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { OpenLogCommand } from '../../application/logging/commands/OpenLog.ts';
import { ReportRendererErrorCommand } from '../../application/logging/commands/ReportRendererError.ts';
import { SaveLogCommand } from '../../application/logging/commands/SaveLog.ts';
import { fields, type Register } from './channels.ts';

export function registerLogChannels(register: Register, mediator: Mediator): void {
  register('log:renderer', (report) => mediator.send(ReportRendererErrorCommand, fields(report)));
  register('log:open', () => mediator.send(OpenLogCommand, {}));
  register('log:save', () => mediator.send(SaveLogCommand, {}));
}
