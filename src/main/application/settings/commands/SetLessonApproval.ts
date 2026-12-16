import { z } from 'zod';

import type { SettingsView } from '../../../../shared/views/settings.ts';
import { LESSON_APPROVALS } from '../../../domain/lessons/approval.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import { strictOneOf } from '../../schemas.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { settingsView } from '../settingsView.ts';

const schema = z.object({ approval: strictOneOf(LESSON_APPROVALS) });
type Input = z.output<typeof schema>;

export const SetLessonApprovalCommand = defineCommand<SettingsView>()('SetLessonApproval', schema, {
  access: 'parents',
});

export class SetLessonApprovalCommandHandler implements RequestHandler<Input, SettingsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle({ approval }: Input): Promise<SettingsView> {
    await this.deps.settings.save({ lessonApproval: approval });
    return settingsView(this.deps);
  }
}
