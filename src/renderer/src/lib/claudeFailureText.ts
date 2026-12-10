import type { ClaudeFailure } from '../../../shared/views/setup.ts';

type FailureText = { what: string; kid: string; parents: string };

export const CLAUDE_FAILURE_TEXT: Record<ClaudeFailure, FailureText> = {
  notFound: {
    what: 'Claude Code ist auf diesem Computer nicht zu finden.',
    kid: 'Frag deine Eltern: Sie können Claude Code in den Einstellungen installieren.',
    parents: 'Installiere Claude Code hier oben und prüfe dann nochmals.',
  },
  notLoggedIn: {
    what: 'Claude Code ist nicht angemeldet.',
    kid: 'Frag deine Eltern: Sie können sich in den Einstellungen anmelden.',
    parents: 'Melde dich hier oben bei Claude an und prüfe dann nochmals.',
  },
  timeout: {
    what: 'Claude hat zu lange gebraucht.',
    kid: 'Versuch es nochmals. Passiert das oft, sollen deine Eltern in den Einstellungen den Testaufruf machen.',
    parents: 'Versuch es nochmals. Bleibt es langsam, wähle in den Einstellungen ein schnelleres Modell.',
  },
  cancelled: {
    what: 'Abgebrochen.',
    kid: '',
    parents: '',
  },
  badAnswer: {
    what: 'Das Bild von Ibis war nicht in Ordnung.',
    kid: 'Versuch es nochmals, vielleicht mit einer einfacheren Beschreibung.',
    parents: 'Versuch es nochmals.',
  },
  failed: {
    what: 'Claude Code hatte einen Fehler.',
    kid: 'Versuch es nochmals. Hilft das nicht, finden deine Eltern den Grund im Log.',
    parents: 'Versuch es nochmals. Den genauen Grund findest du im Log (Bereich «claude»).',
  },
};
