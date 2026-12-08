# ADR-001: Clean Architecture mit vier Schichten in `src/main`

- **Status:** Akzeptiert
- **Datum:** 2026-12-08

## Kontext

Der Hauptprozess ist flach in Module geschnitten, wie im DM-Tool. Das trägt nicht mehr:

- `src/main/index.ts` ist zugleich Composition Root und Sammelstelle für rund 60 IPC-Handler (über 600 Zeilen). Die Datei wird fast bei jedem Feature geändert (16 der letzten 40 Commits) und ist nicht getestet.
- Ein Use Case liegt verteilt: Prüfung im IPC-Handler, Regeln im Domänenmodul, eine zweite Variante im MCP-Tool. Wer etwas ändert, muss alle Stellen finden.
- `src/shared/types.ts` mischt Domänentypen, DTOs und View-Modelle.
- Viel Code schreiben Agents. Sie halten sich an Grenzen, die im Ordnerbaum sichtbar und mit Tests geprüft sind, nicht an Konventionen im Kopf.

Den flachen Aufbau zu behalten haben wir verworfen: Die Grenzen bleiben dort nur Konvention. Der Aufbau des DM-Tools ist kein Vorbild mehr.

## Entscheid

Wir teilen `src/main` in vier Schichten, je ein Ordner:

- `domain/`: Aggregate, Wertobjekte, Regeln und Domain Events. Kein IO, keine Imports aus `node:*`, `electron` oder anderen Schichten.
- `application/`: Use Cases als Commands und Queries, die Schnittstellen nach aussen (`abstractions/`) und die Behaviors (`behaviors/`). Kennt nur `domain`.
- `infrastructure/`: setzt die Abstractions um (Dateien und Migrationen, Claude Code, PDF, Updates).
- `presentation/`: IPC-Kanäle, MCP-Tools und die Composition Root. IPC-Kanäle und MCP-Tools kennen nur den Mediator und die Contracts. Die Composition Root ist die einzige Ausnahme: Sie kennt alle Schichten und verdrahtet sie.

Abhängigkeiten zeigen nur nach innen: Presentation → Application → Domain; Infrastructure → Application. Der Renderer zeigt nur an und importiert aus `src/shared` nur Contracts und View-Modelle.

Die Benennung folgt dem world-builder:

- Use Cases liegen unter `application/<aggregat>/commands/<UseCase>` und `application/<aggregat>/queries/<UseCase>`.
- Typen heissen `XCommand` / `XCommandHandler`, `XQuery` / `XQueryHandler` und `XResponse`.
- Command (oder Query) und Handler dürfen in einer Datei `<UseCase>.ts` liegen.
- Ordner schreiben wir klein (`commands/`, `queries/`, `abstractions/`, `behaviors/`), Typen in PascalCase.

## Konsequenzen

- Ein Use Case steht an einer Stelle. IPC und MCP rufen denselben Handler auf (siehe [ADR-002](002-mediator-mit-behaviors.md)).
- Die Schichtregeln werden als Test durchgesetzt (`test/architecture.test.ts`, folgt mit CA 4), mit einer Ausnahmeliste für alten Code, die nur schrumpfen darf.
- Pro Use Case gibt es mehr Zeremonie (Command, Handler, Response). Das nehmen wir für die klaren Grenzen in Kauf.
- Das ist ein Zielbild. Bestehender Code zieht schrittweise um (CA 4–8). Sobald Mediator und Schichtordner stehen (CA 4/5), entstehen neue Use Cases nur noch dort. Bis dahin gelten die bestehenden Wege. Die Migrationen ziehen unverändert nach `infrastructure/persistence/migrations/`.
- Alles bleibt TypeScript (siehe [ADR-004](004-kein-rust-vorerst.md)).
