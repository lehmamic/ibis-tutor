# presentation

The entry points of the main process: IPC channels, MCP tools and the composition root. They only build a command or query and send it to the mediator. See [ADR-001](../../../docs/adr/001-clean-architecture.md), [ADR-002](../../../docs/adr/002-mediator-with-behaviors.md) and "Architecture rules" in [`docs/architecture.md`](../../../docs/architecture.md).

| Path | Holds |
|---|---|
| `ipc/*Channels.ts` | The window's channels, one request per channel. |
| `mcp/talkTools.ts` | The tools of a talk with Ibis, the subject workspace tools included. |
| `mcp/practiceTools.ts` | The tools of a practice with Ibis. |
| `mcp/ibisTools.ts` | Registers the talk or the practice tools for a conversation. |
| `mcp/toolMaker.ts` | Registers one tool with its `*Args` shape and turns an error into a tool error. |
| `handlers/` | The registration lists of Ibis' handlers (`ibisHandlers.ts`) and of the subject workspace's handlers (`workspaceHandlers.ts`), part of the composition root. |
| `compositionRoot.ts` | Wires all layers and registers every handler. |

- IPC channels and MCP tools import the mediator, request types, `src/shared/contracts`, `src/shared/views` and the presentation itself, nothing else.
- An MCP tool takes the `*Args` shape its command or query exports and builds no zod shape of its own.
- Only the composition root and `handlers/` name a handler.
