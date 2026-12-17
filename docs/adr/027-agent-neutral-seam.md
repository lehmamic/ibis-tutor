# ADR-027: An agent-neutral seam for one-shot calls and conversations

## Status

Accepted

## Context

Up to 1.0.0-alpha.10, Claude Code was wired into several places. The application spoke of `IClaudeRunner`, `ClaudeTask` and `ClaudeEffort`. `infrastructure/jobs/ClaudeWork.ts`, `worksheets/worksheetCheck.ts` and `ibis/IbisSessions.ts` held Claude tool names (`Read`, `Skill`, `WebSearch`, `mcp__ibis__…`). `IbisServer` handed out an MCP config in Claude's `mcpServers` shape. Conversations had their own port `StartConversation`. Errors were classified from Claude's text, and Claude Code's `rate_limit_event` was ignored.

The next tasks connect more agents (Antigravity, later an SDK or ACP). Each of them would have had to change jobs, conversations and the MCP server.

This ADR partly supersedes [ADR-016](016-driving-adapters-in-presentation.md) and [ADR-026](026-conversation-and-agent-orders-are-application.md):

- ADR-016: the "with what" part of a background job is now `AgentWork` (`infrastructure/jobs/AgentWork.ts`) behind `IAgentWork` (`application/abstractions/IAgentWork.ts`), on top of `IAgent`. It replaces `ClaudeWork` behind `IClaudeWork`. The split into what, when and with what stays.
- ADR-026: the conversation port `StartConversation` is now `IAgent.converse`, and `AgentOrder` lives in `IAgentWork.ts`. A second adapter implements `IAgent` with its own `wording` (for Claude `infrastructure/agents/claude/ClaudeAgent.ts` and `claudeWording.ts`) instead of replacing `claudeConversations` and `claudeWording`.

## Decision

We will reach every agent through one port, `IAgent` (`application/abstractions/IAgent.ts`):

- `ask(task)` runs a one-shot call, optionally with a JSON schema for the answer.
- `converse(job)` opens a conversation with `send`, `cancel` and `close`; events arrive through `onEvent`.
- `capabilities` says what the adapter can do (`oneShotJson`, `multiTurn`, `appTools`, `skills`, `web`, `effortLevels`, `limitEvents`).
- `wording` renders skill names and the answer format of the orders (ADR-026).

We will describe what a call may do with capabilities, not tool names: `AgentAccess` holds `readFiles`, `skills`, `skillScripts`, `web` and `appTools`. The app tools are a description (`AppToolAccess`: URL, token of the episode, tool names); the adapter chooses how to hand them over.

We will report what an agent does as normalized events: `text`, `activity`, `usage` (with the model actually used), `limit` (`warning` or `exhausted`, `resetsAt`), `error` (`timeout`, `cancelled` or `failed`) and `done`. `error` and `done` carry `ended`, which tells the end of a turn from the end of the session. A missing or logged-out agent is a setup state (`setup` on the error), not an error kind of the seam.

We will let only `src/main/infrastructure/agents/` start agent processes and know Claude's tool names and arguments. The architecture test checks both, apart from a named list that may only shrink.

## Consequences

- Claude Code is the first adapter (`infrastructure/agents/claude/ClaudeAgent.ts`). It maps `AgentAccess` to `--tools` and `--allowedTools` (`claudeArgs.ts`), keeps file tools out of `--allowedTools` and refuses the web together with files, scripts or app tools.
- A second adapter implements `IAgent` in its own folder below `infrastructure/agents/`; jobs (`AgentWork`), conversations (`IbisHost`) and the MCP server stay as they are.
- Tests of jobs and conversations use `test/fakes/FakeAgent.ts` instead of a fake `claude` program; only the adapter's tests start a process.
- The setup (installing, logging in, testing Claude Code) and the model list still name Claude; follow-up tasks AG 4 and AG 6 move them.
- Conversations ignore `text`, `usage` and `limit` for now; the call log writes a `warn` for each `limit`, and a later task uses it to choose another agent.
