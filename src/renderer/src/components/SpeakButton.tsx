import { useState } from 'react';

import type { QuestionPart } from '../../../shared/views/content.ts';
import type { LanguageTag, ListenLine } from '../../../shared/views/languages.ts';
import { hasVoice, noVoiceText, SPEAKING_FAILED, useSpeaker, useVoices } from '../lib/speech.ts';
import { isForeign } from '../lib/voices.ts';
import { Icon, Square, Volume2, VolumeX } from './Icon.tsx';
import { RoundButton, SpeakNote, SpeakSpot } from './speech.styled.tsx';

type Props = { lang?: LanguageTag; lines: ListenLine[]; what?: string; subjectId?: string };

export function SpeakButton({ lang, lines, what, subjectId }: Props) {
  const { speaking, say, stop } = useSpeaker(subjectId);
  const voices = useVoices();
  const [note, setNote] = useState('');
  if (!isForeign(lang) || !lines.length) return null;
  const missing = !hasVoice(voices, lang);
  const press = async () => {
    if (speaking) return stop();
    const result = await say({ lang, lines });
    setNote(result === 'noVoice' ? noVoiceText(lang) : result === 'failed' ? SPEAKING_FAILED : '');
  };
  return (
    <SpeakSpot>
      <RoundButton
        type="button"
        data-speaking={speaking}
        data-missing={missing}
        aria-label={speaking ? 'Vorlesen stoppen' : `${what ?? lines.map((l) => l.text).join(' ')} anhören`}
        title={speaking ? 'Stopp' : 'Anhören'}
        onClick={() => void press()}
      >
        <Icon of={speaking ? Square : missing ? VolumeX : Volume2} size={18} />
      </RoundButton>
      {note && <SpeakNote role="status">{note}</SpeakNote>}
    </SpeakSpot>
  );
}

export function QuestionParts({ parts, subjectId }: { parts: QuestionPart[]; subjectId?: string }) {
  return (
    <>
      {parts.map((part, i) =>
        typeof part === 'string' ? (
          part
        ) : (
          <span key={i}>
            <span className="big" lang={part.lang}>
              {part.big}
            </span>
            <SpeakButton lang={part.lang} lines={[{ text: part.big }]} subjectId={subjectId} />
          </span>
        ),
      )}
    </>
  );
}
