import type { Actor } from '../../src/main/application/abstractions/ICurrentActor.ts';
import { IbisServer } from '../../src/main/infrastructure/ibis/IbisServer.ts';

const registry = new IbisServer(() => {});

// Why: the app refuses a request from Ibis without the token of a live conversation of that kid.
export function liveTalk(kidId: string): { token: string } {
  const token = 'test_' + kidId.replace(/\W/g, '_');
  registry.add({ token, kidId, kind: 'talk' } as never);
  return { token };
}

export const tokenFor = (by: Actor, kidId: string): { token?: string } => (by === 'ibis' ? liveTalk(kidId) : {});
