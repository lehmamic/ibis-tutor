import assert from 'node:assert/strict';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-codex-settings-');
const { saveSettings } = await import('../../settings/settings.ts');
const { codexCallSettings } = await import('./codexCallSettings.ts');

test('without a model the parents chose, Codex decides', () => {
  assert.deepEqual(codexCallSettings(), {});
});

test('the model and the effort the parents chose are sent', async () => {
  await saveSettings({ agents: [{ id: 'codex', enabled: true, model: 'gpt-5.6-luna', effort: 'normal' }] });
  assert.deepEqual(codexCallSettings(), { model: 'gpt-5.6-luna', effort: 'medium' });
});
