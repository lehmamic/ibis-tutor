import path from 'node:path';

import type { AgentEvent, AppToolName } from '../../../application/abstractions/IAgent.ts';
import type { CallFailure } from '../shared/agentFailure.ts';
import { type Fields, numberOf, objectOf, textOf } from '../shared/jsonFields.ts';
import { redact } from '../shared/redact.ts';
import { skillOf } from '../shared/skillFile.ts';
import { turnFailure } from './codexFailure.ts';
import { mergedLimits, nearlyUsedUp, usedUpReset, warningReset } from './codexLimits.ts';
import { APP_SERVER, HARMLESS_ITEMS, ITEM, NOTIFICATION, READ_FILE } from './codexProtocol.ts';

export type CodexResult = { ok: true } | { ok: false; failure: CallFailure; error: string; resetsAt?: string };

export type CodexEventReader = {
  take(method: string, params: Fields): CodexResult | null;
  lastText(): string;
  toolRunning(): boolean;
};

export type CodexEventOptions = {
  store?: string;
  onEvent: (event: AgentEvent) => void;
  onForbidden: (itemType: string) => void;
};

const DRAW: AppToolName = 'draw_representation';
const COMPLETED = 'completed';
const UNKNOWN_ERROR = 'Unbekannter Fehler';
const ITEM_TYPE = /^[A-Za-z]{1,40}$/;
const UNKNOWN_LIMIT = 'default';

const allowed = (item: Fields): boolean =>
  HARMLESS_ITEMS.includes(textOf(item.type)) ||
  (item.type === ITEM.appTool && item.server === APP_SERVER) ||
  (item.type === ITEM.dynamicTool && item.tool === READ_FILE);

export function codexEventReader({ store, onEvent, onForbidden }: CodexEventOptions): CodexEventReader {
  const answering = new Set<unknown>();
  const running = new Set<unknown>();
  const quotas = new Map<string, Fields>();
  let lastText = '';
  let lastError: Fields = {};
  let warned = false;
  let total = { input: 0, output: 0 };
  let counted = total;

  const answerStarted = (id: unknown): void => {
    if (answering.has(id)) return;
    answering.add(id);
    onEvent({ type: 'activity', activity: { type: 'answer' } });
  };

  const answered = (text: string): void => {
    if (!text.trim()) return;
    lastText = text;
    onEvent({ type: 'text', text });
  };

  const read = (item: Fields, started: boolean): void => {
    const file = textOf(objectOf(item.arguments).path);
    const skill = store ? skillOf(file, store) : undefined;
    if (skill) {
      if (started) onEvent({ type: 'activity', activity: { type: 'skill', name: skill } });
      return;
    }
    const type = started ? 'read' : item.status === COMPLETED ? 'readDone' : 'readFailed';
    onEvent({ type: 'activity', activity: { type, file: path.basename(file) } });
  };

  const item = (raw: Fields, started: boolean): void => {
    if (!allowed(raw)) {
      const type = textOf(raw.type);
      return onForbidden(ITEM_TYPE.test(type) ? type : 'invalid');
    }
    if (raw.type === ITEM.answer && !started) return answered(textOf(raw.text));
    if (raw.type !== ITEM.appTool && raw.type !== ITEM.dynamicTool) return;
    if (started) running.add(raw.id);
    else running.delete(raw.id);
    if (raw.type === ITEM.dynamicTool) read(raw, started);
    else if (started && raw.tool === DRAW) onEvent({ type: 'activity', activity: { type: 'drawing' } });
  };

  const limits = (rateLimits: Fields): void => {
    const id = textOf(rateLimits.limitId) || UNKNOWN_LIMIT;
    quotas.set(id, mergedLimits(quotas.get(id) ?? {}, rateLimits));
    if (warned || !nearlyUsedUp([...quotas.values()])) return;
    warned = true;
    const resetsAt = warningReset([...quotas.values()]);
    onEvent({ type: 'limit', level: 'warning', ...(resetsAt ? { resetsAt } : {}) });
  };

  // Why a difference: Codex counts the tokens of the whole conversation, an event reports one turn.
  const usage = (): void => {
    onEvent({ type: 'usage', inputTokens: total.input - counted.input, outputTokens: total.output - counted.output });
    counted = total;
  };

  const finish = (turn: Fields): CodexResult => {
    running.clear();
    usage();
    if (turn.status === COMPLETED) return { ok: true };
    const reported = objectOf(turn.error);
    const error = textOf(reported.message) ? reported : lastError;
    const message = redact(textOf(error.message)) || UNKNOWN_ERROR;
    const failure = turnFailure(error.codexErrorInfo, message);
    if (failure !== 'exhausted') return { ok: false, failure, error: message };
    const resetsAt = usedUpReset([...quotas.values()]);
    const reset = resetsAt ? { resetsAt } : {};
    onEvent({ type: 'limit', level: 'exhausted', ...reset });
    return { ok: false, failure, error: message, ...reset };
  };

  return {
    take(method, params) {
      if (method === NOTIFICATION.itemStarted) item(objectOf(params.item), true);
      if (method === NOTIFICATION.itemCompleted) item(objectOf(params.item), false);
      if (method === NOTIFICATION.answerDelta) answerStarted(params.itemId);
      if (method === NOTIFICATION.rateLimits) limits(objectOf(params.rateLimits));
      if (method === NOTIFICATION.error && params.willRetry !== true) lastError = objectOf(params.error);
      if (method === NOTIFICATION.tokenUsage) {
        const counts = objectOf(objectOf(params.tokenUsage).total);
        total = { input: numberOf(counts.inputTokens), output: numberOf(counts.outputTokens) };
      }
      if (method !== NOTIFICATION.turnCompleted) return null;
      const result = finish(objectOf(params.turn));
      lastError = {};
      return result;
    },
    lastText: () => lastText,
    toolRunning: () => running.size > 0,
  };
}
