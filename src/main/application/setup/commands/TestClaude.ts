import { z } from 'zod';

import type { ClaudeTestResult } from '../../../../shared/views/setup.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';

const schema = z.object({});
type Input = z.output<typeof schema>;

export const TestClaudeCommand = defineCommand<ClaudeTestResult>()('TestClaude', schema, {
  // Why: the test call uses the parents' Claude account, like the setup steps.
  access: async (_input, context) => ((await context.hasPassword()) ? 'parents' : undefined),
});

export class TestClaudeCommandHandler implements RequestHandler<Input, ClaudeTestResult> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  handle(_input: Input): Promise<ClaudeTestResult> {
    return this.deps.setup.test();
  }
}
