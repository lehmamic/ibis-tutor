# infrastructure

The driven side: implements the interfaces from `application/abstractions/`: files and migrations, Claude Code (`jobs/ClaudeWork.ts` behind `IClaudeWork`), PDF, updates. May import `domain` and `application` ports, never `presentation`, never the mediator or a command or query, and never sends a request ([ADR-016](../../../docs/adr/016-driving-adapters-in-presentation.md)). See [ADR-001](../../../docs/adr/001-clean-architecture.md) and "Architecture rules" in [`docs/architecture.md`](../../../docs/architecture.md).
