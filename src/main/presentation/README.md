# presentation

The driving side: everything that starts use cases ([ADR-016](../../../docs/adr/016-driving-adapters-in-presentation.md)). Only this layer sends requests through the mediator.

| Path | Holds |
|---|---|
| `ipc/*Channels.ts` | The window's channels, one request per channel. |
| `mcp/talkTools.ts` | The tools of a talk with Ibis, the subject workspace tools included. |
| `mcp/practiceTools.ts` | The tools of a practice with Ibis. |
| `mcp/ibisTools.ts` | Registers the talk or the practice tools for a conversation. |
| `mcp/toolMaker.ts` | Registers one tool with its `*Args` shape and turns an error into a tool error. |
| `jobs/JobWorker.ts` | The driver of background jobs: runs, reports and checks jobs through the mediator and hands Claude work to `IAgentWork`. |
| `startup/Startup.ts` | The driver of the start: migrations, settings, skill store, window, then the kids through `KidGate`, the Claude check, updates and the job resume. |
| `startup/KidGate.ts` | Holds back a kid's requests at start until that kid is prepared. |
| `handlers/` | The registration lists of Ibis' handlers (`ibisHandlers.ts`) and of the subject workspace's handlers (`workspaceHandlers.ts`), part of the composition root. |
| `compositionRoot.ts` | Wires all layers, registers every handler and builds the drivers. |

- IPC channels and MCP tools import the mediator, request types, `src/shared/contracts`, `src/shared/views` and the presentation itself, nothing else.
- An MCP tool takes the `*Args` shape its command or query exports and builds no zod shape of its own.
- Drivers in `jobs/` and `startup/` hold only flow. They may also import ports from `application/abstractions/` and the domain, never infrastructure.
- Only the composition root and `handlers/` name a handler.

See [ADR-001](../../../docs/adr/001-clean-architecture.md), [ADR-002](../../../docs/adr/002-mediator-with-behaviors.md) and "Architecture rules" in [`docs/architecture.md`](../../../docs/architecture.md).
