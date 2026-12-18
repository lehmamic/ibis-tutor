import type { AgentDetection, IAgentSetup } from '../../application/abstractions/IAgentSetup.ts';
import type { AgentId } from '../../domain/agents/types.ts';

type FakeState = AgentDetection['state'];
const STATES: readonly string[] = ['missing', 'tooOld', 'loggedOut', 'ready'] satisfies FakeState[];
const OLD_VERSION = '1.0.0';

const isFakeState = (state: string | undefined): state is FakeState => !!state && STATES.includes(state);

// Why a plain value means Claude: IBIS_TOOLS_FAKE had only Claude before there were several agents.
export function fakeStateOf(fake: string | undefined, id: AgentId): FakeState | null {
  if (!fake) return null;
  if (isFakeState(fake)) return id === 'claude' ? fake : 'missing';
  const states: Record<string, string | undefined> = Object.fromEntries(
    fake.split(',').map((pair) => pair.split('=').map((part) => part.trim())),
  );
  if (!Object.values(states).some(isFakeState)) return null;
  const state = states[id];
  return isFakeState(state) ? state : 'missing';
}

const fakeDetection = (setup: IAgentSetup, state: FakeState): AgentDetection => {
  if (state === 'missing') return { state };
  const version = state === 'tooOld' ? OLD_VERSION : setup.minVersion;
  const installed = { state, version, path: `/usr/local/bin/${setup.id}` };
  return state === 'ready' ? { ...installed, account: 'eltern@example.com' } : installed;
};

export function withFake(setup: IAgentSetup, fake: string | undefined): IAgentSetup {
  const state = fakeStateOf(fake, setup.id);
  if (!state) return setup;
  return {
    ...setup,
    detect: async () => fakeDetection(setup, state),
    models: async () => [{ id: setup.defaultModel, label: setup.defaultModel, hint: '' }],
    ...(setup.usage && {
      usage: async () => ({
        known: true,
        buckets: [{ name: `${setup.label} Models`, remaining: 0.62, resetsAt: '2030-01-07T08:00:00.000Z' }],
      }),
    }),
  };
}
