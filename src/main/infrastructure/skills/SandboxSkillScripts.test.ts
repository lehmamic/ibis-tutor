import assert from 'node:assert/strict';
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';

import { MemoryLogger } from '../../../../test/fakes/MemoryLogger.ts';
import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';
import type { MathPython } from '../setup/PythonSetup.ts';

await useTempIbisHome('ibis-skill-scripts-');
const { kidFolder } = await import('../persistence/storage.ts');
const { MAX_IMAGE_BYTES, NOT_AVAILABLE, SANDBOX_EXEC, SandboxSkillScripts } = await import('./SandboxSkillScripts.ts');
const { inToolTrace, newToolTrace } = await import('../system/toolTrace.ts');
const { TRUNCATED } = await import('./CappedOutput.ts');
const { SANDBOX_PROFILE } = await import('./sandboxProfile.ts');

const KID = 'kim';
const PROBE = 'import sys\nexec(sys.argv[1])\n';
const PNG_HEAD = '\\211PNG\\r\\n\\032\\n';
const JPEG_HEAD = '\\377\\330\\377';
const FAKE_PYTHON: MathPython = { venv: '/venv', readable: ['/venv', '/base'] };
const PYTHONS = [
  '/opt/homebrew/bin/python3',
  '/usr/local/bin/python3',
  '/Library/Frameworks/Python.framework/Versions/Current/bin/python3',
];

async function skills(): Promise<string> {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-skills-')));
  await fs.mkdir(path.join(root, 'maths', 'scripts'), { recursive: true });
  await fs.writeFile(path.join(root, 'maths', 'scripts', 'probe.py'), PROBE);
  await fs.mkdir(kidFolder(KID), { recursive: true });
  return root;
}

type Started = { command: string; args: readonly string[]; cwd: string; env: NodeJS.ProcessEnv; detached: boolean };

function shellAs(script: string, started: Started[] = []) {
  return (command: string, args: readonly string[], options: Parameters<typeof spawn>[2]) => {
    started.push({
      command,
      args,
      cwd: String(options.cwd),
      env: options.env ?? {},
      detached: !!options.detached,
    });
    return spawn('/bin/sh', ['-c', script], options);
  };
}

async function fakeRunner(
  script: string,
  over: { timeLimitMs?: number; outputLimit?: number; logger?: MemoryLogger } = {},
) {
  const root = await skills();
  const started: Started[] = [];
  const runner = new SandboxSkillScripts({
    python: () => FAKE_PYTHON,
    skillsRoot: () => root,
    platform: 'darwin',
    spawn: shellAs(script, started),
    ...over,
  });
  return { root, runner, started };
}

const order = (args: string[] = []) => ({ kidId: KID, skill: 'maths', script: 'probe.py', args });

test('a script starts in sandbox-exec with the profile, its folders as parameters, no shell and a small environment', async () => {
  const { root, runner, started } = await fakeRunner('echo hi');
  const result = await runner.run(order(['equiv', 'a b', '$(id)']));
  assert.equal(result.stdout, 'hi\n');
  assert.equal(result.exitCode, 0);
  const [s] = started;
  const scratch = runner.scratch(KID);
  const kid = await fs.realpath(kidFolder(KID));
  assert.equal(s.command, SANDBOX_EXEC);
  assert.deepEqual(s.args, [
    '-p',
    SANDBOX_PROFILE,
    '-D',
    `SCRATCH=${scratch}`,
    '-D',
    `KID=${kid}`,
    '-D',
    `SKILL=${path.join(root, 'maths')}`,
    '-D',
    'VENV=/venv',
    '-D',
    'BASE=/base',
    '/venv/bin/python3',
    '-E',
    '-s',
    '-B',
    '-X',
    'utf8',
    path.join(root, 'maths', 'scripts', 'probe.py'),
    'equiv',
    'a b',
    '$(id)',
  ]);
  assert.equal(s.cwd, kid);
  assert.equal(s.detached, true);
  assert.deepEqual(Object.keys(s.env).sort(), ['HOME', 'MPLCONFIGDIR', 'PATH', 'TMPDIR', 'XDG_CACHE_HOME']);
  assert.equal(s.env.HOME, scratch);
  assert.ok(!scratch.startsWith(kid), 'the scratch folder lies outside the kid folder');
});

test('a script that runs too long is stopped with its whole process group', async () => {
  const { runner } = await fakeRunner('sleep 5 & sleep 5; wait', { timeLimitMs: 200 });
  const started = Date.now();
  const result = await runner.run(order());
  assert.equal(result.timedOut, true);
  assert.equal(result.exitCode, null);
  assert.ok(Date.now() - started < 3000);
});

test('a run ends when the script ends, even if a process it left behind holds the output open', async () => {
  const { runner } = await fakeRunner('sleep 5 & echo hi');
  const started = Date.now();
  const result = await runner.run(order());
  assert.equal(result.timedOut, false);
  assert.equal(result.exitCode, 0);
  assert.equal(result.stdout, 'hi\n');
  assert.ok(Date.now() - started < 3000);
});

test('a timed out run settles even if the process never closes', async () => {
  const root = await skills();
  const hanging = (): ChildProcess => {
    const child = new EventEmitter() as ChildProcess;
    Object.assign(child, { stdout: new PassThrough(), stderr: new PassThrough(), kill: () => true });
    return child;
  };
  const runner = new SandboxSkillScripts({
    python: () => FAKE_PYTHON,
    skillsRoot: () => root,
    platform: 'darwin',
    timeLimitMs: 50,
    spawn: hanging,
  });
  const started = Date.now();
  const result = await runner.run(order());
  assert.equal(result.timedOut, true);
  assert.equal(result.exitCode, null);
  assert.ok(Date.now() - started < 3000);
});

test('output beyond the limit is cut off with a marker', async () => {
  const { runner } = await fakeRunner('yes | head -c 200000; yes | head -c 5000 1>&2', { outputLimit: 1000 });
  const result = await runner.run(order());
  assert.ok(result.stdout.endsWith(TRUNCATED));
  assert.equal(result.stdout.length, 1000 + TRUNCATED.length);
  assert.ok(result.stderr.endsWith(TRUNCATED));
});

test('files the script wrote in the scratch folder come back, pictures as images', async () => {
  const { runner } = await fakeRunner(
    `mkdir -p "$TMPDIR/out" && printf '${PNG_HEAD}' > "$TMPDIR/out/plot.png" && printf t > "$TMPDIR/n.txt"`,
  );
  const result = await runner.run(order());
  const scratch = runner.scratch(KID);
  const plot = path.join(scratch, 'out', 'plot.png');
  assert.deepEqual(result.files.sort(), [path.join(scratch, 'n.txt'), plot]);
  assert.deepEqual(result.images, [
    { file: plot, data: (await fs.readFile(plot)).toString('base64'), mimeType: 'image/png' },
  ]);
  assert.deepEqual([...(await fs.readFile(plot)).subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  const again = await runner.run(order());
  assert.deepEqual(again.files.sort(), result.files.sort(), 'a file written again counts again');
});

test('only real pictures come back as images: no empty, mislabelled, too large or linked file', async () => {
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-outside-'));
  const secret = path.join(outside, 'secret.png');
  await fs.writeFile(
    secret,
    Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('x')]),
  );
  const { runner } = await fakeRunner(
    [
      `: > "$TMPDIR/empty.png"`,
      `printf 'text' > "$TMPDIR/text.png"`,
      `printf '${JPEG_HEAD}' > "$TMPDIR/photo.jpg"`,
      `printf '${PNG_HEAD}' > "$TMPDIR/large.png" && head -c ${MAX_IMAGE_BYTES} /dev/zero >> "$TMPDIR/large.png"`,
      `ln -sf ${JSON.stringify(secret)} "$TMPDIR/link.png"`,
    ].join(' && '),
  );
  const result = await runner.run(order());
  assert.deepEqual(
    result.images.map((i) => [path.basename(i.file), i.mimeType]),
    [['photo.jpg', 'image/jpeg']],
  );
});

test('without Python, without skills or off macOS no script runs', async () => {
  const root = await skills();
  const started: Started[] = [];
  const make = (over: object) =>
    new SandboxSkillScripts({
      python: () => FAKE_PYTHON,
      skillsRoot: () => root,
      platform: 'darwin',
      spawn: shellAs('echo', started),
      ...over,
    });
  for (const runner of [
    make({ python: () => null }),
    make({ skillsRoot: () => null }),
    make({ platform: 'linux' }),
    make({ platform: 'win32' }),
  ]) {
    assert.equal(runner.available(), false);
    await assert.rejects(runner.run(order()), { message: NOT_AVAILABLE });
  }
  assert.equal(started.length, 0);
});

test('a refused script or a NUL byte starts nothing', async () => {
  const { runner, started } = await fakeRunner('echo');
  await assert.rejects(runner.run({ ...order(), script: '../probe.py' }), /Script refused/);
  await assert.rejects(runner.run({ ...order(), skill: '..' }), /Script refused/);
  await assert.rejects(runner.run(order(['a\0b'])), /Script refused/);
  assert.equal(started.length, 0);
});

test('a run is logged with its result and the id of its call, never with its arguments or output', async () => {
  const logger = new MemoryLogger();
  const { runner } = await fakeRunner('printf MARKER; exit 1', { logger });
  await inToolTrace(newToolTrace('call-1'), () => runner.run(order(['MARKER', 'x'])));
  const [{ level, event, fields }] = logger.entries;
  const { durationMs, ...rest } = fields!;
  assert.deepEqual([level, event], ['info', 'script.finished']);
  assert.deepEqual(rest, {
    correlationId: 'call-1',
    skill: 'maths',
    script: 'probe.py',
    args: 2,
    exitCode: 1,
    timedOut: false,
    stdoutBytes: 6,
    stderrBytes: 0,
    files: 0,
    images: 0,
  });
  assert.equal(typeof durationMs, 'number');
  assert.ok(!JSON.stringify(logger.entries).includes('MARKER'));
});

test('a timeout and a refused script are warnings', async () => {
  const logger = new MemoryLogger();
  const { runner } = await fakeRunner('sleep 5', { logger, timeLimitMs: 100 });
  await runner.run(order());
  await assert.rejects(runner.run({ ...order(), script: 'Hund Bello.py' }), /Script refused/);
  assert.deepEqual(
    logger.at('warn').map((e) => [e.event, e.fields!.script, e.fields!.timedOut]),
    [
      ['script.finished', 'probe.py', true],
      ['script.failed', 'invalid', undefined],
    ],
  );
});

function realPython(): MathPython | null {
  if (process.platform !== 'darwin') return null;
  for (const candidate of PYTHONS) {
    try {
      const [exe, base] = execFileSync(
        candidate,
        ['-c', 'import os, sys; print(os.path.realpath(sys.executable)); print(os.path.realpath(sys.base_prefix))'],
        { encoding: 'utf8' },
      )
        .trim()
        .split('\n');
      return { venv: exe, readable: [exe, base] };
    } catch {
      continue;
    }
  }
  return null;
}

const python = realPython();

async function sandboxed() {
  const root = await skills();
  const venv = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-venv-'));
  await fs.mkdir(path.join(venv, 'bin'));
  await fs.symlink(python!.venv, path.join(venv, 'bin', 'python3'));
  const runner = new SandboxSkillScripts({
    python: () => ({ venv, readable: [venv, python!.readable[1]] }),
    skillsRoot: () => root,
  });
  const run = (code: string) => runner.run(order([code]));
  return { runner, run };
}

const SANDBOX = { skip: !python && 'needs macOS and a Python outside /usr/bin' };

test('in the real sandbox a script runs and writes in its scratch folder', SANDBOX, async () => {
  const { runner, run } = await sandboxed();
  const target = path.join(runner.scratch(KID), 'ok.png');
  const result = await run(`open(${JSON.stringify(target)}, 'wb').write(b'png'); print('done')`);
  assert.equal(result.stderr, '');
  assert.equal(result.exitCode, 0);
  assert.equal(result.stdout, 'done\n');
  assert.deepEqual(result.files, [target]);
});

test('in the real sandbox the network is closed', SANDBOX, async () => {
  const { run } = await sandboxed();
  const result = await run(
    "import socket; s = socket.socket(); s.settimeout(3); s.connect(('1.1.1.1', 443)); print('open')",
  );
  assert.notEqual(result.exitCode, 0);
  assert.ok(!result.stdout.includes('open'));
  assert.match(result.stderr, /Operation not permitted|PermissionError/);
});

test('in the real sandbox a script cannot write outside the scratch folder', SANDBOX, async () => {
  const { run } = await sandboxed();
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-outside-'));
  for (const target of [
    path.join(kidFolder(KID), 'x.txt'),
    path.join(outside, 'x.txt'),
    path.join(os.homedir(), 'ibis-x.txt'),
  ]) {
    const result = await run(`open(${JSON.stringify(target)}, 'w').write('x')`);
    assert.notEqual(result.exitCode, 0, target);
    assert.match(result.stderr, /Operation not permitted|PermissionError/, target);
    await assert.rejects(fs.access(target), target);
  }
});

test(
  'in the real sandbox a script cannot read folders outside its list, but reads the kid folder',
  SANDBOX,
  async () => {
    const { run } = await sandboxed();
    const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-outside-'));
    await fs.writeFile(path.join(outside, 'secret.txt'), 'secret');
    await fs.writeFile(path.join(kidFolder(KID), 'sheet.txt'), 'sheet');
    const secret = await run(`print(open(${JSON.stringify(path.join(outside, 'secret.txt'))}).read())`);
    assert.notEqual(secret.exitCode, 0);
    assert.ok(!secret.stdout.includes('secret'));
    const sheet = await run("print(open('sheet.txt').read())");
    assert.equal(sheet.stdout, 'sheet\n');
  },
);

test('in the real sandbox a script cannot start other programs', SANDBOX, async () => {
  const { run } = await sandboxed();
  const result = await run("import subprocess; subprocess.run(['/bin/ls', '/'])");
  assert.notEqual(result.exitCode, 0);
  assert.match(result.stderr, /Operation not permitted|PermissionError/);
});
