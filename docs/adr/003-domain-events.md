# ADR-003: Domain Events aus den Aggregaten

- **Status:** Akzeptiert
- **Datum:** 2026-12-08

## Kontext

Ibis erfährt, was das Kind von Hand tut, über Ereignisse in `events.jsonl`. Die Regel lautet: Jede Aktion wird ein Ereignis. Heute entsteht es an verschiedenen Orten:

- Lernziele (`goals.ts`) melden ihre Ereignisse in der Domäne.
- Themen, Fächer, Material und Arbeitsblätter rufen `pushEvent` im IPC-Handler auf, mit frei geschriebenem Text.

Ein neuer Einstieg (etwa ein MCP-Tool) kann das Ereignis vergessen, und derselbe Vorgang klingt je nach Stelle anders.

## Entscheid

Die Aggregate lösen Domain Events selbst aus, als Teil der Änderung: `goal.rename(…)` erzeugt `GoalRenamed`. Handler und Tools rufen kein `pushEvent` mehr auf.

Das `UnitOfWorkBehavior` (siehe [ADR-002](002-mediator-mit-behaviors.md)) holt die Events nach erfolgreichem Speichern aus den Aggregaten, schreibt sie nach `events.jsonl` und macht daraus an einer Stelle den englischen Text für Ibis.

Aggregate dürfen auf Events anderer Aggregate reagieren, zum Beispiel ziehen Ziele bei `TopicMerged` nach. Das geht über den world-builder hinaus, der Events nur nach aussen meldet.

## Konsequenzen

- Die Regel «jede Aktion wird ein Ereignis» gilt für jeden Einstieg von selbst. Ein Konventionstest prüft, dass jeder schreibende Handler ein Event erzeugt.
- Event-Typen sind Code und lassen sich testen; der Text für Ibis steht an einer Stelle.
- Voraussetzung ist ein robustes Lesen und Leeren der Ereignisse (`takeEvents`, CA 3).
- Sobald Mediator und UnitOfWork stehen (CA 4/5), erzeugt neuer Code nur Domain Events. Bis dahin und im alten Code bleibt `pushEvent`.
