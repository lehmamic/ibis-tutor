import type { LanguageProfile } from '../../../shared/views/languages.ts';
import { languageFacts, languageTitle } from '../lib/languageTexts.ts';
import { Facts } from './speech.styled.tsx';
import { Muted, Pill, Row, Stack } from './ui.styled.tsx';

export function LanguageFacts({ profile }: { profile: LanguageProfile }) {
  const facts = languageFacts(profile);
  if (!facts.length) return null;
  return (
    <Facts>
      {facts.map(({ label, text }) => (
        <FactRow key={label} label={label} text={text} />
      ))}
    </Facts>
  );
}

function FactRow({ label, text }: { label: string; text: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{text}</dd>
    </>
  );
}

export function NewLanguages({ languages }: { languages: LanguageProfile[] }) {
  return (
    <Stack $gap="var(--space-2)">
      {languages.map((profile) => (
        <Stack key={profile.tag} $gap="var(--space-1-5)">
          <Row>
            <strong>Neue Sprache: {languageTitle(profile)}</strong>
            <Pill $tone="past">{profile.tag}</Pill>
          </Row>
          <LanguageFacts profile={profile} />
        </Stack>
      ))}
      <Muted $small>Mit «Freigeben» gelten diese Regeln im Fach: für die Tasten beim Schreiben und beim Prüfen.</Muted>
    </Stack>
  );
}
