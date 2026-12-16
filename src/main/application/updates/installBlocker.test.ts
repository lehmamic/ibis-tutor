import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FOLDER_MOVING } from '../behaviors/DataFolderBehavior.ts';
import { JOBS_BUSY } from '../jobs/jobsBusy.ts';
import { installBlocker } from './installBlocker.ts';

test('an update may not install while Claude works on material or the data folder moves', () => {
  assert.equal(installBlocker({ busyJobs: () => 1 }, { moving: true }), JOBS_BUSY);
  assert.equal(installBlocker({ busyJobs: () => 0 }, { moving: true }), FOLDER_MOVING);
  assert.equal(installBlocker({ busyJobs: () => 0 }, { moving: false }), null);
});
