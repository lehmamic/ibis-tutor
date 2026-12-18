import type { AgentTestResult, ToolsView } from '../../../shared/views/setup.ts';
import type { IAgent } from '../../application/abstractions/IAgent.ts';
import type { IAgentSetup } from '../../application/abstractions/IAgentSetup.ts';
import type { ISetup } from '../../application/abstractions/ISetup.ts';
import { notRunnableYet } from '../../application/setup/messages.ts';
import type { AgentState } from '../../domain/agents/agentState.ts';
import { activeAgent, type AgentRoom, chooseAgent } from '../../domain/agents/chooseAgent.ts';
import { proposeAgent } from '../../domain/agents/proposeAgent.ts';
import type { AgentId, AgentSettings } from '../../domain/agents/types.ts';
import { KidError } from '../../domain/KidError.ts';
import type { AgentLimits } from '../agents/roster/AgentLimits.ts';
import { fakeStateOf, withFake } from './agentFakes.ts';
import { AgentSetups } from './AgentSetups.ts';
import { testAgent } from './agentTest.ts';
import { type MathPython, type PythonOptions, PythonSetup } from './PythonSetup.ts';
import type { ToolsEngine } from './setupEngine.ts';
import { SetupJobs } from './SetupJobs.ts';

export type ToolsDeps = {
  engine: ToolsEngine;
  push: (view: ToolsView) => void;
  python: PythonOptions;
  setups: readonly IAgentSetup[];
  adapters: Partial<Record<AgentId, Pick<IAgent, 'ask'>>>;
  order: () => AgentSettings[];
  limits: AgentLimits;
  fake?: string;
  pythonFake?: string;
};

export type Tools = ISetup & {
  mathPython(): MathPython | null;
  activeAgent(): AgentId;
  stateOf(id: AgentId): AgentState;
  onChange(listener: (view: ToolsView) => void): void;
  stop(): void;
};

export function createTools(deps: ToolsDeps): Tools {
  const { engine, push, adapters, order, limits } = deps;
  const { fake = process.env.IBIS_TOOLS_FAKE, pythonFake = process.env.IBIS_PYTHON_FAKE } = deps;
  const setups = deps.setups.map((setup) => withFake(setup, fake));
  const runnable = setups.map((setup) => setup.id).filter((id) => adapters[id]);
  const listeners: ((view: ToolsView) => void)[] = [];
  let checking: Promise<ToolsView> | null = null;

  // Why this order: the engine room hears it first (Ibis may start again),
  // then the window (its Ibis panel opens a talk).
  const changed = () => {
    const v = view();
    for (const listener of listeners) listener(v);
    push(v);
  };
  // Why a new check: one already running started before the job ended (old PATH, no stamp yet).
  const recheck = async () => {
    // Why silent: the running check shows its own result; only its end matters here.
    await checking?.catch(() => {});
    return check();
  };

  const jobs = new SetupJobs(engine, changed);
  const agents = new AgentSetups({ engine, jobs, setups, runnable, recheck, limits });
  const python = new PythonSetup({ engine, jobs, options: deps.python, recheck, fake: pythonFake });

  const room = (): AgentRoom => ({
    list: order(),
    stateOf: agents.stateOf,
    runnable,
    lockedUntil: (id) => limits.lockedUntil(id),
  });
  const active = () => activeAgent(room());
  const usedUp = (): Pick<ToolsView, 'usedUpUntil'> => {
    const choice = chooseAgent(room());
    return 'reason' in choice && choice.reason === 'exhausted' ? { usedUpUntil: choice.resetsAt } : {};
  };
  limits.onChange(changed);
  const view = (): ToolsView => ({
    agents: agents.tools(order()),
    active: active(),
    ...usedUp(),
    proposed: proposeAgent(agents.stateOf, runnable),
    python: python.tool,
    job: jobs.current,
    terminal: engine.platform === 'darwin',
  });

  async function checkNow(): Promise<ToolsView> {
    await Promise.all([agents.check(), python.check()]);
    changed();
    return view();
  }
  function check(): Promise<ToolsView> {
    checking ??= checkNow().finally(() => {
      checking = null;
    });
    return checking;
  }
  const viewAfter = (step: () => void): ToolsView => {
    step();
    return view();
  };

  return {
    view,
    check,
    activeAgent: active,
    stateOf: agents.stateOf,
    mathPython: () => python.mathPython,
    onChange: (listener) => void listeners.push(listener),
    agentsChanged: () => viewAfter(changed),
    install: (id) => viewAfter(() => agents.install(id)),
    update: (id) => viewAfter(() => agents.update(id)),
    login: (id, withCode) => viewAfter(() => agents.login(id, withCode)),
    sendCode: (code) => viewAfter(() => agents.sendCode(code)),
    openLoginPage: () => agents.openLoginPage(),
    cancel: () => viewAfter(() => jobs.cancel()),
    terminal: async (id, kind) => {
      await agents.terminal(id, kind);
      return view();
    },
    usage: (id) => agents.usage(id),
    async testCall(id): Promise<AgentTestResult> {
      const adapter = adapters[id];
      if (!adapter) throw new KidError(notRunnableYet(setups.find((s) => s.id === id)?.program ?? id));
      const result = await testAgent(adapter, fakeStateOf(fake, id));
      if (result.ok) limits.clear(id);
      if (!result.ok && result.reason === 'exhausted') limits.lock(id, result.limit?.resetsAt);
      else if (result.limit?.level === 'warning') limits.warn(id, result.limit.resetsAt);
      return result;
    },
    python: {
      install: async () => {
        await python.install();
        return view();
      },
      xcode: async () => {
        await python.xcode();
        return view();
      },
      openDownload: () => python.openDownload(),
    },
    stop: () => jobs.stop(),
  };
}
