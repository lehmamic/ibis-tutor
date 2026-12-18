import { useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { ListenView, SpokenText } from '../../../shared/views/languages.ts';
import { noVoiceText, SPEAKING_FAILED, useSpeaker } from '../lib/speech.ts';
import { ibis, useKid } from '../store.tsx';
import { Headphones, Icon, Square, Turtle, Volume2 } from './Icon.tsx';
import { SpeakButton } from './SpeakButton.tsx';
import { ListenBox, Transcript } from './speech.styled.tsx';
import { Button, Muted, Notice, Row } from './ui.styled.tsx';

type Props = { listen: ListenView; subjectId?: string; kind: 'alone' | 'ibis'; shownId?: string };

const playsText = (left: number): string =>
  left === 0
    ? 'Du hast alles gehört. Jetzt antworte.'
    : left === 1
      ? 'Du kannst es noch 1-mal hören.'
      : `Du kannst es noch ${left}-mal hören.`;

export function ListenPanel({ listen, subjectId, kind, shownId }: Props) {
  const { profile } = useKid();
  const { speaking, say, stop } = useSpeaker(subjectId);
  const [heard, setHeard] = useState<number | undefined>(undefined);
  const [note, setNote] = useState('');
  const left = heard ?? listen.playsLeft;
  const { transcript } = listen;
  const play = async (slow: boolean) => {
    setNote('');
    const text = await ibis.listen(profile.id, kind, shownId);
    if (failed(text)) return setNote(text.error);
    setHeard(text.playsLeft);
    const result = await say({ lang: text.lang, lines: text.lines }, slow);
    if (result === 'noVoice') setNote(noVoiceText(text.lang));
    if (result === 'failed') setNote(SPEAKING_FAILED);
  };
  return (
    <ListenBox role="group" aria-label="Hören">
      <h3>
        <Icon of={Headphones} size={20} /> {listen.title ?? 'Hör gut zu'}
      </h3>
      {transcript ? (
        <TranscriptLines text={transcript} subjectId={subjectId} />
      ) : (
        <Row>
          {speaking ? (
            <Button type="button" onClick={stop}>
              <Icon of={Square} size={18} /> Stopp
            </Button>
          ) : (
            <>
              <Button type="button" disabled={left === 0} onClick={() => void play(false)}>
                <Icon of={Volume2} size={18} /> Anhören
              </Button>
              <Button type="button" $variant="ghost" disabled={left === 0} onClick={() => void play(true)}>
                <Icon of={Turtle} size={18} /> Langsamer
              </Button>
            </>
          )}
          {left !== undefined && (
            <Muted $small role="status">
              {playsText(left)}
            </Muted>
          )}
        </Row>
      )}
      {note && (
        <Notice $tone="warm" role="alert">
          {note}
        </Notice>
      )}
    </ListenBox>
  );
}

export function TranscriptLines({ text, subjectId }: { text: SpokenText; subjectId?: string }) {
  return (
    <Transcript>
      {text.lines.map((line, i) => (
        <li key={i}>
          {line.speaker && <b>{line.speaker}:</b>}
          <span lang={text.lang}>{line.text}</span>
          <SpeakButton lang={text.lang} lines={[line]} subjectId={subjectId} />
        </li>
      ))}
    </Transcript>
  );
}
