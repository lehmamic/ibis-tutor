import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { GetMaterialPreviewQuery } from './GetMaterialPreview.ts';

const KID = 'kim';

test('a preview is given only for a file of this material', async () => {
  const m = materialMediator();
  m.mw.materials.files.push({
    id: 'm-1',
    source: 'file',
    files: ['1~a.jpg', '2~b.pdf'],
    jobId: 'job-1',
    created: TODAY,
  });
  const preview = (file: string, materialId = 'm-1') =>
    m.mediator.send(GetMaterialPreviewQuery, { kidId: KID, materialId, file });
  assert.equal(await preview('1~a.jpg'), 'data:image/jpeg;base64,AA==');
  assert.equal(await preview('2~b.pdf'), null);
  assert.equal(await preview('../profile.jpg'), null);
  assert.equal(await preview('1~a.jpg', 'm-9'), null);
});
