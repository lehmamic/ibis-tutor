# ADR-002: Ein Mediator mit Behaviors für IPC und MCP

- **Status:** Akzeptiert
- **Datum:** 2026-12-08

## Kontext

Ibis Tutor hat zwei Einstiege in dieselben Use Cases: IPC-Kanäle für die Oberfläche und MCP-Tools für Claude. Jeder Einstieg macht die Querschnittsarbeit selbst:

- IPC prüft Eingaben mit `text(x, n)` und ähnlichen Helfern, MCP mit zod-Schemas.
- Eltern-Aktionen rufen `parentsOnly()` von Hand auf.
- Sperren (`planLock`, `…Now`-Zwillinge von Funktionen), Speichern und Ereignisse organisiert jeder Handler selbst.

Ein neuer Einstieg oder ein neues Tool kann so eine Prüfung, das Eltern-Passwort oder ein Ereignis vergessen, ohne dass es auffällt.

## Entscheid

Wir führen einen Mediator ein. Er ist der einzige Weg, wie IPC-Kanäle und MCP-Tools einen Use Case auslösen: Sie bauen ein Command oder eine Query und schicken es an den Mediator, sonst nichts.

Der Mediator schickt jede Anfrage durch eine feste Kette von Behaviors, danach an den Handler:

1. **RequestLogging**: protokolliert Anfrage, Dauer und Fehler und übersetzt Fehler in Meldungen für das Kind (heute `KidError` → `forKid`).
2. **DataFolder**: stellt sicher, dass der Datenordner bereit ist (er fehlt nicht, und es läuft kein Umzug; heute `handle()` in `index.ts`). Die Migrationen laufen weiter beim App-Start.
3. **Validation**: prüft die Eingabe mit dem zod-Schema, das am Command hängt.
4. **Authorization**: prüft die Rechte am Command (zum Beispiel «nur Eltern») gegen den Akteur aus `ICurrentActor` (Kind, Ibis, App, Eltern). Ersetzt `parentsOnly()` von Hand.
5. **UnitOfWork**: eine Sperre pro Kind, speichert atomar und schreibt danach die Domain Events (siehe [ADR-003](003-domain-events.md)).

## Konsequenzen

- Validierung, Elternrechte, Sperren und Speichern stehen an einer Stelle und werden einmal getestet. Ein neues MCP-Tool oder ein neuer IPC-Kanal erbt alles.
- Die Sperren-Konvention mit `planLock` und `…Now`-Zwillingen fällt weg.
- Handler lassen sich mit In-Memory-Repositories testen, ohne Electron und ohne Dateien.
- Beim Lesen gibt es eine Indirektion mehr: Vom IPC-Kanal zum Code führt der Weg über den Command-Typ.
- Sobald der Mediator steht (CA 4/5), laufen neue Use Cases nur noch über ihn. Bis dahin gelten die alten Wege.
