# Entscheide (ADRs)

Hier stehen die Architektur-Entscheide von Ibis Tutor im Format von Michael Nygard: Kontext, Entscheid, Status, Konsequenzen. Ein ADR entsteht, wenn ein Entscheid die Struktur des Codes oder die Arbeitsweise mit Claude prägt und später jemand fragen wird «warum ist das so?».

Akzeptierte ADRs gelten und werden nicht neu verhandelt. Ein ADR wird nicht nachträglich geändert: Wer etwas anders will, schreibt ein neues ADR, das das alte ablöst, und setzt beim alten den Status auf «Abgelöst durch ADR-NNN». Vorlage: [`000-vorlage.md`](000-vorlage.md).

| Nr. | Titel | Status | Datum |
| --- | --- | --- | --- |
| [001](001-clean-architecture.md) | Clean Architecture mit vier Schichten in `src/main` | Akzeptiert | 2026-12-08 |
| [002](002-mediator-mit-behaviors.md) | Ein Mediator mit Behaviors für IPC und MCP | Akzeptiert | 2026-12-08 |
| [003](003-domain-events.md) | Domain Events aus den Aggregaten | Akzeptiert | 2026-12-08 |
| [004](004-kein-rust-vorerst.md) | Vorerst kein nativer Rust-Teil | Akzeptiert | 2026-12-08 |
