import type { ProgramFile } from './programFile.ts';

export const SANDBOX_EXEC = '/usr/bin/sandbox-exec';

// Why no user folders, drives or temp folders: an agent may read every path its process may read.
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

export type Command = { command: string; args: string[] };
export type Released = { name: string; path: string; kind: 'folder' | 'file'; writable?: boolean; runs?: boolean };

const subpath = (p: string) => `(subpath "${p}")`;
const param = (name: string) => `(subpath (param "${name}"))`;
const released = ({ name, kind }: Released) => (kind === 'folder' ? param(name) : `(literal (param "${name}"))`);

// Why paths only as parameters: a path with a quote or a bracket must not change the rules.
// Why bash may start: Homebrew's wrapper is a bash script that starts the real program.
const profile = (places: Released[]): string =>
  [
    '(version 1)',
    '(allow default)',
    '(deny file-read*)',
    '(allow file-read-metadata)',
    `(allow file-read* (literal "/") ${SYSTEM_READ.map(subpath).join(' ')})`,
    `(allow file-read* ${param('PROGRAM')} ${places.map(released).join(' ')})`,
    '(deny file-write*)',
    `(allow file-write* ${places
      .filter((place) => place.writable)
      .map(released)
      .join(' ')} (literal "/dev/null") (literal "/dev/tty") (literal "/dev/dtracehelper"))`,
    '(deny process-exec)',
    `(allow process-exec (literal "/bin/bash") ${param('PROGRAM')} ${places
      .filter((place) => place.runs)
      .map(released)
      .join(' ')})`,
  ].join('\n');

export function inSandbox(program: ProgramFile, places: Released[], args: string[]): Command {
  const params = [`PROGRAM=${program.folder}`, ...places.map(({ name, path }) => `${name}=${path}`)];
  return {
    command: SANDBOX_EXEC,
    args: ['-p', profile(places), ...params.flatMap((p) => ['-D', p]), program.command, ...args],
  };
}
