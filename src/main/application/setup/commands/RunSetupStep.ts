// RunSetupStep.ts – One step of setting up Claude Code on this computer: install, log in (and send the code from the
// login page), Python for the skills, Apple's command line tools, or the same in the Terminal. They use the
// parents' Claude account, so they are for the parents once there is a password (before the very first password
// nobody can unlock). Opening python.org is open to everyone.
import { z } from 'zod';

import type { ToolsView } from '../../../../shared/views/setup.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { text } from '../../schemas.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const STEPS = [
  'install',
  'login',
  'code',
  'openLogin',
  'cancel',
  'python',
  'xcode',
  'pythonDownload',
  'terminal',
] as const;

const schema = z.object({ step: z.enum(STEPS), code: text(500), kind: z.unknown().optional() });
type Input = z.output<typeof schema>;

export const RunSetupStepCommand = defineCommand<ToolsView | true>()('RunSetupStep', schema, {
  access: async (input, context) =>
    input.step !== 'pythonDownload' && (await context.hasPassword()) ? 'parents' : undefined,
});

export class RunSetupStepCommandHandler implements RequestHandler<Input, ToolsView | true> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<ToolsView | true> {
    const setup = this.deps.setup;
    switch (input.step) {
      case 'install':
        return setup.install();
      case 'login':
        return setup.login();
      case 'code':
        return setup.sendCode(input.code);
      case 'openLogin':
        setup.openLoginPage();
        return true;
      case 'cancel':
        return setup.cancel();
      case 'python':
        return setup.installPython();
      case 'xcode':
        return setup.xcode();
      case 'pythonDownload':
        setup.openPythonDownload();
        return true;
      case 'terminal':
        return setup.terminal(input.kind === 'login' ? 'login' : 'install');
    }
  }
}
