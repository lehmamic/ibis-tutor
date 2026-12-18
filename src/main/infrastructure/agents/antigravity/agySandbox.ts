import type { AgyProgram } from './agyProgram.ts';

export const SANDBOX_EXEC = '/usr/bin/sandbox-exec';

// Why no user folders, drives or temp folders: agy's read_file reads every path the process may read.
const SYSTEM_READ = [
  '/System',
  '/usr',
  '/bin',
  '/sbin',
  '/dev',
  '/private/etc',
  '/etc',
  '/private/var/db',
  '/Library/Preferences',
];

export type SandboxFolders = { episode: string; login: string; store?: string; kid?: string };

export type Command = { command: string; args: string[] };
export type Confine = (program: AgyProgram, folders: SandboxFolders, args: string[]) => Command;

const READABLE = { episode: 'EPISODE', store: 'STORE', kid: 'KID' } as const;

const subpath = (p: string) => `(subpath "${p}")`;
const param = (name: string) => `(subpath (param "${name}"))`;

// Why paths only as parameters: a path with a quote or a bracket must not change the rules.
// Why bash may start: Homebrew's agy is a bash script that starts the real program.
const profile = (released: string[]): string =>
  [
    '(version 1)',
    '(allow default)',
    '(deny file-read*)',
    '(allow file-read-metadata)',
    `(allow file-read* (literal "/") ${SYSTEM_READ.map(subpath).join(' ')})`,
    `(allow file-read* ${['PROGRAM', ...released].map(param).join(' ')} (literal (param "LOGIN")))`,
    '(deny file-write*)',
    `(allow file-write* ${param('EPISODE')} (literal "/dev/null") (literal "/dev/tty") (literal "/dev/dtracehelper"))`,
    '(deny process-exec)',
    `(allow process-exec (literal "/bin/bash") ${param('PROGRAM')})`,
  ].join('\n');

export const sandboxed: Confine = (program, folders, args) => {
  const released = (Object.keys(READABLE) as (keyof typeof READABLE)[]).flatMap((key) => {
    const folder = folders[key];
    return folder ? [{ name: READABLE[key], folder }] : [];
  });
  const params = [
    `PROGRAM=${program.folder}`,
    `LOGIN=${folders.login}`,
    ...released.map(({ name, folder }) => `${name}=${folder}`),
  ];
  return {
    command: SANDBOX_EXEC,
    args: ['-p', profile(released.map((r) => r.name)), ...params.flatMap((p) => ['-D', p]), program.command, ...args],
  };
};

export const sandboxFor = (platform: NodeJS.Platform = process.platform): Confine | null =>
  platform === 'darwin' ? sandboxed : null;
