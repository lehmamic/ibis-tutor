import os from 'node:os';
import path from 'node:path';

import type { AgentJobKind, AgentTool, AgentUsage, ToolsJobError } from '../../../shared/views/setup.ts';
import type { AgentDetection, IAgentSetup } from '../../application/abstractions/IAgentSetup.ts';
import {
  BAD_CODE,
  installFirst,
  NO_LOGIN_LINK,
  NO_LOGIN_RUNNING,
  NO_TERMINAL,
  updateInTerminal,
} from '../../application/setup/messages.ts';
import type { AgentState } from '../../domain/agents/agentState.ts';
import type { AgentId, AgentSettings } from '../../domain/agents/types.ts';
import { KidError } from '../../domain/KidError.ts';
import type { AgentLimits } from '../agents/roster/AgentLimits.ts';
import { appLogger } from '../system/SwitchableLogger.ts';
import type { ToolsEngine } from './setupEngine.ts';
import type { SetupJobs } from './SetupJobs.ts';

const NO_USAGE: AgentUsage = { known: false, buckets: [] };

export type AgentSetupsDeps = {
  engine: ToolsEngine;
  jobs: SetupJobs;
  setups: readonly IAgentSetup[];
  runnable: readonly AgentId[];
  recheck: () => Promise<unknown>;
  limits: AgentLimits;
};

export class AgentSetups {
  readonly #deps: AgentSetupsDeps;
  #detected = new Map<AgentId, AgentDetection>();

  constructor(deps: AgentSetupsDeps) {
    this.#deps = deps;
  }

  readonly stateOf = (id: AgentId): AgentState => this.#detected.get(id)?.state ?? 'checking';

  // Why all at once at the end: a job that starts during a check still sees the old, complete states.
  async check(): Promise<void> {
    const { setups } = this.#deps;
    const found = await Promise.all(setups.map(async (setup) => [setup.id, await this.#detect(setup)] as const));
    this.#detected = new Map(found);
  }

  tools(order: readonly AgentSettings[]): AgentTool[] {
    return order.flatMap(({ id }) => {
      const setup = this.#deps.setups.find((s) => s.id === id);
      return setup ? [this.#tool(setup)] : [];
    });
  }

  install(id: AgentId): void {
    const { engine, jobs, recheck } = this.#deps;
    jobs.start({
      kind: 'install',
      agentId: id,
      command: this.#setup(id).installStep().command,
      done: async (code) => {
        engine.addToPath(path.join(os.homedir(), '.local', 'bin'));
        await recheck();
        if (this.stateOf(id) !== 'missing') return { ok: true };
        return { ok: false, error: code === 0 ? 'notFoundAfterInstall' : 'installFailed' };
      },
    });
  }

  update(id: AgentId): void {
    const { jobs, recheck } = this.#deps;
    const setup = this.#installed(id);
    const { command } = setup.updateStep(this.#detected.get(id)?.path);
    if (!command) throw new KidError(updateInTerminal(setup.program));
    jobs.start({
      kind: 'update',
      agentId: id,
      command,
      done: async (code) => {
        await recheck();
        if (code !== 0) return { ok: false, error: 'updateFailed' };
        return this.stateOf(id) === 'tooOld' ? { ok: false, error: 'stillTooOld' } : { ok: true };
      },
    });
  }

  login(id: AgentId, withCode: boolean): void {
    const { jobs, recheck, limits } = this.#deps;
    const setup = this.#installed(id);
    jobs.start({
      kind: 'login',
      agentId: id,
      command: setup.loginStep(withCode).command,
      read: (output) => ({ url: setup.loginUrl(output), codeWanted: setup.codeWanted(output) }),
      done: async (code, missing) => {
        await recheck();
        if (this.stateOf(id) === 'ready') {
          limits.clear(id);
          return { ok: true };
        }
        const error: ToolsJobError = missing ? 'programGone' : code === 0 ? 'loginNotArrived' : 'loginFailed';
        return { ok: false, error };
      },
    });
  }

  sendCode(code: string): void {
    const { jobs } = this.#deps;
    const login = jobs.runningLogin;
    if (!login) throw new KidError(NO_LOGIN_RUNNING);
    const clean = code.trim();
    if (!this.#setup(login.agentId).validCode(clean)) throw new KidError(BAD_CODE);
    jobs.write(clean + '\n');
  }

  // Why the link of the job: only the link the agent printed is opened, never one sent from the window.
  openLoginPage(): void {
    const { engine, jobs } = this.#deps;
    const url = jobs.runningLogin?.url;
    if (!url) throw new KidError(NO_LOGIN_LINK);
    engine.openUrl(url);
  }

  async terminal(id: AgentId, kind: AgentJobKind): Promise<void> {
    const { engine } = this.#deps;
    if (engine.platform !== 'darwin') throw new KidError(NO_TERMINAL);
    const setup = this.#setup(id);
    const steps = {
      install: () => setup.installStep(),
      update: () => setup.updateStep(this.#detected.get(id)?.path),
      login: () => setup.loginStep(false),
    };
    await engine.openTerminal(steps[kind]().typed);
  }

  async usage(id: AgentId): Promise<AgentUsage> {
    return this.stateOf(id) === 'ready' ? ((await this.#setup(id).usage?.()) ?? NO_USAGE) : NO_USAGE;
  }

  async #detect(setup: IAgentSetup): Promise<AgentDetection> {
    try {
      return await setup.detect();
    } catch (e) {
      appLogger.warn('setup', 'agent.check.failed', { agent: setup.id }, e);
      return { state: 'missing', problem: e instanceof Error ? e.message : String(e) };
    }
  }

  #tool(setup: IAgentSetup): AgentTool {
    const detected = this.#detected.get(setup.id);
    const update = setup.updateStep(detected?.path);
    const limit = this.#deps.limits.of(setup.id);
    return {
      state: 'checking',
      ...detected,
      id: setup.id,
      label: setup.label,
      program: setup.program,
      runnable: this.#deps.runnable.includes(setup.id),
      minVersion: setup.minVersion,
      installCommand: setup.installStep().typed,
      updateCommand: update.typed,
      updateInApp: update.command !== null,
      hasUsage: !!setup.usage,
      ...(limit ? { limit } : {}),
    };
  }

  #setup(id: string | undefined): IAgentSetup {
    const setup = this.#deps.setups.find((s) => s.id === id);
    if (!setup) throw new Error(`No setup for the agent ${id}`);
    return setup;
  }

  #installed(id: AgentId): IAgentSetup {
    const setup = this.#setup(id);
    if (this.stateOf(id) === 'missing') throw new KidError(installFirst(setup.program));
    return setup;
  }
}
