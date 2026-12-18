# Decisions (ADRs)

This folder holds the architecture decisions of Ibis Tutor in Michael Nygard's format, following the Nygard template in [`000-template.md`](000-template.md). An ADR records a decision the team has made, or a proposal put to the team, when it shapes the structure of the code or the way we work with Claude and someone will later ask "why is it like this?".

The status of an ADR is exactly one of `Proposed`, `Accepted`, `Deprecated` or `Superseded by ADR-NNN`. Accepted ADRs are not changed: whoever wants something different writes a new ADR that supersedes the old one, and only the old one's status changes.

| ADR | Title | Status |
| --- | --- | --- |
| [ADR-001](001-clean-architecture.md) | Split the main process into four layers with inward dependencies | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-002](002-mediator-with-behaviors.md) | Start every use case through one mediator with a fixed behavior chain | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-003](003-domain-events.md) | Aggregates raise domain events, the unit of work writes them | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-004](004-no-rust-for-now.md) | Keep Ibis Tutor fully TypeScript, with no native Rust part | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-005](005-practice-steps-raise-no-events.md) | A running practice raises one event when it ends, not one per step | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-006](006-commands-outside-learning-raise-no-events.md) | Commands outside the child's learning raise no events for Ibis | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-007](007-lint-format-and-file-layout.md) | Format with Prettier, check with ESLint, one class per file | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-008](008-no-comments-in-code.md) | Write no comments in code, only "why" comments | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-009](009-jobs-report-through-commands.md) | Background jobs report through commands, only the Ibis conversation writes events by hand | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-010](010-ibis-practice-steps-raise-no-events.md) | The steps of a practice with Ibis raise no events either | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-011](011-teach-workspace-is-the-subject.md) | The teach workspace is the subject and lives in the app | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-012](012-one-mission-per-subject.md) | One mission per subject, exams are stages | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-013](013-app-feedback-raises-no-events.md) | App feedback raises no events for Ibis | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-014](014-job-progress-cancel-and-file-fixes-raise-no-events.md) | Job progress, cancel and file fixes raise no events for Ibis | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-015](015-representations-are-data.md) | Representations are data in a restricted language, no types in code and no free SVG | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-016](016-driving-adapters-in-presentation.md) | Driving adapters live in presentation, driven adapters in infrastructure | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-017](017-learning-state-belongs-to-child-and-item.md) | The learning state belongs to the child and the item | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-018](018-learning-methods-are-a-toolbox.md) | Learning methods are a toolbox, and the app decides what comes next | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-019](019-maths-follows-the-maths-skill.md) | Maths follows the maths skill at every step | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-020](020-diagnosis-is-a-practice-step.md) | A diagnosis is a silent step of the practice with Ibis | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-021](021-web-sources-only-in-their-own-job.md) | Web sources only in their own job, and a find is material | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-022](022-learning-phases-are-computed.md) | Learning phases are an app rule over the methods, computed and never stored | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-023](023-representation-library.md) | Representation templates live in one shared library with versions, and Claude reuses, checks and revises them | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-024](024-lessons-are-blocks-written-by-a-job.md) | Lessons are app blocks, written ahead by a job from approved sources, and recommended by an app rule | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-025](025-reference-sheets-grow-per-topic.md) | One reference sheet per topic, extended by a job with every lesson and kept in versions | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-026](026-conversation-and-agent-orders-are-application.md) | Conversation control and agent orders are application, the infrastructure only transports | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-027](027-agent-neutral-seam.md) | An agent-neutral seam for one-shot calls and conversations | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-028](028-skills-in-one-agent-neutral-store.md) | Skills live in one agent-neutral store | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-029](029-skill-scripts-run-in-the-apps-sandbox.md) | Skill scripts run in the app's own sandbox, reached through one app tool | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-030](030-worksheet-folder-bookkeeping-raises-no-events.md) | Keeping the worksheet folder tidy raises no events for Ibis | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-031](031-sheet-feedback-is-a-note.md) | Sheet feedback is a note, and its effects are derived | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-032](032-setup-per-agent.md) | Every agent brings its own setup | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-033](033-agent-texts-in-the-log-only-in-debug.md) | Agent texts in the log only at debug, and never off the computer | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-034](034-antigravity-runs-in-the-apps-sandbox.md) | Antigravity runs in the app's sandbox, in a throwaway home per call | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-035](035-the-roster-chooses-the-agent.md) | The roster chooses the agent and changes it when a quota is used up | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-036](036-homework-photos-hold-no-solutions.md) | A homework photo is transcribed without solutions, and Ibis may use it before the approval | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-037](037-codex-through-its-app-server.md) | Codex works through its app-server, and the app reads files for it | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-038](038-languages-are-data-at-the-subject.md) | Languages are data at the subject | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-039](039-listening-is-a-direction-with-its-own-state.md) | Listening is a direction with its own learning state, and the window gets the text only to play it | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
| [ADR-040](040-codex-tool-host-and-account-model.md) | Codex may start its own tool host, and takes the default model of the account | ![Accepted](https://img.shields.io/badge/-Accepted-green) |
