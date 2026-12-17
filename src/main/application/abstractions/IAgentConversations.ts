export type ConversationKind = 'talk' | 'practice';

export type AgentConversationJob = {
  kind: ConversationKind;
  kidId: string;
  instructions: string;
  mcpConfig: object;
  onTurnEnd: (ok: boolean, error?: string) => void;
  onExit: (error?: string) => void;
};

export type AgentConversation = { send: (text: string) => void; stop: () => void };

export type StartConversation = (job: AgentConversationJob) => AgentConversation;
