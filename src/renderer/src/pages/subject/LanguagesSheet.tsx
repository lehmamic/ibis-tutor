import type { Subject } from '../../../../shared/views/kids.ts';
import { Headphones, Icon } from '../../components/Icon.tsx';
import { LanguageFacts } from '../../components/LanguageFacts.tsx';
import { Muted, Pill, Row, Sheet, Stack } from '../../components/ui.styled.tsx';
import { languageTitle } from '../../lib/languageTexts.ts';
import { hasVoice, noVoiceText, useVoices } from '../../lib/speech.ts';
import { isForeign } from '../../lib/voices.ts';

export function LanguagesSheet({ subject }: { subject: Subject }) {
  const voices = useVoices();
  const languages = (subject.languages ?? []).filter((l) => isForeign(l.tag));
  if (!languages.length) return null;
  return (
    <Sheet>
      <h2>Sprachen und Hören</h2>
      <Row>
        <Icon of={Headphones} size={18} />
        <Muted $small style={{ flex: 1 }}>
          {subject.listening
            ? 'Du übst auch mit den Ohren: Wörter hören und Texte verstehen.'
            : 'Übungen zum Hören sind aus. Deine Eltern können sie einschalten.'}
        </Muted>
      </Row>
      {languages.map((profile, i) => (
        <Stack key={profile.tag} $gap="var(--space-1-5)">
          <Row>
            <h3>{languageTitle(profile)}</h3>
            {languages.length > 1 && i === 0 && <Pill>Hauptsprache</Pill>}
          </Row>
          <LanguageFacts profile={profile} />
          {!hasVoice(voices, profile.tag) && <Muted $small>{noVoiceText(languageTitle(profile))}</Muted>}
        </Stack>
      ))}
    </Sheet>
  );
}
