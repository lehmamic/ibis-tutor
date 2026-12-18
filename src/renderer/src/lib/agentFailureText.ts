import type { AgentFailure, AgentTool } from '../../../shared/views/setup.ts';

type FailureText = { what: string; kid: string; parents: string };

type FailedAgent = Pick<AgentTool, 'id' | 'program'>;

const textsFor = ({ id, program }: FailedAgent): Record<AgentFailure, FailureText> => ({
  notFound: {
    what: `${program} ist auf diesem Computer nicht zu finden.`,
    kid: `Frag deine Eltern: Sie können ${program} in den Einstellungen installieren.`,
    parents: `Installiere ${program} hier oben und prüfe dann nochmals.`,
  },
  notLoggedIn: {
    what: `${program} ist nicht angemeldet.`,
    kid: 'Frag deine Eltern: Sie können sich in den Einstellungen anmelden.',
    parents: `Melde dich hier oben bei ${program} an und prüfe dann nochmals.`,
  },
  timeout: {
    what: `${program} hat zu lange gebraucht.`,
    kid: 'Versuch es nochmals. Passiert das oft, sollen deine Eltern in den Einstellungen den Testaufruf machen.',
    parents: 'Versuch es nochmals. Bleibt es langsam, wähle in den Einstellungen ein schnelleres Modell.',
  },
  cancelled: {
    what: 'Abgebrochen.',
    kid: '',
    parents: '',
  },
  exhausted: {
    what: 'Das Kontingent ist aufgebraucht.',
    kid: 'Versuch es später nochmals. Deine Eltern sehen in den Einstellungen, ab wann es weitergeht.',
    parents: 'Warte, bis es wieder da ist, oder schalte einen weiteren Agent ein.',
  },
  badAnswer: {
    what: 'Das Bild von Ibis war nicht in Ordnung.',
    kid: 'Versuch es nochmals, vielleicht mit einer einfacheren Beschreibung.',
    parents: 'Versuch es nochmals.',
  },
  failed: {
    what: `${program} hatte einen Fehler.`,
    kid: 'Versuch es nochmals. Hilft das nicht, finden deine Eltern den Grund im Log.',
    parents: `Versuch es nochmals. Den genauen Grund findest du im Log (Bereich «${id}»).`,
  },
});

export const agentFailureText = (reason: AgentFailure, agent: FailedAgent): FailureText => textsFor(agent)[reason];
