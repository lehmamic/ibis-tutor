import path from 'node:path';

import { executable, findProgram, type ProgramFile } from '../shared/programFile.ts';

export const CODEX_COMMAND = 'codex';

type Platform = { os: string; target: string };

const PLATFORMS: Partial<Record<NodeJS.Architecture, Platform>> = {
  arm64: { os: 'codex-darwin-arm64', target: 'aarch64-apple-darwin' },
  x64: { os: 'codex-darwin-x64', target: 'x86_64-apple-darwin' },
};

// Why: the codex of npm is a Node script that starts the real program; the sandbox lets no Node start.
export function nativeCodex(command: string, arch: NodeJS.Architecture = process.arch): string | null {
  if (path.extname(command) !== '.js') return command;
  const platform = PLATFORMS[arch];
  if (!platform) return null;
  const { os, target } = platform;
  const codexPackage = path.resolve(path.dirname(command), '..');
  const program = path.join('vendor', target, 'bin', CODEX_COMMAND);
  return (
    [
      path.join(codexPackage, 'node_modules', '@openai', os, program),
      path.join(codexPackage, '..', os, program),
      path.join(codexPackage, program),
    ].find(executable) ?? null
  );
}

export const findCodex = (searchPath?: string, home?: string): ProgramFile | null =>
  findProgram(CODEX_COMMAND, searchPath, home, nativeCodex);
