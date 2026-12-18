import type { AgentId } from '../../../shared/views/setup.ts';

export type AgentTexts = { maker: string; account: string; installNote: string; loginPage: string };

const CLAUDE: AgentTexts = {
  maker: 'Ein Programm von Anthropic.',
  account: 'Ibis braucht ein Claude-Konto mit Abo, zum Beispiel Claude Pro.',
  installNote: 'Ibis Tutor lädt Claude Code von claude.ai und installiert es für deinen Benutzer auf diesem Computer.',
  loginPage: 'Im Browser hat sich die Anmeldeseite von Claude geöffnet.',
};

const ANTIGRAVITY: AgentTexts = {
  maker: 'Ein Programm von Google.',
  account: 'Ibis braucht ein Google-Konto. Die Anmeldung gilt nur für Ibis Tutor, nicht für dein eigenes Antigravity.',
  installNote:
    'Ibis Tutor lädt Antigravity von antigravity.google und installiert es für deinen Benutzer auf diesem Computer. Die Installation trägt den Ordner auch im Profil deiner Shell ein, damit «agy» im Terminal geht.',
  loginPage: 'Im Browser hat sich die Anmeldeseite von Google geöffnet.',
};

const CODEX: AgentTexts = {
  maker: 'Ein Programm von OpenAI.',
  account:
    'Ibis braucht ein ChatGPT-Konto, zum Beispiel ChatGPT Plus. Die Anmeldung gilt nur für Ibis Tutor, nicht für dein eigenes Codex.',
  installNote: 'Ibis Tutor lädt Codex von chatgpt.com und installiert es für deinen Benutzer auf diesem Computer.',
  loginPage: 'Im Browser hat sich die Anmeldeseite von OpenAI geöffnet.',
};

const TEXTS: Record<AgentId, AgentTexts> = { claude: CLAUDE, antigravity: ANTIGRAVITY, codex: CODEX };

export const agentTexts = (agentId: string): AgentTexts => TEXTS[agentId as AgentId] ?? CLAUDE;
