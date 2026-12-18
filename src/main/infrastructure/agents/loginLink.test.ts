import assert from 'node:assert/strict';
import { test } from 'node:test';

import { antigravityAgentSetup } from './antigravity/AntigravityAgentSetup.ts';
import { claudeAgentSetup } from './claude/ClaudeAgentSetup.ts';
import { codexAgentSetup } from './codex/CodexAgentSetup.ts';

const claude = claudeAgentSetup({});
const antigravity = antigravityAgentSetup({ home: '/nowhere' });
const codex = codexAgentSetup({ home: '/nowhere' });

test("Claude's link only goes to Anthropic's pages", () => {
  assert.equal(claude.loginUrl('visit https://evil.example.com/claude.ai now'), undefined);
  assert.equal(claude.loginUrl('visit https://accounts.google.com/o/oauth2/auth now'), undefined);
  assert.equal(
    claude.loginUrl('go to https://console.anthropic.com/oauth?x=1 please'),
    'https://console.anthropic.com/oauth?x=1',
  );
});

test("Antigravity's link only goes to Google's login page", () => {
  for (const host of ['accounts.google.com.evil.example', 'google.com', 'claude.ai', 'evil.accounts.google.com'])
    assert.equal(antigravity.loginUrl(`visit https://${host}/o/oauth2/auth now`), undefined, host);
  assert.equal(antigravity.loginUrl('a https://accounts.google.com/o?x=1 b'), 'https://accounts.google.com/o?x=1');
});

test("Codex' link is OpenAI's login page, not the local address it prints first", () => {
  const output = 'Starting local login server on http://localhost:1455.\nOpen https://auth.openai.com/oauth?x=1 now';
  assert.equal(codex.loginUrl(output), 'https://auth.openai.com/oauth?x=1');
  for (const host of ['auth.openai.com.evil.example', 'openai.com', 'localhost:1455', 'evil.auth.openai.com'])
    assert.equal(codex.loginUrl(`visit https://${host}/oauth now`), undefined, host);
});

test('a link is taken only once it is whole (a space or line end after it)', () => {
  assert.equal(claude.loginUrl('open https://claude.ai/oauth/authorize?x=1&state=ab'), undefined);
  assert.equal(
    claude.loginUrl('open https://claude.ai/oauth/authorize?x=1&state=abcd\n'),
    'https://claude.ai/oauth/authorize?x=1&state=abcd',
  );
});
