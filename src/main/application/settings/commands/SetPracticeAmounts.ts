import { z } from 'zod';

import type { SettingsView } from '../../../../shared/views/settings.ts';
import {
  AMOUNT_BOUNDS,
  AMOUNT_NAMES,
  type AmountEdits,
  type AmountName,
  SUGGESTED_AMOUNTS,
} from '../../../domain/practice/amounts.ts';
import { defineCommand, type RequestHandler } from '../../abstractions/Mediator.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { settingsView } from '../settingsView.ts';

const amount = (name: AmountName) =>
  z.number().int().min(AMOUNT_BOUNDS[name].min).max(AMOUNT_BOUNDS[name].max).nullable().optional();

const schema = z.object({
  tasksPer10: amount('tasksPer10'),
  wordsPer10: amount('wordsPer10'),
  pagesPerSheet: amount('pagesPerSheet'),
});
type Input = z.output<typeof schema>;

export const SetPracticeAmountsCommand = defineCommand<SettingsView>()('SetPracticeAmounts', schema, {
  access: 'parents',
});

export class SetPracticeAmountsCommandHandler implements RequestHandler<Input, SettingsView> {
  private readonly deps: SettingsDeps;

  constructor(deps: SettingsDeps) {
    this.deps = deps;
  }

  async handle(input: Input): Promise<SettingsView> {
    const amounts: AmountEdits = {};
    for (const name of AMOUNT_NAMES) {
      const value = input[name];
      if (value !== undefined) amounts[name] = value === SUGGESTED_AMOUNTS[name] ? null : value;
    }
    await this.deps.settings.save({ amounts });
    return settingsView(this.deps);
  }
}
