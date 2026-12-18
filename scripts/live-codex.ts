import path from 'node:path';

import type { IAgent } from '../src/main/application/abstractions/IAgent.ts';
import { check, files, kid, logger, practice, printPage, runLive, security, textOf } from './liveAgent.ts';

const agents = '../src/main/infrastructure/agents/codex/';
const { CodexAgent } = await import(agents + 'CodexAgent.ts');
const { codexAgentSetup } = await import(agents + 'CodexAgentSetup.ts');
const { testAgent } = await import('../src/main/infrastructure/setup/agentTest.ts');
const { CODEX_EPISODE_PREFIX } = await import(agents + 'codexEpisode.ts');
const { MIN_CODEX_VERSION } = await import(agents + 'codexProtocol.ts');

const ON_PAGE_TWO = 'teal-badger-2718';
const setup = codexAgentSetup();

async function pdf(agent: IAgent): Promise<void> {
  printPage(
    `<body style="font:40px sans-serif"><p>One</p><p style="break-before:page">${ON_PAGE_TWO}</p>`,
    `--print-to-pdf=${path.join(kid, 'material', 'book.pdf')}`,
  );
  const reply = await agent.ask({
    kind: 'test',
    instructions: 'You test an app on behalf of its owner.',
    prompt: 'Read material/book.pdf and answer only with the word on its second page.',
    folder: kid,
    access: { readFiles: true },
  });
  check(textOf(reply).includes(ON_PAGE_TWO), 'a PDF is read page by page', textOf(reply));
}

async function limits(): Promise<void> {
  const found = await setup.detect();
  check(found.state === 'ready', 'Codex is logged in for Ibis', found.state);
  const usage = await setup.usage();
  check(usage.known, 'the quota is known', JSON.stringify(usage.buckets));
  const models = (await setup.models()) as { id: string }[];
  check(models.length > 0, 'the models are known', models.map((model) => model.id).join(', '));
}

async function connection(): Promise<void> {
  const result = await testAgent(new CodexAgent({ runtime: { logger } }));
  check(result.ok, 'the test call of the settings works without a chosen model', JSON.stringify(result));
}

await runLive({
  program: 'codex',
  minVersion: MIN_CODEX_VERSION,
  episodePrefix: CODEX_EPISODE_PREFIX,
  agent: new CodexAgent({ call: () => ({ effort: 'low' }), runtime: { logger } }),
  stages: {
    connection,
    async files(agent) {
      await files(agent);
      await pdf(agent);
    },
    security,
    practice,
    limits,
  },
});
