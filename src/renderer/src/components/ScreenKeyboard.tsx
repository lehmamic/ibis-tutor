import { useState } from 'react';

import type { LanguageTag } from '../../../shared/views/languages.ts';
import { moveBetweenKeys } from '../lib/moveBetweenKeys.ts';
import { ArrowBigUp, Delete, Icon } from './Icon.tsx';
import { Key, KeyBoard, KeyRow } from './speech.styled.tsx';

type Props = {
  rows: string[][];
  lang: LanguageTag;
  label: string;
  onLetter: (letter: string) => void;
  onErase: () => void;
};

export function ScreenKeyboard({ rows, lang, label, onLetter, onErase }: Props) {
  const [capital, setCapital] = useState(false);
  const type = (letter: string) => {
    onLetter(letter);
    setCapital(false);
  };
  return (
    <KeyBoard role="toolbar" aria-label={label} onKeyDown={moveBetweenKeys} onMouseDown={(e) => e.preventDefault()}>
      {rows.map((row, i) => (
        <KeyRow key={i} lang={lang}>
          {row.map((letter, j) => {
            const shown = capital ? letter.toLocaleUpperCase(lang) : letter;
            return (
              <Key key={letter + j} type="button" tabIndex={i || j ? -1 : 0} onClick={() => type(shown)}>
                {shown}
              </Key>
            );
          })}
        </KeyRow>
      ))}
      <KeyRow>
        <Key
          type="button"
          tabIndex={-1}
          aria-label="Grossbuchstabe"
          aria-pressed={capital}
          onClick={() => setCapital(!capital)}
        >
          <Icon of={ArrowBigUp} size={20} />
        </Key>
        <Key type="button" tabIndex={-1} $wide onClick={() => type(' ')}>
          Leerschlag
        </Key>
        <Key type="button" tabIndex={-1} aria-label="Zeichen löschen" onClick={onErase}>
          <Icon of={Delete} size={20} />
        </Key>
      </KeyRow>
    </KeyBoard>
  );
}
