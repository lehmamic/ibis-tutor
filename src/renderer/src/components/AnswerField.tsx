import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';

import type { LanguageTag } from '../../../shared/views/languages.ts';
import { type Edit, eraseAt, insertAt, keysFor } from '../lib/letters.ts';
import { languageName, profileOf } from '../lib/voices.ts';
import { useKid } from '../store.tsx';
import { LetterBar } from './LetterBar.tsx';
import { ScreenKeyboard } from './ScreenKeyboard.tsx';
import { FieldLine } from './speech.styled.tsx';
import { Stack } from './ui.styled.tsx';

type Props = {
  value: string;
  onChange: (value: string) => void;
  kind: 'word' | 'number';
  subjectId?: string;
  answerLang?: LanguageTag;
  disabled?: boolean;
  autoFocus?: boolean;
  children?: ReactNode;
};

export function AnswerField({ value, onChange, kind, subjectId, answerLang, disabled, autoFocus, children }: Props) {
  const { subjects, words } = useKid();
  const input = useRef<HTMLInputElement>(null);
  const [caret, setCaret] = useState<{ at: number } | null>(null);
  useLayoutEffect(() => {
    if (caret) input.current?.setSelectionRange(caret.at, caret.at);
  }, [caret]);
  const languages = subjects.find((s) => s.id === subjectId)?.languages;
  const profile = answerLang ? profileOf(languages, answerLang) : languages?.[0];
  const keys = kind === 'word' && !disabled ? keysFor(profile, words) : null;
  const apply = (edit: (start: number, end: number) => Edit) => {
    const { selectionStart, selectionEnd } = input.current!;
    const next = edit(selectionStart ?? value.length, selectionEnd ?? value.length);
    onChange(next.value);
    setCaret({ at: next.caret });
  };
  const insert = (text: string) => apply((start, end) => insertAt(value, start, end, text));
  return (
    <Stack $gap="var(--space-2)">
      <FieldLine>
        <input
          ref={input}
          autoFocus={autoFocus}
          value={value}
          disabled={disabled}
          lang={answerLang}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Antwort"
          autoComplete="off"
          spellCheck={false}
          inputMode={kind === 'number' ? 'decimal' : 'text'}
        />
        {children}
      </FieldLine>
      {keys?.kind === 'letters' && <LetterBar letters={keys.letters} onLetter={insert} />}
      {keys?.kind === 'keyboard' && profile && (
        <ScreenKeyboard
          rows={keys.rows}
          lang={profile.tag}
          label={`Tastatur für ${languageName(profile.tag)}`}
          onLetter={insert}
          onErase={() => apply((start, end) => eraseAt(value, start, end))}
        />
      )}
    </Stack>
  );
}
