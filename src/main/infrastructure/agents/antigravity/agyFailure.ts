import { agentFailure, type CallEnd, type CallFailure } from '../shared/agentFailure.ts';

const LOGIN_PROBLEM = /authentication (?:failed|required)|not (?:logged|signed) in|UNAUTHENTICATED|invalid_grant/i;
const LIMIT_REACHED = /RESOURCE_EXHAUSTED|exhausted your capacity|quota reached/i;
const URL = /https?:\/\/\S+/g;
const EMAIL = /\S+@\S+\.\S+/g;

export const agyFailure = (end: CallEnd): CallFailure => agentFailure(end, LOGIN_PROBLEM);

export const limitReached = (message: string): boolean => LIMIT_REACHED.test(message);

// Why: without a login agy prints a login address with one-time codes, and some messages name the account.
export const redact = (text: string): string => text.replace(URL, '<url>').replace(EMAIL, '<email>');
