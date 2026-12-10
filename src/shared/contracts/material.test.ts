// material.test.ts – The name an uploaded file is saved under, and the name it shows.
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('an uploaded file shows the name the kid gave it, also for older uploads', async () => {
  const { savedName, uploadedName } = await import('./material.ts');
  assert.equal(uploadedName(savedName('1733563200000-a1b2c3', 1, '2024-10-05_seite.jpg')), '2024-10-05_seite.jpg');
  assert.equal(uploadedName('1733563200000-2024-10-05_seite.jpg'), '2024-10-05_seite.jpg'); // saved before v7: only the time
});
