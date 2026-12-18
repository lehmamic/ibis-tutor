import { agentFailure, type CallEnd, type CallFailure } from '../shared/agentFailure.ts';

const LOGIN = /authentication (?:failed|required)|not (?:logged|signed) in|UNAUTHENTICATED|invalid_grant/i;
const LIMIT = /RESOURCE_EXHAUSTED|exhausted your capacity|quota reached/i;

export const agyFailure = (end: CallEnd): CallFailure => agentFailure(end, { login: LOGIN, limit: LIMIT });

export const limitReached = (message: string): boolean => LIMIT.test(message);
