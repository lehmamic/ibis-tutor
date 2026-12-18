import { agentFailure, type CallEnd, type CallFailure } from '../shared/agentFailure.ts';
import { objectOf } from '../shared/jsonFields.ts';
import { LOGIN_ERROR, UNAUTHORIZED_STATUS, USED_UP_ERRORS } from './codexProtocol.ts';

const LOGIN = /not logged in|log out and sign in again|401 unauthorized/i;
// Why nothing matches: a used-up quota has a typed error, and a text about a limit may mean a short rate limit.
const LIMIT = /(?!)/;

export const codexFailure = (end: CallEnd): CallFailure => agentFailure(end, { login: LOGIN, limit: LIMIT });

const statusOf = (info: unknown): unknown =>
  Object.values(objectOf(info)).map((detail) => objectOf(detail).httpStatusCode)[0];

export function turnFailure(info: unknown, message: string): CallFailure {
  if (USED_UP_ERRORS.includes(info as string)) return 'exhausted';
  if (info === LOGIN_ERROR || statusOf(info) === UNAUTHORIZED_STATUS) return 'notLoggedIn';
  return codexFailure({ message });
}
