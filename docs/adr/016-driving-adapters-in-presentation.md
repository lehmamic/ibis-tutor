# ADR-016: Driving adapters live in presentation, driven adapters in infrastructure

## Status

Accepted

## Context

[ADR-001](001-clean-architecture.md) splits the outer ring into `presentation` and `infrastructure` but does not say which code belongs where. The job runner (`infrastructure/jobs/JobRunner.ts`) played both roles. It drove the application: at start it resumed jobs and approved waiting ones, and while a job ran it sent `StartJobRun`, `RecordJobProgress`, `RecordJobResult`, `FailJob`, `ApproveJob`, `FinishCheckJob`, `RecordWorksheetCheck` and three prompt queries through the mediator. It was also driven: it called Claude, counted PDF pages, built prompts and drew avatars for the application. The composition root handed it the mediator as the only exception to "nothing in infrastructure sends a request". [ADR-009](009-jobs-report-through-commands.md) decided that jobs report through commands, but not in which layer the runner lives. `KidGate`, which holds back requests until a kid is prepared at start, also sat in `infrastructure/system/`.

Ports and Adapters names the two roles: a driving adapter calls the application, a driven adapter is called by it.

## Decision

We will put every driving adapter in `presentation` and every driven adapter in `infrastructure`, and only `presentation` sends requests through the mediator.

- A driving adapter is code that starts use cases: IPC channels, MCP tools, the start-up routine and background drivers. It sends commands and queries and holds only flow: order, retries, cancel state, notifications.
- A driver that orders use cases over time (`presentation/jobs/`, `presentation/startup/`) may also use ports from `application/abstractions/` and pure domain rules. Channels and tools may not.
- A driven adapter implements a port of the application: files, Claude, PDF, prompts, the window. It never imports the mediator or a request module and never calls `mediator.send`.
- A port never imports a request module. The types it names live in the port or the domain, so an adapter cannot reach a use case through the port.
- A background job is split into three parts: what is done (use cases in `application` and `domain`), when and why it runs (`presentation/jobs/JobWorker.ts`, which also implements `IJobs`) and with what it works (`infrastructure/jobs/ClaudeWork.ts` behind `IClaudeWork`).
- A driven adapter that must tell the application about something gets a callback from the composition root, which turns it into a request (`IbisSessions` hands finished talk events over as `HandOverIbisEventsCommand`). The send stays in presentation, but the trigger sits in infrastructure, and no check sees it: a new callback of this kind is a review point.
- Start-up housekeeping that changes no aggregate (removing leftover temp files, migrations, installing the plugin) may call infrastructure directly from the start-up driver in the composition root.

## Consequences

- The architecture test rule `infrastructure-no-mediator` forbids imports of `Mediator.ts` and of `application/<area>/commands|queries/` and any `mediator.send` or `.send(…Command|Query` in `infrastructure/`, without an exception list.
- The rule `ports-no-requests` forbids imports of `application/<area>/commands|queries/` in `application/abstractions/`.
- The rule `presentation-mediator-only` allows ports and domain imports only in the driver folders `presentation/jobs/` and `presentation/startup/`.
- `IJobs` keeps `start`, `cancel`, `busyJobs` and `approveWaiting`. For the application it is the driven port "run this job in the background"; the worker is its only implementation and drives the use cases.
- Avatar drawing moves from `IJobs` to `IClaudeWork`, because it is Claude work without a job.
- A new background flow is a driver in `presentation` plus a port for the work it needs. Its Claude or file work never moves into the driver.
- Extends [ADR-001](001-clean-architecture.md) and [ADR-009](009-jobs-report-through-commands.md).
