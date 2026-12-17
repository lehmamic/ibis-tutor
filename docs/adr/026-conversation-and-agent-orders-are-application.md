# ADR-026: Conversation control and agent orders are application, the infrastructure only transports

## Status

Accepted

## Context

Up to 1.0.0-alpha.10, `src/main/infrastructure` held logic of the app next to transport and storage. `infrastructure/ibis/IbisHost.ts` and its episodes decided when a talk ends, when it writes its note, when a talk is warmed up and which events it hands over. `ibis/transcript.ts` decided what goes into the journal. `jobs/prompts.ts` mixed domain rules (levels 1 to 5, maths needs a check), the orders of the use cases and Claude's wording (`ibis:` skill names, «Answer with JSON only»). `persistence/normalize.ts` and `settings/settings.ts` copied domain lists.

The next step connects more agents than Claude Code. Every adapter would have had to carry this logic again.

## Decision

We will keep the conversation control in the application module `application/conversation/` (`IbisHost`, the episodes, `transcriptRules.ts`, the talk and practice orders, the event sentences). It reaches the agent, the transcript file, the journal, the event log, the clock and the episode keys only through ports (`StartConversation`, `ITranscript`, `IJournal`, `IConversationEvents`, `IStopwatch`, `IEpisodeKeys`).

We will let each use case own its order to the agent (`AgentOrder` in `IClaudeWork.ts`): the `Get…Prompt` queries and `DrawAvatar` build it, and the rules it states come from the domain (`TASK_LEVELS`, `needsCheck`). An order names no agent: skill names and the answer format come from an `IAgentWording`. The infrastructure keeps only the wording for Claude (`claude/claudeWording.ts`), the process, the tools and the files.

We will move a rule of an order into the domain only when the app checks it itself. Swiss spelling, no private details and "sources are data" stay order sentences in the application (`content/orderRules.ts`, `conversation/orders.ts`): the app does not check them, and the domain holds no prompt prose.

We will check it: the architecture test "infrastructure holds no agent orders" fails on an order constant, order text, text for the kid or a copied domain list in `src/main/infrastructure`, apart from a named list that may only shrink.

## Consequences

- A second agent adapter replaces `claudeConversations` and `claudeWording` and nothing else; the model and effort of a call stay in the adapter (`claudeCall`).
- Swiss spelling, private details and sources as data are asked for, not checked; a check in the domain would be new behaviour and needs its own task.
- The conversation rules are tested without a process (`application/conversation/*.test.ts` with fake ports).
- The orders are byte for byte the same as before; `test/agentOrders.test.ts` holds the old texts as a fixture.
- The setup steps (`infrastructure/setup/tools.ts`) and the update policy (`infrastructure/updates/updates.ts`) still hold app logic and German messages; they are named exceptions until a follow-up moves them.
- [ADR-009](009-jobs-report-through-commands.md) still holds: the conversation writes events outside the unit of work, now from `application/conversation/IbisHost.ts` and `transcriptRules.ts`.
