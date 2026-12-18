import type { AgentDetection, AgentModelChoice, IAgentSetup } from '../../../application/abstractions/IAgentSetup.ts';
import { ANTIGRAVITY_DEFAULT_MODEL, ANTIGRAVITY_MODELS } from '../../../domain/agents/antigravityModels.ts';
import { brewUpgrade } from '../brewUpgrade.ts';
import { detectProgram, type Found } from '../detectProgram.ts';
import { installScript } from '../installScript.ts';
import { loginLink } from '../loginLink.ts';
import { CHECK_TIMEOUT_MS, type Programs, programs as computer } from '../programs.ts';
import { readAccount, readModels, readUsage } from './antigravityAnswers.ts';
import { antigravityEnv, antigravityHome, makeAntigravityHome } from './antigravityHome.ts';

const AGY = 'agy';
// Why 1.5.28: the first version with `agy login --status`, the only way to ask for the login without a token file.
export const ANTIGRAVITY_MIN_VERSION = '1.5.28';
export const ANTIGRAVITY_INSTALL = {
  unix: 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
  windows: 'irm https://antigravity.google/cli/install.ps1 | iex',
};
const CODE = /^[\w\-./~%]{4,2000}$/;
const CALLBACK = /^https:\/\/antigravity\.google\/oauth-callback\?[\w\-./~%=&:+]{4,1900}$/;

const quoted = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

export type AntigravitySetupDeps = { programs?: Programs; home?: string };

export function antigravityAgentSetup({
  programs = computer,
  home = antigravityHome(),
}: AntigravitySetupDeps = {}): IAgentSetup {
  const env = antigravityEnv(home);
  let offered: readonly AgentModelChoice[] = ANTIGRAVITY_MODELS;

  async function refreshModels(): Promise<void> {
    const answer = await programs.run(AGY, ['models'], CHECK_TIMEOUT_MS, env);
    const models = answer.code === 0 ? readModels(answer.out) : [];
    if (models.length) offered = models;
  }

  // Why only the exit code decides: a token in a file counts like one in the keychain, and the text may change.
  async function checkLogin(found: Found): Promise<AgentDetection> {
    const status = await programs.run(AGY, ['login', '--status'], CHECK_TIMEOUT_MS, env);
    if (status.code !== 0) return { state: 'loggedOut', ...found };
    // Why not awaited: the list comes from the internet; neither the state nor the settings may wait for it.
    void refreshModels();
    const account = readAccount(status.out);
    return { state: 'ready', ...(account ? { account } : {}), ...found };
  }

  return {
    id: 'antigravity',
    label: 'Antigravity',
    program: 'Antigravity',
    minVersion: ANTIGRAVITY_MIN_VERSION,
    defaultModel: ANTIGRAVITY_DEFAULT_MODEL,
    fixedModel: null,
    // Why none: the models of agy carry their effort in their name.
    efforts: [],
    models: () => Promise.resolve([...offered]),
    async detect() {
      if (programs.which(AGY)) await makeAntigravityHome(home);
      return detectProgram(programs, { name: AGY, minVersion: ANTIGRAVITY_MIN_VERSION, env }, checkLogin);
    },
    installStep: () => installScript(ANTIGRAVITY_INSTALL, programs.platform),
    updateStep(path) {
      const brew = brewUpgrade(path);
      return brew ? { command: null, typed: brew } : { command: { cmd: AGY, args: ['update'] }, typed: 'agy update' };
    },
    loginStep(withCode) {
      const args = withCode ? ['login', '--no-browser'] : ['login'];
      return { command: { cmd: AGY, args, env }, typed: `HOME=${quoted(home)} agy login` };
    },
    loginUrl: (output) => loginLink(output, (host) => host === 'accounts.google.com'),
    codeWanted: (output) => /paste the authorization code/i.test(output),
    validCode: (code) => CODE.test(code) || CALLBACK.test(code),
    async usage() {
      const answer = await programs.run(AGY, ['usage', '--json'], CHECK_TIMEOUT_MS, env);
      return readUsage(answer.out);
    },
  };
}
