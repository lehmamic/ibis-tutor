import { moveBetweenKeys } from '../lib/moveBetweenKeys.ts';
import { Key, KeyBar } from './speech.styled.tsx';

export function LetterBar({ letters, onLetter }: { letters: string[]; onLetter: (letter: string) => void }) {
  return (
    <KeyBar role="toolbar" aria-label="Sonderzeichen" onKeyDown={moveBetweenKeys}>
      {letters.map((letter, i) => (
        <Key
          key={letter}
          type="button"
          tabIndex={i ? -1 : 0}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onLetter(letter)}
        >
          {letter}
        </Key>
      ))}
    </KeyBar>
  );
}
