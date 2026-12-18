# ADR-035: The roster chooses the agent and changes it when a quota is used up

## Status

Accepted

## Context

Two adapters stand behind `IAgent` ([ADR-027](027-agent-neutral-seam.md)): Claude Code and Antigravity ([ADR-034](034-antigravity-runs-in-the-apps-sandbox.md)). The settings hold an ordered list of agents, the setup knows the state of each one ([ADR-032](032-setup-per-agent.md)). Nothing chose between them, so a used-up quota stopped Ibis although another agent was ready.

- Claude Code reports a used-up quota as a `rate_limit_event`, mostly with the time of the reset. agy reports it only as an error at the end of a run; the time is in `agy usage`.
- An agent keeps its conversation in its own process. Another agent cannot read it.
- What counts for the child (plan, practice, results, journal) is in files, not in the conversation of the agent.

## Decision

We will put a roster (`infrastructure/agents/roster/AgentRoster.ts`) in front of the adapters that fulfils `IAgent` itself. Callers do not know which agent works.

- **Choice:** the first agent of the list that is switched on, ready, not locked and able to do the order (`chooseAgent` in `domain/agents/`). The setup shows the active agent by the same rule.
- **Trigger:** only the error kind `exhausted` changes the agent. Every other error stays with the caller. An adapter checks for a missing login before it reports `exhausted`. A refusal while Claude goes on with paid overage does not count.
- **Lock:** a used-up agent is locked until its reset (`AgentLimits`). Without a known reset the roster asks for the quota once; if that gives no time, the lock lasts 15 minutes. A failure without a reset never shortens a lock that lasts longer. A finished login or a test call that answers opens the lock. Locks live in memory only.
- **Order:** the whole order is sent again to the next agent, each agent at most once. A job keeps the name of its agent and the agent it stands in for (`agent`, `insteadOf`).
- **Conversation:** the episode, its app tools and its state stay. The next agent gets the same instructions, a recap (`orders.ts`) and the open message. The recap never holds the solution of an open task.
- **Nobody left:** the order fails with a message that names the reason: no agent can do it, not ready, or used up until a time. When no agent is ready, the roster also asks the setup to check again, so a login outside the app counts from the next order on.
- **Wording:** all adapters share one wording (`shared/agentWording.ts`). Why: an order is rendered before the agent is chosen.

We considered:

| Alternative | Why not |
| --- | --- |
| Each caller chooses its agent | The rule would live in jobs, conversations, avatars and tests. |
| Change the agent on every error | A broken order would use up the quota of both agents, and a real fault would stay hidden. |
| Save the locks in a file | A start asks the agent anew after one failed call; a wrong lock would outlive a restart. |
| Hand the whole transcript to the next agent | It is long, and the state of the practice is already in the files. |

## Consequences

- A used-up quota of one agent does not stop the child. The child gets no message about the change.
- Antigravity is connected in `compositionRoot.ts` on macOS; this replaces the last consequence of ADR-034. Elsewhere only Claude Code is in the roster.
- A source search still needs Claude. While Claude is locked it fails with a message that says so.
- After the change the next agent has not seen earlier rounds word for word. It knows them only from the recap and the tools.
- An order that fails near its end costs its whole time again.
- `IBIS_LIMIT_FAKE` forces a used-up quota, so `scripts/live-failover.ts` checks the change without using one up.
