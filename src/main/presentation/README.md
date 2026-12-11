# presentation

The driving side: everything that starts use cases ([ADR-016](../../../docs/adr/016-driving-adapters-in-presentation.md)). Only this layer sends requests through the mediator.

- `ipc/*Channels.ts` and `mcp/`: IPC channels and MCP tools only build a command or query and send it to the mediator. They import the mediator, command and query types, `src/shared/contracts` and `src/shared/views`, nothing else.
- `jobs/` and `startup/`: drivers that order use cases over time (`JobWorker`, `KidGate`). They hold only flow and may also import ports from `application/abstractions/` and the domain, never infrastructure.
- `compositionRoot.ts` and `handlers/`: the only place that knows all layers and wires them together.

See [ADR-001](../../../docs/adr/001-clean-architecture.md), [ADR-002](../../../docs/adr/002-mediator-with-behaviors.md) and "Architecture rules" in [`docs/architecture.md`](../../../docs/architecture.md).
