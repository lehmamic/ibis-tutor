# Decisions (ADRs)

This folder holds the architecture decisions of Ibis Tutor in Michael Nygard's format: context, decision, status, consequences. An ADR is written when a decision shapes the structure of the code or the way we work with Claude, and someone will later ask "why is it like this?".

Accepted ADRs apply and are not renegotiated. An ADR is not changed afterwards: whoever wants something different writes a new ADR that supersedes the old one, and sets the old one's status to "Superseded by ADR-NNN". Template: [`000-template.md`](000-template.md).

| No. | Title | Status | Date |
| --- | --- | --- | --- |
| [001](001-clean-architecture.md) | Clean Architecture with four layers in `src/main` | Accepted | 2026-12-08 |
| [002](002-mediator-with-behaviors.md) | One mediator with behaviors for IPC and MCP | Accepted | 2026-12-08 |
| [003](003-domain-events.md) | Domain events from the aggregates | Accepted, amended by ADR-005 and ADR-006 | 2026-12-08 |
| [004](004-no-rust-for-now.md) | No native Rust part for now | Accepted | 2026-12-08 |
| [005](005-practice-steps-raise-no-events.md) | The steps of a running practice raise no events | Accepted | 2026-12-08 |
| [006](006-commands-outside-learning-raise-no-events.md) | Commands outside the kid's learning raise no events | Accepted | 2026-12-09 |
| [007](007-lint-format-and-file-layout.md) | ESLint checks, Prettier formats, one class per file | Accepted | 2026-12-10 |
| [008](008-no-comments-in-code.md) | No comments in code, only "why" comments | Accepted | 2026-12-10 |
