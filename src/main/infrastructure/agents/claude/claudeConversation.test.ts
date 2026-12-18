import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { MemoryLogger } from '../../../../../test/fakes/MemoryLogger.ts';
import { startConversation } from './claudeConversation.ts';

const unixOnly = { skip: process.platform === 'win32' };

const FAKE_CLAUDE = `#!/bin/sh
echo '{"type":"system","subtype":"init","model":"claude-opus-5-5"}'
n=0
while read -r line; do
  n=$((n+1))
  echo '{"type":"assistant","message":{"content":[{"type":"text","text":"MARKER answer '$n'"}]}}'
  echo '{"type":"result","is_error":false,"num_turns":1,"result":"MARKER answer","usage":{"input_tokens":3,"output_tokens":4}}'
done
`;

test('a conversation logs each message and each answer at debug, and nothing of them above', unixOnly, async () => {
  const command = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fake-talk-')), 'claude');
  fs.writeFileSync(command, FAKE_CLAUDE, { mode: 0o755 });
  const logger = new MemoryLogger();
  let turnDone = () => {};
  const session = startConversation({
    kind: 'talk',
    kidId: 'kim',
    instructions: 'MARKER order',
    folder: os.tmpdir(),
    access: { skills: true, appTools: { url: 'http://127.0.0.1:1/mcp', token: 'secret', callId: 'episode-1' } },
    command,
    onEvent: (e) => {
      if (e.type === 'done') turnDone();
    },
    logger,
  });
  for (const text of ['MARKER one', 'MARKER two']) {
    const done = new Promise<void>((resolve) => (turnDone = resolve));
    session.send(text);
    await done;
  }
  session.close();
  while (!logger.entries.some((e) => e.event === 'call.finished')) await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(
    logger
      .at('debug')
      .filter((e) => e.event !== 'turn.finished')
      .map((e) => [e.event, e.fields!.part, e.fields!.content]),
    [
      ['call.sent', 'instructions', 'MARKER order'],
      ['call.sent', 'prompt', 'MARKER one'],
      ['call.answered', undefined, 'MARKER answer 1'],
      ['call.sent', 'prompt', 'MARKER two'],
      ['call.answered', undefined, 'MARKER answer 2'],
    ],
  );
  const end = logger.at('info').at(-1)!.fields!;
  assert.deepEqual(
    [end.kid, end.correlationId, end.resolvedModel, end.inputTokens, end.outputTokens],
    ['kim', 'episode-1', 'claude-opus-5-5', 6, 8],
  );
  assert.ok(logger.entries.every((e) => e.fields!.correlationId === 'episode-1'));
  assert.ok(!JSON.stringify(logger.at('info')).includes('MARKER'));
});
