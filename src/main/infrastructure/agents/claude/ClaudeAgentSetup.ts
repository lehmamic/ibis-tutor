import type { AgentDetection, IAgentSetup } from '../../../application/abstractions/IAgentSetup.ts';
import { API_KEY_ACCOUNT } from '../../../application/setup/messages.ts';
import { validModelName } from '../../../domain/agents/agents.ts';
import { CLAUDE_DEFAULT_MODEL, CLAUDE_MODELS } from '../../../domain/agents/claudeModels.ts';
import { AGENT_EFFORTS, type AgentEffort } from '../../../domain/agents/types.ts';
import { brewUpgrade } from '../brewUpgrade.ts';
import { detectProgram, type Found } from '../detectProgram.ts';
import { installScript } from '../installScript.ts';
import { loginLink } from '../loginLink.ts';
import { CHECK_TIMEOUT_MS, type Programs, programs as computer } from '../programs.ts';

export type ClaudeEffort = 'low' | 'medium' | 'high';

const CLAUDE_EFFORTS: Record<AgentEffort, ClaudeEffort> = { low: 'low', normal: 'medium', high: 'high' };

export const claudeEffort = (effort: AgentEffort | undefined): ClaudeEffort | undefined =>
  effort ? CLAUDE_EFFORTS[effort] : undefined;

const CLAUDE = 'claude';
// Why 2.1.38: the first version that knows --effort, which avatars and lessons pass.
export const CLAUDE_MIN_VERSION = '2.1.38';
export const CLAUDE_INSTALL = {
  unix: 'curl -fsSL https://claude.ai/install.sh | bash',
  windows: 'irm https://claude.ai/install.ps1 | iex',
};

const isAnthropic = (host: string) => host === 'claude.ai' || host === 'claude.com' || host.endsWith('.anthropic.com');

export function readAuthStatus(out: string): { loggedIn: boolean; account?: string } | null {
  try {
    const json = JSON.parse(out.slice(out.indexOf('{')));
    if (typeof json?.loggedIn !== 'boolean') return null;
    const account =
      typeof json.email === 'string'
        ? json.email
        : json.authMethod === 'api_key' || json.apiKeySource
          ? API_KEY_ACCOUNT
          : undefined;
    return { loggedIn: json.loggedIn, account: json.loggedIn ? account?.slice(0, 80) : undefined };
  } catch {
    return null;
  }
}

export function claudeAgentSetup(env: NodeJS.ProcessEnv = process.env, programs: Programs = computer): IAgentSetup {
  const fixed = env.IBIS_TUTOR_MODEL;

  async function checkLogin(found: Found): Promise<AgentDetection> {
    const status = await programs.run(CLAUDE, ['auth', 'status', '--json'], CHECK_TIMEOUT_MS);
    const auth = readAuthStatus(status.out);
    // Why ready without a readable answer: a Claude Code without `auth status` may still be logged in.
    if (!auth) return { state: 'ready', loginUnknown: true, ...found };
    if (!auth.loggedIn) return { state: 'loggedOut', ...found };
    return { state: 'ready', ...(auth.account ? { account: auth.account } : {}), ...found };
  }

  return {
    id: 'claude',
    label: 'Claude',
    program: 'Claude Code',
    minVersion: CLAUDE_MIN_VERSION,
    defaultModel: CLAUDE_DEFAULT_MODEL,
    fixedModel: fixed && validModelName(fixed) ? fixed : null,
    efforts: AGENT_EFFORTS,
    models: async () => [...CLAUDE_MODELS],
    detect: () => detectProgram(programs, { name: CLAUDE, minVersion: CLAUDE_MIN_VERSION }, checkLogin),
    installStep: () => installScript(CLAUDE_INSTALL, programs.platform),
    updateStep(path) {
      const brew = brewUpgrade(path);
      return brew
        ? { command: null, typed: brew }
        : { command: { cmd: CLAUDE, args: ['update'] }, typed: 'claude update' };
    },
    // Why the same step with a code: Claude Code asks for the code itself when its page shows one.
    loginStep: () => ({ command: { cmd: CLAUDE, args: ['auth', 'login'] }, typed: 'claude auth login' }),
    loginUrl: (output) => loginLink(output, isAnthropic),
    codeWanted: (output) => /paste code/i.test(output),
    validCode: (code) => /^[\w\-#.~]{4,500}$/.test(code),
  };
}
