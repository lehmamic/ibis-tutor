import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

import { useTempIbisHome } from './helpers/tempIbisHome.ts';

const home = await useTempIbisHome('ibis-job-tools-');
const { IbisServer } = await import('../src/main/infrastructure/ibis/IbisServer.ts');
const { JobEpisode } = await import('../src/main/infrastructure/ibis/JobEpisode.ts');
const { ibisTools } = await import('../src/main/presentation/compositionRoot.ts');
const { NUMBER_LINE } = await import('./fakes/representations.ts');

const KID = 'kim-test';

async function library() {
  await fs.mkdir(path.join(home, 'representations'), { recursive: true });
  await fs.writeFile(
    path.join(home, 'representations', 'library.json'),
    JSON.stringify({
      templates: [
        {
          id: 'rt-line',
          name: 'Zahlenstrahl',
          description: 'Zahlen auf einer Linie',
          keywords: ['Zahlenstrahl'],
          versions: [
            {
              version: 1,
              status: 'approved',
              template: NUMBER_LINE,
              origin: { kidId: 'other', jobId: 'job-0' },
              created: '2026-12-01',
            },
          ],
        },
      ],
    }),
  );
  await fs.mkdir(path.join(home, 'kids', KID), { recursive: true });
  await fs.writeFile(path.join(home, 'kids', KID, 'profile.json'), JSON.stringify({ id: KID, nickname: 'Kim' }));
}

test("a job's Claude finds library templates and cannot draw without the window, or after the job", async () => {
  await library();
  const server = new IbisServer(ibisTools);
  await server.start();
  const episode = new JobEpisode(KID, 'job-1');
  server.add(episode);
  const config = server.mcpConfig(episode) as {
    mcpServers: { ibis: { url: string; headers: Record<string, string> } };
  };
  const { url, headers } = config.mcpServers.ibis;
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
    return { error: !!r.isError, text: r.content[0].text };
  };

  assert.deepEqual(
    (await client.listTools()).tools.map((t) => t.name).sort(),
    ['draw_representation', 'find_representations'],
    'a job sees only its two tools',
  );
  const found = await call('find_representations', { words: ['zahlenstrahl'] });
  assert.equal(found.error, false);
  assert.match(found.text, /rt-line/);

  const drawn = await call('draw_representation', { template: NUMBER_LINE, values: { to: 50 } });
  assert.equal(drawn.error, true);
  assert.match(drawn.text, /not available/);

  server.remove(episode);
  await assert.rejects(call('find_representations', { words: [] }), { code: 401 }, 'the token ends with the job');
  await client.close();
  server.stop();
});
