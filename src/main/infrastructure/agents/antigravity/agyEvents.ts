import path from 'node:path';

import type { AgentEvent, AppToolName } from '../../../application/abstractions/IAgent.ts';
import { AGENT_SKILLS } from '../skillStore.ts';
import { CALL_APP_TOOL, READ_FILE } from './agyArgs.ts';
import { limitReached, redact } from './agyFailure.ts';

type Fields = Record<string, unknown>;

export type AgyResult = { ok: true; structured?: unknown } | { ok: false; error: string };
export type AgyEventReader = { take(event: Fields): AgyResult | null; lastText(): string };
export type AgyEventOptions = {
  store?: string;
  onEvent: (event: AgentEvent) => void;
  onRead: (file: string) => void;
};

const DRAW: AppToolName = 'draw_representation';
const UNKNOWN_ERROR = 'Unbekannter Fehler';

export const objectOf = (value: unknown): Fields =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : {};
export const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const numberOf = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

export const modelOfInit = (event: Fields): string | undefined =>
  event.event === 'init' ? textOf(objectOf(event.init).model) || undefined : undefined;

export function skillOf(file: string, store: string): string | undefined {
  const [name, skillFile, ...deeper] = path.relative(path.join(store, AGENT_SKILLS), file).split(path.sep);
  return skillFile === 'SKILL.md' && !deeper.length ? name : undefined;
}

const inside = (file: string, folder: string): boolean => file.startsWith(folder + path.sep);

export function agyEventReader({ store, onEvent, onRead }: AgyEventOptions): AgyEventReader {
  const texts = new Map<unknown, string>();
  const ended = new Set<unknown>();
  let lastText = '';
  let counted = { input: 0, output: 0 };

  const answer = (step: Fields): void => {
    const delta = textOf(step.text_delta);
    const before = texts.get(step.step_index) ?? '';
    if (delta && !before) onEvent({ type: 'activity', activity: { type: 'answer' } });
    const text = before + delta;
    texts.set(step.step_index, text);
    if (step.state !== 'DONE') return;
    texts.delete(step.step_index);
    if (!text.trim()) return;
    lastText = text;
    onEvent({ type: 'text', text });
  };

  const read = (step: Fields, file: string): void => {
    onRead(file);
    const started = step.state === 'ACTIVE';
    // Why: with parallel calls agy may report the end of a step before its start.
    if (ended.has(step.step_index)) return;
    if (!started) ended.add(step.step_index);
    if (store && inside(file, store)) {
      const name = started ? skillOf(file, store) : undefined;
      if (name) onEvent({ type: 'activity', activity: { type: 'skill', name } });
      return;
    }
    const type = started ? 'read' : step.state === 'DONE' ? 'readDone' : 'readFailed';
    onEvent({ type: 'activity', activity: { type, file: path.basename(file) } });
  };

  const tool = (step: Fields): void => {
    const parameters = objectOf(objectOf(step.tool_info).parameters);
    if (step.tool_name === READ_FILE && textOf(parameters.Path)) return read(step, textOf(parameters.Path));
    if (step.tool_name === CALL_APP_TOOL && parameters.ToolName === DRAW && step.state === 'ACTIVE')
      onEvent({ type: 'activity', activity: { type: 'drawing' } });
  };

  // Why a difference: agy counts the tokens of the whole conversation, an event reports one turn.
  const usage = (result: Fields): void => {
    const total = objectOf(result.usage);
    const now = { input: numberOf(total.input_tokens), output: numberOf(total.output_tokens) };
    onEvent({ type: 'usage', inputTokens: now.input - counted.input, outputTokens: now.output - counted.output });
    counted = now;
  };

  const finish = (result: Fields): AgyResult => {
    usage(result);
    if (result.status === 'SUCCESS') return { ok: true, structured: result.structured_output };
    const error = redact(textOf(result.error)) || UNKNOWN_ERROR;
    if (limitReached(error)) onEvent({ type: 'limit', level: 'exhausted' });
    return { ok: false, error };
  };

  return {
    take(event) {
      const model = modelOfInit(event);
      if (model) onEvent({ type: 'usage', model });
      if (event.event === 'result') return finish(objectOf(event.result));
      const step = objectOf(event.step_update);
      if (step.step_type === 'agent_response') answer(step);
      if (step.step_type === 'tool') tool(step);
      return null;
    },
    lastText: () => lastText,
  };
}
