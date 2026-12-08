# presentation

IPC channels, MCP tools and the composition root (`compositionRoot.ts`). IPC channels and MCP tools only build a command or query and send it to the mediator: they import the mediator, command and query types, `src/shared/contracts` and `src/shared/views`, nothing else. Only the composition root knows all layers and wires them together. See [ADR-001](../../../docs/adr/001-clean-architecture.md), [ADR-002](../../../docs/adr/002-mediator-with-behaviors.md) and "Architecture rules" in [`docs/architecture.md`](../../../docs/architecture.md).
