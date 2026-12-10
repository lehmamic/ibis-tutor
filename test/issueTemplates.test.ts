import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { FIELDS_OF, ISSUE_FIELDS, ISSUE_TEMPLATES } from '../src/main/domain/feedback/issueUrl.ts';
import { FEEDBACK_KINDS } from '../src/main/domain/feedback/types.ts';

const TEMPLATES = path.resolve(import.meta.dirname, '..', '.github', 'ISSUE_TEMPLATE');
const LABELS = { bug: ['feedback', 'bug'], idea: ['feedback', 'enhancement'], question: ['feedback'] };

for (const kind of FEEDBACK_KINDS) {
  test(`the issue form for ${kind} has the fields the app fills in, with the same labels, and its labels`, () => {
    const source = fs.readFileSync(path.join(TEMPLATES, ISSUE_TEMPLATES[kind]), 'utf8');
    const fields = [...source.matchAll(/^\s+id: (\w+)\n\s+attributes:\n\s+label: (.+)$/gm)].map(([, id, label]) => [
      id,
      label,
    ]);
    assert.deepEqual(
      fields,
      FIELDS_OF[kind].map((id) => [id, ISSUE_FIELDS[id]]),
    );
    assert.equal(/^labels: \[(.*)\]$/m.exec(source)?.[1], LABELS[kind].join(', '));
    assert.match(source, /This issue is public/);
  });
}
