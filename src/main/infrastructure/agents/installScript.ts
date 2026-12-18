import type { AgentStep } from '../../application/abstractions/IAgentSetup.ts';

export type InstallScripts = { unix: string; windows: string };

// Why pipefail: without it a failed download (offline) ends with 0.
export const installScript = (scripts: InstallScripts, platform: NodeJS.Platform): AgentStep =>
  platform === 'win32'
    ? {
        command: {
          cmd: 'powershell.exe',
          args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', scripts.windows],
        },
        typed: scripts.windows,
      }
    : { command: { cmd: '/bin/bash', args: ['-c', `set -o pipefail; ${scripts.unix}`] }, typed: scripts.unix };
