import { agentFailure, type CallEnd, type CallFailure } from '../shared/agentFailure.ts';

const LOGIN_PROBLEM = /not logged in|please run \/login|invalid api key|oauth token[^\n]*expired|authentication_error/i;

export const failureOf = (end: CallEnd): CallFailure => agentFailure(end, LOGIN_PROBLEM);
