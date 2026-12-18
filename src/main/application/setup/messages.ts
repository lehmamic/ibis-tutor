import { resetText } from '../../../shared/contracts/dates.ts';
import type { AgentState } from '../../domain/agents/agentState.ts';

export const ALREADY_RUNNING = 'Es läuft schon eine Einrichtung. Warte, bis sie fertig ist.';
export const NO_LOGIN_RUNNING = 'Es läuft gerade keine Anmeldung.';
export const BAD_CODE = 'Der Code sieht nicht richtig aus. Kopiere ihn nochmals von der Seite.';
export const NO_LOGIN_LINK = 'Es gibt noch keinen Link zum Anmelden.';
export const ONLY_ON_THE_MAC = 'Das geht nur auf dem Mac.';
export const NO_TERMINAL = 'Das geht nur auf dem Mac. Gib den Befehl selbst im Terminal ein.';
export const PYTHON_READY = 'Python ist schon bereit.';
export const PYTHON_FIRST = 'Zuerst Python installieren.';
export const NO_PACKAGES_NEEDED = 'Kein Skill braucht Python-Pakete.';
export const installFirst = (program: string) => `Zuerst ${program} installieren.`;
export const updateInTerminal = (program: string) => `${program} lässt sich hier nur im Terminal aktualisieren.`;
export const notRunnableYet = (program: string) => `Ibis kann noch nicht mit ${program} arbeiten.`;
export const NO_RUNNABLE_AGENT = 'Mindestens ein Agent, mit dem Ibis arbeiten kann, muss eingeschaltet sein.';
export const API_KEY_ACCOUNT = 'API-Schlüssel';
export const NO_AGENT_ABLE = 'Kein eingeschalteter Agent kann diese Aufgabe erledigen.';
export const NO_AGENT_SEARCHES = 'Kein eingeschalteter Agent kann im Internet suchen.';

const NOT_READY: Partial<Record<AgentState, string>> = {
  missing: 'ist nicht installiert',
  tooOld: 'ist zu alt',
  loggedOut: 'ist nicht angemeldet',
};

export const agentNotReady = (program: string, state: AgentState) =>
  `${program} ${NOT_READY[state] ?? 'ist nicht bereit'}.`;

export const quotaUsedUp = (programs: string[], resetsAt: string) =>
  `Das Kontingent von ${programs.join(' und ')} ist aufgebraucht, neu ab ${resetText(resetsAt)}.`;
