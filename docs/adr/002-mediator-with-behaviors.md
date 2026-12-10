# ADR-002: Start every use case through one mediator with a fixed behavior chain

## Status

Accepted

## Context

Ibis Tutor has two entry points into the same use cases: IPC channels for the window and MCP tools for Claude. Each entry point did the cross-cutting work itself. IPC checked input with small helpers, MCP with zod schemas, parent actions called `parentsOnly()` by hand, and every handler organised its own locks, saving and events.

A new channel or tool could forget a check, the parent password or an event without anyone noticing.

## Decision

We will let IPC channels and MCP tools start a use case only by sending a command or query to a mediator. The mediator runs every request through a fixed chain of behaviors (logging, data folder, validation, authorization, unit of work) before the handler.

## Consequences

- Validation, parent permissions, locks and saving live in one place and are tested once. A new channel or tool inherits all of it.
- The hand-made lock conventions in the handlers go away.
- Handlers can be tested with in-memory repositories, without Electron and without files.
- Reading the code has one more indirection: the way from a channel to the code goes through the command type.
- What each behavior does is described in [docs/architecture.md](../architecture.md#mediator-and-behaviors). The unit of work also writes the domain events (see [ADR-003](003-domain-events.md)).
