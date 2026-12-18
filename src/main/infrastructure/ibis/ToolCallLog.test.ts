import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { MemoryLogger } from '../../../../test/fakes/MemoryLogger.ts';
import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-tool-log-');
const { IbisServer } = await import('./IbisServer.ts');
const { JobEpisode } = await import('./JobEpisode.ts');
const { readKidFile, writeKidFile } = await import('../persistence/storage.ts');

const KID = 'kim';
const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] });

async function world() {
  const logger = new MemoryLogger();
  const hanging: (() => void)[] = [];
  const server = new IbisServer((mcp) => {
    mcp.registerTool('save_record', { inputSchema: { title: z.string() } }, async () => {
      await writeKidFile(KID, 'records.json', await readKidFile(KID, 'records.json', []));
      return text('MARKER saved');
    });
    mcp.registerTool('refuse', {}, async () => ({ ...text('MARKER no'), isError: true }));
    mcp.registerTool('draw', {}, async () => ({
      content: [{ type: 'image' as const, data: 'AAAA', mimeType: 'image/png' }],
    }));
    mcp.registerTool('hang', {}, async () => {
      await new Promise<void>((resolve) => hanging.push(resolve));
      return text('late');
    });
  }, logger);
  await server.start();
  const episode = new JobEpisode(KID, 'job-1');
  server.add(episode);
  const { url, token, callId } = server.appTools(episode);
  const post = (body: string, signal?: AbortSignal) =>
    fetch(url, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body,
      signal,
    });
  const call = (name: string, args: object = {}, signal?: AbortSignal) =>
    post(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }), signal);
  const finished = () => logger.at('info').map((e) => e.fields!);
  return { logger, server, callId, post, call, finished, hanging };
}

const until = async (there: () => boolean) => {
  while (!there()) await new Promise((resolve) => setTimeout(resolve, 10));
};

test('a tool call is one entry with its files, its sizes and the id of the agent call', async () => {
  const w = await world();
  await (await w.call('save_record', { title: 'MARKER title' })).text();
  const { durationMs, bytesOut, ...rest } = w.finished()[0];
  assert.deepEqual(rest, {
    correlationId: w.callId,
    kid: KID,
    kind: 'job',
    tool: 'save_record',
    access: 'write',
    filesRead: 'records.json',
    filesWritten: 'records.json',
    bytesIn: Buffer.byteLength('{"title":"MARKER title"}'),
    ok: true,
  });
  assert.equal(typeof durationMs, 'number');
  assert.ok(Number(bytesOut) > 0);
  assert.deepEqual(
    w.logger.at('debug').map((e) => [e.event, e.fields!.content]),
    [
      ['tool.input', '{"title":"MARKER title"}'],
      ['tool.output', 'MARKER saved'],
    ],
  );
  assert.ok(!JSON.stringify(w.logger.entries.filter((e) => e.level !== 'debug')).includes('MARKER'));
  w.server.stop();
});

test('a refused call, wrong arguments and an unknown tool are one entry each that is not ok', async () => {
  const w = await world();
  await (await w.call('refuse')).text();
  await (await w.call('save_record', { title: 7 })).text();
  await (await w.call('no_such_tool')).text();
  await (await w.call('Der Hund heisst Bello')).text();
  assert.deepEqual(
    w.finished().map((f) => [f.tool, f.access, f.ok]),
    [
      ['refuse', 'none', false],
      ['save_record', 'none', false],
      ['no_such_tool', 'none', false],
      ['invalid', 'none', false],
    ],
  );
  assert.equal(w.logger.at('warn').length, 0);
  w.server.stop();
});

test('a picture is named in the output, never written', async () => {
  const w = await world();
  await (await w.call('draw')).text();
  assert.equal(w.logger.at('debug')[1].fields!.content, '[image/png]');
  w.server.stop();
});

test('a call whose agent goes away before the answer is logged once, as not ok', async () => {
  const w = await world();
  const stop = new AbortController();
  const answer = w.call('hang', {}, stop.signal).catch(() => null);
  await until(() => w.hanging.length > 0);
  stop.abort();
  await answer;
  await until(() => w.finished().length > 0);
  w.hanging[0]();
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(
    w.finished().map((f) => [f.tool, f.ok]),
    [['hang', false]],
  );
  w.server.stop();
});

test('a request that is no JSON is a warning without the text it could not read', async () => {
  const w = await world();
  const res = await w.post('MARKER {');
  assert.equal(res.status, 500);
  assert.deepEqual(
    w.logger.at('warn').map((e) => [e.event, e.fields, e.error]),
    [['mcp.request.failed', { reason: 'badJson' }, undefined]],
  );
  w.server.stop();
});

test('listing the tools is no tool call', async () => {
  const w = await world();
  await (await w.post(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }))).text();
  assert.equal(w.logger.entries.length, 0);
  w.server.stop();
});
