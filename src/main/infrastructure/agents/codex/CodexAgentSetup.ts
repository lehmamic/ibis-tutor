import type { AgentDetection, AgentModelChoice, IAgentSetup } from '../../../application/abstractions/IAgentSetup.ts';
import { CODEX_MODELS } from '../../../domain/agents/codexModels.ts';
import { AGENT_EFFORTS } from '../../../domain/agents/types.ts';
import { appLogger } from '../../system/SwitchableLogger.ts';
import { brewUpgrade } from '../brewUpgrade.ts';
import { detectProgram, type Found } from '../detectProgram.ts';
import { installScript } from '../installScript.ts';
import { loginLink } from '../loginLink.ts';
import { CHECK_TIMEOUT_MS, type Programs, programs as computer } from '../programs.ts';
import type { Fields } from '../shared/jsonFields.ts';
import { makePrivateFolder } from '../shared/privateFolder.ts';
import { readAccount, readModels, readUsage } from './codexAnswers.ts';
import { codexEnv, codexHome } from './codexHome.ts';
import { CODEX_COMMAND } from './codexProgram.ts';
import { MIN_CODEX_VERSION, REQUEST } from './codexProtocol.ts';
import { type CodexQuery, queryCodex } from './codexQuery.ts';

export const CODEX_INSTALL = {
  unix: 'curl -fsSL https://chatgpt.com/codex/install.sh | sh',
  windows: 'irm https://chatgpt.com/codex/install.ps1 | iex',
};
const LOGIN_HOST = 'auth.openai.com';

const quoted = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

export type CodexSetupDeps = {
  programs?: Programs;
  home?: string;
  query?: CodexQuery;
};

export function codexAgentSetup({
  programs = computer,
  home = codexHome(),
  query = queryCodex,
}: CodexSetupDeps = {}): IAgentSetup {
  const env = codexEnv(home);
  let offered: readonly AgentModelChoice[] = CODEX_MODELS;
  let account: string | undefined;

  async function ask(method: string): Promise<Fields | null> {
    const file = programs.which(CODEX_COMMAND);
    if (!file) return null;
    try {
      return await query(file, home, method);
    } catch (e) {
      appLogger.warn('setup', 'codex.query.failed', { method }, e);
      return null;
    }
  }

  async function refreshModels(): Promise<void> {
    const answer = await ask(REQUEST.models);
    const models = answer ? readModels(answer) : [];
    if (models.length) offered = models;
  }

  async function refreshAccount(): Promise<void> {
    const answer = await ask(REQUEST.account);
    if (answer) account = readAccount(answer);
  }

  // Why only the exit code decides: the text of the answer may change, and for an API key it shows a part of the key.
  async function checkLogin(found: Found): Promise<AgentDetection> {
    const status = await programs.run(CODEX_COMMAND, ['login', 'status'], CHECK_TIMEOUT_MS, env);
    if (status.code !== 0) {
      account = undefined;
      return { state: 'loggedOut', ...found };
    }
    // Why not awaited: both answers come from a program that goes online; neither the state nor the settings may wait.
    // Why one after the other: two starts at once could renew the same login twice.
    void refreshAccount().then(refreshModels);
    return { state: 'ready', ...(account ? { account } : {}), ...found };
  }

  return {
    id: 'codex',
    label: 'Codex',
    program: 'Codex',
    minVersion: MIN_CODEX_VERSION,
    get defaultModel() {
      return offered[0].id;
    },
    fixedModel: null,
    efforts: AGENT_EFFORTS,
    models: () => Promise.resolve([...offered]),
    async detect() {
      if (programs.which(CODEX_COMMAND)) await makePrivateFolder(home);
      return detectProgram(programs, { name: CODEX_COMMAND, minVersion: MIN_CODEX_VERSION, env }, checkLogin);
    },
    installStep: () => installScript(CODEX_INSTALL, programs.platform),
    updateStep(path) {
      const brew = brewUpgrade(path);
      return brew
        ? { command: null, typed: brew }
        : { command: { cmd: CODEX_COMMAND, args: ['update'] }, typed: 'codex update' };
    },
    loginStep: () => ({
      command: { cmd: CODEX_COMMAND, args: ['login'], env },
      typed: `CODEX_HOME=${quoted(home)} codex login`,
    }),
    loginUrl: (output) => loginLink(output, (host) => host === LOGIN_HOST),
    codeWanted: () => false,
    validCode: () => false,
    async usage() {
      const answer = await ask(REQUEST.rateLimits);
      return answer ? readUsage(answer) : { known: false, buckets: [] };
    },
  };
}
