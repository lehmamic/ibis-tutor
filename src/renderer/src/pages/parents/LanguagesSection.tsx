import { useState } from 'react';

import { failed, type Maybe } from '../../../../shared/contracts/api.ts';
import type { Subject } from '../../../../shared/views/kids.ts';
import type { LanguageProfile, LanguageTag } from '../../../../shared/views/languages.ts';
import { Combobox } from '../../components/Combobox.tsx';
import { ExternalLink, Icon, X } from '../../components/Icon.tsx';
import { LanguageFacts } from '../../components/LanguageFacts.tsx';
import { Select } from '../../components/Select.tsx';
import { SpeakButton } from '../../components/SpeakButton.tsx';
import { Button, ErrorText, Field, Muted, Notice, Pill, Row, Stack } from '../../components/ui.styled.tsx';
import { languageTitle } from '../../lib/languageTexts.ts';
import { hasVoice, useVoices } from '../../lib/speech.ts';
import { isForeign, languageName, ownName, rankVoices, sameLanguage } from '../../lib/voices.ts';
import { ibis, useKid } from '../../store.tsx';
import { Switch } from './parents.styled.tsx';
import { Entry } from './SubjectsTab.styled.tsx';

const AUTOMATIC = '';
const SETTINGS_PATH =
  'Systemeinstellungen › Bedienungshilfen › Gesprochene Inhalte (oder «Vorlesen») › Systemstimme › Stimmen verwalten';

type Save = (work: Promise<Maybe<Subject>>) => Promise<void>;

export function LanguagesSection({ subject }: { subject: Subject }) {
  const { profile, reload } = useKid();
  const voices = useVoices();
  const [error, setError] = useState('');
  const languages = subject.languages ?? [];
  const tags = languages.map((l) => l.tag);
  const foreign = languages.filter((l) => isForeign(l.tag));
  const missing = foreign.filter((l) => !hasVoice(voices, l.tag));
  const save: Save = async (work) => {
    const r = await work;
    setError(failed(r) ? r.error : '');
    if (!failed(r)) await reload();
  };
  const setTags = (next: LanguageTag[]) => save(ibis.setSubjectLanguages(profile.id, subject.id, next));
  const offered = [...new Set(voices.map((v) => v.lang.replaceAll('_', '-')))]
    .filter((tag) => !tags.some((own) => sameLanguage(own, tag)))
    .map((tag) => ({ value: tag, label: `${languageName(tag)} (${tag})` }))
    .sort((a, b) => a.label.localeCompare(b.label, 'de'));
  return (
    <Stack>
      <Muted $small>
        Ibis erkennt die Sprachen im Material. Die oberste ist die Hauptsprache: Sie gilt, wenn bei einem Wort keine
        Sprache steht.
      </Muted>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {!languages.length && <Muted>Dieses Fach hat noch keine Fremdsprache.</Muted>}
      <div>
        {languages.map((language, i) => (
          <LanguageEntry
            key={language.tag}
            subject={subject}
            language={language}
            main={i === 0}
            save={save}
            onMain={() => void setTags([language.tag, ...tags.filter((t) => t !== language.tag)])}
            onRemove={() => void setTags(tags.filter((t) => t !== language.tag))}
          />
        ))}
      </div>
      <Field>
        Sprache hinzufügen
        <Combobox
          key={tags.join()}
          aria-label="Sprache hinzufügen"
          small
          value=""
          text=""
          placeholder="Sprache wählen oder Kennung eingeben, z. B. it-IT"
          newLabel="als Sprach-Kennung"
          options={offered}
          onChange={({ id, name }) => void setTags([...tags, id ?? name])}
        />
      </Field>
      {missing.length > 0 && <MissingVoices languages={missing} onError={setError} />}
      {foreign.length > 0 && (
        <Stack $gap="var(--space-1-5)">
          <Switch>
            <input
              type="checkbox"
              role="switch"
              checked={!!subject.listening}
              onChange={(e) => void save(ibis.setListening(profile.id, subject.id, e.target.checked))}
            />
            Mit den Ohren üben: Diktat und Hörverstehen
          </Switch>
          <Muted $small>
            Zu jedem geübten Wort kommen dann zwei neue Übungen dazu: hören und schreiben, hören und verstehen. Ein
            Thema, das schon sicher ist, steht darum wieder im «Überblick». Bei einer Prüfung wählt ihr es im Ziel
            separat.
          </Muted>
        </Stack>
      )}
    </Stack>
  );
}

function LanguageEntry({
  subject,
  language,
  main,
  save,
  onMain,
  onRemove,
}: {
  subject: Subject;
  language: LanguageProfile;
  main: boolean;
  save: Save;
  onMain: () => void;
  onRemove: () => void;
}) {
  const { profile, words } = useKid();
  const [removing, setRemoving] = useState(false);
  const all = useVoices();
  const voices = rankVoices(all, language.tag);
  const title = languageTitle(language);
  const known = words.find((w) => w.subject === subject.id && w.answerLang && sameLanguage(w.answerLang, language.tag));
  const sample = known?.answer.split('|')[0] ?? ownName(language.tag);
  const options = [
    { value: AUTOMATIC, label: voices[0] ? `Automatisch (${voices[0].name})` : 'Keine Stimme da' },
    ...voices.map((v) => ({ value: v.voiceURI, label: v.name })),
  ];
  const chosen = voices.some((v) => v.voiceURI === language.voice) ? language.voice! : AUTOMATIC;
  return (
    <Entry>
      <Stack $gap="var(--space-1-5)">
        <Row>
          <b>{title}</b>
          <Pill $tone="past">{language.tag}</Pill>
          {main && <Pill>Hauptsprache</Pill>}
        </Row>
        <LanguageFacts profile={language} />
        {isForeign(language.tag) && (
          <Row>
            <Select
              small
              auto
              aria-label={`Stimme für ${title}`}
              value={chosen}
              options={options}
              disabled={!voices.length}
              onChange={(voice) =>
                void save(ibis.chooseVoice(profile.id, subject.id, { tag: language.tag, ...(voice ? { voice } : {}) }))
              }
            />
            <SpeakButton lang={language.tag} lines={[{ text: sample }]} what="Stimme" subjectId={subject.id} />
          </Row>
        )}
      </Stack>
      <Row>
        {!main && (
          <Button $small $variant="ghost" onClick={onMain}>
            Als Hauptsprache
          </Button>
        )}
        {!removing && (
          <Button $small $variant="quiet" aria-label={`${title} entfernen`} onClick={() => setRemoving(true)}>
            <Icon of={X} size={16} />
          </Button>
        )}
      </Row>
      {removing && (
        <Row role="alertdialog" aria-label={`${title} entfernen`}>
          <Muted $small>{title} entfernen? Die Regeln zu dieser Sprache gehen verloren. Die Wörter bleiben.</Muted>
          <Button $small onClick={onRemove}>
            Entfernen
          </Button>
          <Button $small $variant="quiet" onClick={() => setRemoving(false)}>
            Abbrechen
          </Button>
        </Row>
      )}
    </Entry>
  );
}

function MissingVoices({ languages, onError }: { languages: LanguageProfile[]; onError: (error: string) => void }) {
  const open = async () => {
    const r = await ibis.openVoiceSettings();
    onError(failed(r) ? r.error : r.opened ? '' : 'Die Einstellungen liessen sich nicht öffnen. Öffne sie von Hand.');
  };
  return (
    <Notice $tone="warm">
      <Stack $gap="var(--space-2)">
        <span>
          Auf diesem Computer fehlt eine Stimme für {languages.map(languageTitle).join(', ')}. Ohne Stimme kann die App
          in dieser Sprache nichts vorlesen, und Übungen zum Hören gehen nicht.
        </span>
        <span>So lädst du eine: {SETTINGS_PATH}. Danach die App neu starten.</span>
        <Row>
          <Button $small $variant="ghost" onClick={() => void open()}>
            <Icon of={ExternalLink} size={16} /> Einstellungen öffnen
          </Button>
        </Row>
      </Stack>
    </Notice>
  );
}
