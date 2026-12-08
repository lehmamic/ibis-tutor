# ADR-004: Vorerst kein nativer Rust-Teil

- **Status:** Akzeptiert
- **Datum:** 2026-12-08

## Kontext

Magpie, das Vorbild für das Prinzip «Dateien sind das System of Record», nutzt Rust für Parser, Index, Watcher, Log-Cursors und den Schreibpfad. Dort lohnt es sich: grosse Dateien, mehrere Schreiber, eine schnelle CLI, grosse Logs.

Ibis Tutor hat nichts davon: wenige Kilobyte JSON pro Kind, nur der Hauptprozess schreibt, es gibt keinen Watcher und keine CLI. Magpie zeigt ausserdem, dass Rust als Kopie neben TypeScript eigene Paritätstests braucht.

Ein nativer Teil kostet zudem dauerhaft: Rust-Toolchain im Build, Universal-Binary für Intel und Apple Silicon, zusätzliches Signieren und Notarisieren.

## Entscheid

Ibis Tutor bleibt ganz in TypeScript. Robustes Speichern lösen wir in TypeScript (CA 3).

Braucht Ibis später etwas Natives (zum Beispiel Volltextsuche oder Sprache offline), dann so:

- als ganzes Modul und Adapter hinter einer Abstraction in `infrastructure/` (siehe [ADR-001](001-clean-architecture.md)),
- nie in Domain oder Use Cases,
- nie als Kopie von TypeScript-Logik daneben,
- und nur mit einem neuen ADR.

## Konsequenzen

- Kein zweiter Toolchain, kein zusätzlicher Aufwand beim Signieren, ein Testlauf für alles.
- Wenn Leistung je ein Problem wird, messen wir zuerst und entscheiden mit einem neuen ADR.
- Details und die Tabelle der geprüften Kandidaten stehen in der Rust-Analyse `docs/analysen/rust-native.md` (folgt mit CA 2, «Clean Architecture: Rust-Analyse festhalten»).
