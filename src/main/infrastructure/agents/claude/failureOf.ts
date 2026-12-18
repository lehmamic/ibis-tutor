import { agentFailure, type CallEnd, type CallFailure } from '../shared/agentFailure.ts';

const LOGIN = /not logged in|please run \/login|invalid api key|oauth token[^\n]*expired|authentication_error/i;
const LIMIT =
  /\b(?:hit|reached) your [^\n.]{0,60}\blimit\b|usage limit reached|out of (?:extra usage|usage credits)|credit balance is too low/i;

export const failureOf = (end: CallEnd): CallFailure => agentFailure(end, { login: LOGIN, limit: LIMIT });
