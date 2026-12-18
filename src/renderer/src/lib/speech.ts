import { useCallback, useEffect, useId, useSyncExternalStore } from 'react';

import type { LanguageTag, SpokenText } from '../../../shared/views/languages.ts';
import { useKid } from '../store.tsx';
import { languageName, profileOf, rankVoices, spokenText } from './voices.ts';

export type Spoken = 'done' | 'stopped' | 'noVoice' | 'failed';

const SPEED = { normal: 0.95, slow: 0.6 } as const;
const VOICES_WAIT_MS = 2000;
const NO_VOICES: SpeechSynthesisVoice[] = [];

const engine = (): SpeechSynthesis | undefined => globalThis.speechSynthesis;

let voices = NO_VOICES;
let speaking = '';
let waiting = '';
let run = 0;
// Why kept: Chromium drops an utterance nobody holds on to, and its end is never reported.
const held = new Set<SpeechSynthesisUtterance>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

function refreshVoices(): void {
  voices = engine()?.getVoices() ?? NO_VOICES;
  changed();
}

let started = false;
function start(): void {
  if (started) return;
  started = true;
  engine()?.addEventListener('voiceschanged', refreshVoices);
  window.addEventListener('hashchange', () => stopSpeaking());
  window.addEventListener('beforeunload', () => stopSpeaking());
  voices = engine()?.getVoices() ?? NO_VOICES;
}

function subscribe(listener: () => void): () => void {
  start();
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function setSpeaking(id: string): void {
  speaking = id;
  changed();
}

export function stopSpeaking(id?: string): void {
  const current = speaking || waiting;
  if (!current || (id !== undefined && id !== current)) return;
  run++;
  waiting = '';
  if (!speaking) return;
  engine()?.cancel();
  setSpeaking('');
}

// Why waiting: the list is empty right after the start of the window and comes some 400 ms later.
function voicesReady(): Promise<void> {
  start();
  if (voices.length || !engine()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      listeners.delete(check);
      resolve();
    };
    const check = () => voices.length && done();
    const timer = setTimeout(done, VOICES_WAIT_MS);
    listeners.add(check);
  });
}

const sayLine = (text: string, voice: SpeechSynthesisVoice, rate: number): Promise<boolean> =>
  new Promise((resolve) => {
    const line = new SpeechSynthesisUtterance(spokenText(text));
    line.voice = voice;
    line.lang = voice.lang;
    line.rate = rate;
    const over = (ok: boolean) => {
      held.delete(line);
      resolve(ok);
    };
    line.onend = () => over(true);
    line.onerror = () => over(false);
    held.add(line);
    engine()!.speak(line);
  });

export type SpeakRequest = SpokenText & { id: string; voice?: string; slow?: boolean };

export async function speak({ id, lang, lines, voice: chosen, slow }: SpeakRequest): Promise<Spoken> {
  stopSpeaking();
  const mine = ++run;
  waiting = id;
  await voicesReady();
  if (mine !== run) return 'stopped';
  waiting = '';
  const [voice] = rankVoices(voices, lang, chosen);
  if (!voice) return 'noVoice';
  setSpeaking(id);
  for (const line of lines) {
    const ok = await sayLine(line.text, voice, slow ? SPEED.slow : SPEED.normal);
    if (mine !== run) return 'stopped';
    if (!ok) {
      setSpeaking('');
      return 'failed';
    }
  }
  setSpeaking('');
  return 'done';
}

export const useVoices = (): readonly SpeechSynthesisVoice[] => useSyncExternalStore(subscribe, () => voices);

// Why true while the list is empty: the window just started, and a warning would be wrong in a moment.
export function hasVoice(list: readonly SpeechSynthesisVoice[], lang: LanguageTag): boolean {
  return !list.length || rankVoices(list, lang).length > 0;
}

export const noVoiceText = (name: string): string =>
  `Auf diesem Computer fehlt eine Stimme für ${name}. Deine Eltern können eine laden: im Elternbereich unter «Fächer».`;

const SPEAKING_FAILED = 'Das Vorlesen hat nicht geklappt. Versuch es nochmals.';

export type Speaker = {
  speaking: boolean;
  // Why asked on its own: a practice test counts a play only when there is a voice for it.
  missingVoice: (lang: LanguageTag) => Promise<string>;
  // Why a text: what keeps the child from hearing it, empty when all went well or was stopped.
  say: (text: SpokenText, slow?: boolean) => Promise<string>;
  stop: () => void;
};

export function useSpeaker(subjectId?: string): Speaker {
  const id = useId();
  const { subjects } = useKid();
  const now = useSyncExternalStore(subscribe, () => speaking);
  const stop = useCallback(() => stopSpeaking(id), [id]);
  useEffect(() => stop, [stop]);
  const profileFor = (lang: LanguageTag) =>
    profileOf(subjects.find((s) => s.id === subjectId)?.languages, lang) ??
    profileOf(
      subjects.flatMap((s) => s.languages ?? []),
      lang,
    );
  const noVoiceFor = (lang: LanguageTag) => noVoiceText(profileFor(lang)?.name || languageName(lang));
  const missingVoice = async (lang: LanguageTag) => {
    await voicesReady();
    return rankVoices(voices, lang).length ? '' : noVoiceFor(lang);
  };
  const say = async (text: SpokenText, slow?: boolean) => {
    const voice = profileFor(text.lang)?.voice;
    const spoken = await speak({ ...text, id, ...(voice ? { voice } : {}), ...(slow ? { slow } : {}) });
    if (spoken === 'noVoice') return noVoiceFor(text.lang);
    return spoken === 'failed' ? SPEAKING_FAILED : '';
  };
  return { speaking: now === id, missingVoice, say, stop };
}
