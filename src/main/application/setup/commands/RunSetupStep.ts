import { z } from 'zod';

import type { ToolsView } from '../../../../shared/views/setup.ts';
import { AGENT_IDS } from '../../../domain/agents/types.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { text } from '../../schemas.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

// Why 2000: Antigravity also takes the whole callback address as its code.
const CODE_LENGTH = 2000;

const agentId = z.enum(AGENT_IDS);

const schema = z.discriminatedUnion('step', [
  z.object({ step: z.literal('install'), agentId }),
  z.object({ step: z.literal('update'), agentId }),
  z.object({ step: z.literal('login'), agentId, withCode: z.boolean().default(false) }),
  z.object({ step: z.literal('terminal'), agentId, kind: z.enum(['install', 'update', 'login']) }),
  z.object({ step: z.literal('code'), code: text(CODE_LENGTH) }),
  z.object({ step: z.literal('openLogin') }),
  z.object({ step: z.literal('cancel') }),
  z.object({ step: z.literal('python') }),
  z.object({ step: z.literal('xcode') }),
  z.object({ step: z.literal('pythonDownload') }),
]);
type Input = z.output<typeof schema>;

export const RunSetupStepCommand = defineCommand<ToolsView | true>()('RunSetupStep', schema, {
  // Why: the steps use the parents' account, so they need the parents once there is a password (before
  // the very first password nobody could unlock).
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
        return setup.install(input.agentId);
      case 'update':
        return setup.update(input.agentId);
      case 'login':
        return setup.login(input.agentId, input.withCode);
      case 'terminal':
        return setup.terminal(input.agentId, input.kind);
      case 'code':
        return setup.sendCode(input.code);
      case 'openLogin':
        setup.openLoginPage();
        return true;
      case 'cancel':
        return setup.cancel();
      case 'python':
        return setup.python.install();
      case 'xcode':
        return setup.python.xcode();
      case 'pythonDownload':
        setup.python.openDownload();
        return true;
    }
  }
}
