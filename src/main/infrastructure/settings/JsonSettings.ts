import path from 'node:path';

import type { ISettings } from '../../application/abstractions/ISettings.ts';
import { readJson } from '../persistence/storage.ts';
import * as settings from './settings.ts';

export const jsonSettings: ISettings = {
  current: () => settings.getSettings(),
  mode: () => settings.mode(),
  isAdults: () => settings.isAdults(),
  agents: () => settings.agents(),
  theme: () => settings.theme(),
  weekStart: () => settings.weekStart(),
  sourceSearch: () => settings.sourceSearch(),
  lessonApproval: () => settings.lessonApproval(),
  rewards: () => settings.rewards(),
  amounts: () => settings.amounts(),
  save: (change) => settings.saveSettings(change),
  modeIn: async (folder) =>
    settings.cleanSettings(await readJson(path.join(folder, 'settings.json'), null)).mode ?? null,
};
