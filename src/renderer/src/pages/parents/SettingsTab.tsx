import type { LucideIcon } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { failed } from '../../../../shared/contracts/api.ts';
import { ago } from '../../../../shared/contracts/dates.ts';
import { KID_AGE } from '../../../../shared/contracts/kids.ts';
import {
  type AppMode,
  type AppTheme,
  type UpdateChannel,
  type WeekStart,
} from '../../../../shared/contracts/settings.ts';
import {
  type AgentChange,
  type AgentEffortView,
  type AgentView,
  type AmountsView,
  type AmountView,
  type UpdateView,
} from '../../../../shared/views/settings.ts';
import {
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Download,
  FolderOpen,
  Icon,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Send,
  Sun,
  TriangleAlert,
} from '../../components/Icon.tsx';
import { Select } from '../../components/Select.tsx';
import { ToolsSetup } from '../../components/ToolsSetup.tsx';
import { Button, ErrorText, Field, Muted, Notice, Row, Stack } from '../../components/ui.styled.tsx';
import { useTools } from '../../lib/useTools.ts';
import { useUpdates } from '../../lib/useUpdates.ts';
import { ibis, useKid, useSettings } from '../../store.tsx';
import {
  FolderPath,
  GroupHead,
  RowControl,
  RowDetail,
  RowFolderPath,
  RowLabel,
  RowValue,
  Segmented,
  SettingRow,
  SettingsCard,
  SettingsGroup,
  SettingsPage,
  Switch,
} from './parents.styled.tsx';

export function SettingsTab({ onSettingsChanged }: { onSettingsChanged: () => Promise<void> }) {
  const settings = useSettings();
  if (!settings) return null;
  const mode = settings.mode ?? 'kids';
  return (
    <SettingsPage>
      <h1>Einstellungen</h1>

      {mode === 'adults' && <LearnerSettings />}

      <Group title="Zugang" about="Wer Ibis Tutor benutzt und wer etwas ändern darf.">
        <ModeSetting mode={mode} hasPassword={settings.hasPassword} onChanged={onSettingsChanged} />
        {(mode === 'kids' || settings.hasPassword) && <PasswordSetting onChanged={onSettingsChanged} />}
        {mode === 'kids' && <LessonApprovalSetting approval={settings.lessonApproval} onChanged={onSettingsChanged} />}
      </Group>

      <Group
        title="Werkzeuge"
        about="Die Programme, mit denen Ibis arbeitet. Einen Agent braucht es, Python ist optional."
      >
        <AgentsSetting />
        <SourceSearchSetting on={settings.sourceSearch} onChanged={onSettingsChanged} />
      </Group>

      <Group
        title="Übungsmenge"
        about="Wie viel in eine Übung und auf ein Arbeitsblatt kommt. Die App rechnet es aus der geplanten Zeit; Ibis hält sich daran."
      >
        <AmountSettings amounts={settings.amounts} onChanged={onSettingsChanged} />
      </Group>

      <Group
        title="Darstellung"
        about={mode === 'adults' ? 'Gilt auf diesem Computer.' : 'Gilt für alle Profile auf diesem Computer.'}
      >
        <ThemeSetting theme={settings.theme} onChanged={onSettingsChanged} />
        <WeekStartSetting day={settings.weekStart} onChanged={onSettingsChanged} />
        {mode === 'adults' && <RewardsSetting on={settings.rewards} onChanged={onSettingsChanged} />}
      </Group>

      <Group
        title="Daten"
        about={
          mode === 'adults'
            ? 'Alles liegt als Dateien in einem Ordner.'
            : 'Alles liegt als Dateien in einem Ordner, pro Kind ein Ordner unter «kids».'
        }
      >
        <FolderSetting folder={settings.dataFolder} fixed={settings.dataFolderFixed} />
      </Group>

      <UpdateSettings version={settings.version} />

      <Group
        title="Protokoll"
        about="Ibis schreibt auf, was in der App passiert, ohne Antworten, Texte oder Namen. Das hilft bei der Fehlersuche."
      >
        <LogSetting />
      </Group>
    </SettingsPage>
  );
}

function Group({ title, about, children }: { title: string; about: string; children: ReactNode }) {
  const id = useId();
  return (
    <SettingsGroup aria-labelledby={id}>
      <GroupHead>
        <h2 id={id}>{title}</h2>
        <p>{about}</p>
      </GroupHead>
      <SettingsCard>{children}</SettingsCard>
    </SettingsGroup>
  );
}

function Setting({
  name,
  hint,
  control,
  detail,
}: {
  name: string;
  hint?: ReactNode;
  control: (ids: { name: string; hint?: string }) => ReactNode;
  detail?: ReactNode;
}) {
  const id = useId();
  const ids = { name: id + '-name', hint: hint ? id + '-hint' : undefined };
  return (
    <SettingRow>
      <RowLabel>
        <b id={ids.name}>{name}</b>
        {hint && <small id={ids.hint}>{hint}</small>}
      </RowLabel>
      <RowControl>{control(ids)}</RowControl>
      {detail && <RowDetail>{detail}</RowDetail>}
    </SettingRow>
  );
}

function Choices<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
  ids,
  arrowsChoose = true,
}: {
  value: T;
  options: { value: T; label: string; icon?: LucideIcon }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  ids: { name: string; hint?: string };
  arrowsChoose?: boolean;
}) {
  // Why from the focused button: `value` changes only after the main process answered, a second key can come first.
  const move = (from: number, step: number) => {
    const next = (from + step + options.length) % options.length;
    if (arrowsChoose) onChange(options[next].value);
    return next;
  };
  return (
    <Segmented role="radiogroup" aria-labelledby={ids.name} aria-describedby={ids.hint}>
      {options.map((o, index) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => {
            const step =
              e.key === 'ArrowRight' || e.key === 'ArrowDown'
                ? 1
                : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                  ? -1
                  : 0;
            if (!step) return;
            e.preventDefault();
            const next = move(index, step);
            const group = e.currentTarget.parentElement;
            requestAnimationFrame(() => (group?.children[next] as HTMLElement | undefined)?.focus());
          }}
        >
          {o.icon && <Icon of={o.icon} size={16} />} {o.label}
        </button>
      ))}
    </Segmented>
  );
}

const Fixed = ({ children }: { children: ReactNode }) => (
  <Notice>
    <Icon of={TriangleAlert} size={18} /> {children}
  </Notice>
);

const MINUTES = [10, 15, 20, 30, 45, 60, 90, 120];

function LearnerSettings() {
  const { profile, setProfile } = useKid();
  const [error, setError] = useState('');
  const [others, setOthers] = useState<string[]>([]);
  useEffect(() => {
    void ibis.listKids().then((kids) => {
      if (!failed(kids)) setOthers(kids.map((k) => k.nickname));
    });
  }, []);

  async function save(change: {
    nickname?: string;
    age?: number;
    grade?: string;
    about?: string;
    maxMinutes?: number;
  }) {
    const r = await ibis.updateKid(profile.id, change);
    if (failed(r)) {
      setError(r.error);
      return null;
    }
    setError('');
    setProfile(r);
    return r;
  }

  const minutes = MINUTES.includes(profile.maxMinutes)
    ? MINUTES
    : [...MINUTES, profile.maxMinutes].sort((a, b) => a - b);
  return (
    <Group title="Lernen" about="Damit Ibis deinen Lernplan passend macht.">
      <TextSetting
        name="Name"
        hint="So spricht dich Ibis an."
        value={profile.nickname}
        max={20}
        placeholder="z.B. Sandra"
        onSave={async (nickname) => (await save({ nickname }))?.nickname}
      />
      <Setting
        name="Alter"
        hint="Damit Ibis passend erklärt."
        control={(ids) => <AgeInput ids={ids} age={profile.age} onSave={async (age) => (await save({ age }))?.age} />}
      />
      <TextSetting
        name="Kurs oder Ausbildung"
        hint="Was du gerade lernst."
        value={profile.grade}
        max={30}
        placeholder="z.B. Französisch B1"
        onSave={async (grade) => (await save({ grade }))?.grade}
      />
      <TextSetting
        name="Über mich"
        hint="Was Ibis über dich wissen soll."
        value={profile.about}
        max={200}
        placeholder="z.B. mag Fussball und Zeichnen"
        onSave={async (about) => (await save({ about }))?.about}
      />
      <Setting
        name="Lernzeit pro Tag"
        hint="Höchstens so lange plant Ibis an einem Tag."
        control={() => (
          <Select
            aria-label="Lernzeit pro Tag"
            value={String(profile.maxMinutes)}
            auto
            onChange={(v) => save({ maxMinutes: Number(v) })}
            options={minutes.map((m) => ({ value: String(m), label: m + ' Minuten' }))}
          />
        )}
        detail={
          (error || others.length > 0) && (
            <>
              {error && <ErrorText role="alert">{error}</ErrorText>}
              {others.length > 0 && (
                <Muted $small>
                  Weitere Profile in diesem Ordner: {others.join(', ')}. Im Modus «Kinder» sind sie wieder da.
                </Muted>
              )}
            </>
          )
        }
      />
    </Group>
  );
}

function AgeInput({
  ids,
  age,
  onSave,
}: {
  ids: { name: string; hint?: string };
  age: number;
  onSave: (age: number) => Promise<number | undefined>;
}) {
  const [text, setText] = useState(String(age));
  useEffect(() => setText(String(age)), [age]);
  const save = async () => {
    const n = Number(text);
    if (!Number.isInteger(n) || n < KID_AGE.min || n > KID_AGE.max || n === age) return setText(String(age));
    setText(String((await onSave(n)) ?? age));
  };
  return (
    <input
      type="number"
      min={KID_AGE.min}
      max={KID_AGE.max}
      aria-labelledby={ids.name}
      aria-describedby={ids.hint}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

function TextSetting({
  name,
  hint,
  value,
  max,
  placeholder,
  onSave,
}: {
  name: string;
  hint: string;
  value: string;
  max: number;
  placeholder?: string;
  onSave: (v: string) => Promise<string | undefined>;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const save = async () => {
    if (text.trim() !== value) setText((await onSave(text.trim())) ?? value);
  };
  return (
    <Setting
      name={name}
      hint={hint}
      control={(ids) => (
        <input
          aria-labelledby={ids.name}
          aria-describedby={ids.hint}
          value={text}
          maxLength={max}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
      )}
    />
  );
}

const MODE_HINT: Record<AppMode, string> = {
  kids: 'Kinder lernen, die Eltern haben ein eigenes Profil mit Passwort. Nur dort lassen sich Kinder anlegen, Material freigeben und Einstellungen ändern.',
  adults:
    'Du lernst selbst: ein Menü mit allem, ohne Profile, Passwort und Freigaben. Material ist sofort zum Üben bereit.',
};

function ModeSetting({
  mode,
  hasPassword,
  onChanged,
}: {
  mode: AppMode;
  hasPassword: boolean;
  onChanged: () => Promise<void>;
}) {
  const [wanted, setWanted] = useState<AppMode>(mode);
  const [error, setError] = useState('');
  const needsPassword = wanted === 'kids' && mode === 'adults' && !hasPassword;

  async function save(password?: string) {
    if (password !== undefined) {
      const r = await ibis.setParentPassword(password);
      if (failed(r)) return setError(r.error);
    }
    const r = await ibis.setMode(wanted);
    if (failed(r)) return setError(r.error);
    setError('');
    await onChanged();
  }

  const changing = wanted !== mode;
  return (
    <Setting
      name="Wer benutzt Ibis Tutor?"
      hint={MODE_HINT[wanted]}
      control={(ids) => (
        <Choices
          ids={ids}
          value={wanted}
          onChange={(v) => {
            setWanted(v);
            setError('');
          }}
          options={[
            { value: 'kids', label: 'Kinder' },
            { value: 'adults', label: 'Erwachsene' },
          ]}
        />
      )}
      detail={
        (changing || error) && (
          <>
            {changing &&
              (needsPassword ? (
                <NewPasswordForm
                  label="Für den Kinder-Modus braucht es ein Eltern-Passwort."
                  submit="Passwort festlegen und wechseln"
                  onSubmit={save}
                  onCancel={() => {
                    setWanted(mode);
                    setError('');
                  }}
                />
              ) : (
                <Row>
                  <Button onClick={() => save()}>Wechseln zu «{wanted === 'kids' ? 'Kinder' : 'Erwachsene'}»</Button>
                  <Button
                    $variant="quiet"
                    onClick={() => {
                      setWanted(mode);
                      setError('');
                    }}
                  >
                    Abbrechen
                  </Button>
                </Row>
              ))}
            {error && <ErrorText role="alert">{error}</ErrorText>}
          </>
        )
      }
    />
  );
}

function PasswordSetting({ onChanged }: { onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  return (
    <Setting
      name="Eltern-Passwort"
      hint="Öffnet das Eltern-Profil. Es schliesst sich nach 15 Minuten ohne Eltern-Aktion wieder, spätestens nach einer Stunde."
      control={() => (
        <>
          {done && (
            <Muted $small role="status">
              Das neue Passwort gilt ab jetzt.
            </Muted>
          )}
          {!open && (
            <Button
              $variant="ghost"
              data-end
              onClick={() => {
                setOpen(true);
                setDone(false);
              }}
            >
              Passwort ändern
            </Button>
          )}
        </>
      )}
      detail={
        open && (
          <>
            <NewPasswordForm
              label="Neues Passwort für das Eltern-Profil."
              submit="Passwort ändern"
              onCancel={() => {
                setOpen(false);
                setError('');
              }}
              onSubmit={async (pw) => {
                const r = await ibis.setParentPassword(pw);
                if (failed(r)) return setError(r.error);
                setError('');
                setOpen(false);
                setDone(true);
                await onChanged();
              }}
            />
            {error && <ErrorText role="alert">{error}</ErrorText>}
          </>
        )
      }
    />
  );
}

function NewPasswordForm({
  label,
  submit,
  onSubmit,
  onCancel,
}: {
  label: string;
  submit: string;
  onSubmit: (pw: string) => void;
  onCancel: () => void;
}) {
  const [pw, setPw] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (pw !== repeat) return setError('Die beiden Passwörter sind nicht gleich.');
        setError('');
        onSubmit(pw);
      }}
    >
      <Stack $gap="var(--space-2-5)">
        <Muted $small>{label}</Muted>
        <Row>
          <Field>
            Passwort
            <input
              type="password"
              required
              minLength={4}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete="new-password"
              autoFocus
            />
          </Field>
          <Field>
            Nochmals
            <input
              type="password"
              required
              minLength={4}
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
        </Row>
        {error && <ErrorText role="alert">{error}</ErrorText>}
        <Row>
          <Button type="submit">{submit}</Button>
          <Button type="button" $variant="quiet" onClick={onCancel}>
            Abbrechen
          </Button>
        </Row>
      </Stack>
    </form>
  );
}

const OTHER = '__other__';
const EFFORT_LABELS: Record<AgentEffortView, string> = { low: 'Wenig', normal: 'Normal', high: 'Viel' };
const AUTOMATIC = '__auto__';

const changeOf = (a: AgentView): AgentChange => ({
  id: a.id,
  enabled: a.enabled,
  ...(a.savedModel ? { model: a.savedModel } : {}),
  ...(a.effort ? { effort: a.effort } : {}),
});

function AgentsSetting() {
  const [tools] = useTools();
  const [agents, setAgents] = useState<AgentView[] | null>(null);
  const [error, setError] = useState('');
  const states = tools?.agents.map((agent) => `${agent.id} ${agent.state}`).join();
  useEffect(() => {
    void ibis.agents().then((r) => (failed(r) ? setError(r.error) : setAgents(r)));
  }, [states]);

  async function save(next: AgentView[]) {
    const r = await ibis.setAgents(next.map(changeOf));
    if (failed(r)) return setError(r.error);
    setError('');
    setAgents(r);
  }

  const several = !!agents && agents.filter((agent) => agent.runnable).length > 1;
  const settingOf = (id: string) => {
    const index = agents?.findIndex((agent) => agent.id === id) ?? -1;
    if (!agents || index < 0) return null;
    const agent = agents[index];
    const move = (step: number) => {
      const next = [...agents];
      [next[index], next[index + step]] = [next[index + step], next[index]];
      return save(next);
    };
    return (
      <AgentSetting
        key={`${id} ${agent.model}`}
        agent={agent}
        several={several}
        onChange={(changed) => save(agents.map((a) => (a.id === id ? changed : a)))}
        onMove={several && agent.runnable ? move : undefined}
        first={index === 0}
        last={index === agents.length - 1}
      />
    );
  };
  return (
    <>
      <ToolsSetup
        afterAgent={(id) => {
          const ready = tools?.agents.find((agent) => agent.id === id)?.state === 'ready';
          const runnable = agents?.find((agent) => agent.id === id)?.runnable;
          return ready || runnable ? settingOf(id) : null;
        }}
      />
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </>
  );
}

function AgentSetting({
  agent,
  several,
  onChange,
  onMove,
  first,
  last,
}: {
  agent: AgentView;
  several: boolean;
  onChange: (agent: AgentView) => Promise<void>;
  onMove?: (step: number) => Promise<void>;
  first: boolean;
  last: boolean;
}) {
  const fixed = agent.fixedModel !== null;
  const known = agent.models.some((m) => m.id === agent.model);
  const [other, setOther] = useState(!known);
  const [custom, setCustom] = useState(known ? '' : agent.model);
  const setModel = (model: string) => onChange({ ...agent, savedModel: model.trim() });

  return (
    <>
      <Setting
        name={several && agent.isDefault ? `Modell von ${agent.label} (Standard)` : `Modell von ${agent.label}`}
        hint={
          !agent.runnable
            ? `Gilt, sobald Ibis mit ${agent.label} arbeiten kann.`
            : several
              ? 'Der erste eingeschaltete Agent ist der Standard. Ein Wechsel gilt ab dem nächsten Auftrag.'
              : 'Ibis im Gespräch und beim Üben, Material lesen, Arbeitsblätter prüfen. Ein Wechsel gilt ab dem nächsten Auftrag.'
        }
        control={() => (
          <Select
            aria-label={`Modell von ${agent.label}`}
            disabled={fixed}
            value={other ? OTHER : agent.model}
            auto
            onChange={(v) => {
              if (v === OTHER) return setOther(true);
              setOther(false);
              void setModel(v);
            }}
            options={[
              ...agent.models.map((m) => ({ value: m.id, label: m.hint ? `${m.label} (${m.hint})` : m.label })),
              { value: OTHER, label: 'Anderes Modell …' },
            ]}
          />
        )}
        detail={
          (other || onMove || fixed) && (
            <>
              {other && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (custom.trim()) void setModel(custom);
                  }}
                >
                  <Row>
                    <Field>
                      Name des Modells
                      <input
                        value={custom}
                        disabled={fixed}
                        onChange={(e) => setCustom(e.target.value)}
                        placeholder={`z.B. ${agent.models[0]?.id ?? agent.model}`}
                        maxLength={60}
                      />
                    </Field>
                    <Button
                      type="submit"
                      $variant="ghost"
                      disabled={fixed || !custom.trim() || custom.trim() === agent.model}
                    >
                      Verwenden
                    </Button>
                  </Row>
                </form>
              )}
              {onMove && (
                <Row>
                  <Switch>
                    <input
                      type="checkbox"
                      role="switch"
                      checked={agent.enabled}
                      onChange={(e) => void onChange({ ...agent, enabled: e.target.checked })}
                    />
                    Eingeschaltet
                  </Switch>
                  <Button type="button" $variant="quiet" $small disabled={first} onClick={() => void onMove(-1)}>
                    <Icon of={ChevronUp} size={16} /> Nach oben
                  </Button>
                  <Button type="button" $variant="quiet" $small disabled={last} onClick={() => void onMove(1)}>
                    <Icon of={ChevronDown} size={16} /> Nach unten
                  </Button>
                </Row>
              )}
              {fixed && <Fixed>Das Modell ist mit IBIS_TUTOR_MODEL fest eingestellt ({agent.fixedModel}).</Fixed>}
            </>
          )
        }
      />
      {agent.efforts.length > 0 && (
        <Setting
          name={`Aufwand von ${agent.label}`}
          hint={`Wie gründlich ${agent.label} nachdenkt. Mehr Aufwand dauert länger.`}
          control={() => (
            <Select
              aria-label={`Aufwand von ${agent.label}`}
              value={agent.effort ?? AUTOMATIC}
              auto
              onChange={(v) => void onChange({ ...agent, effort: v === AUTOMATIC ? null : (v as AgentEffortView) })}
              options={[
                { value: AUTOMATIC, label: 'Automatisch (Ibis wählt pro Auftrag)' },
                ...agent.efforts.map((e) => ({ value: e, label: EFFORT_LABELS[e] })),
              ]}
            />
          )}
        />
      )}
    </>
  );
}

const THEMES: { value: AppTheme; label: string; icon: LucideIcon }[] = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Hell', icon: Sun },
  { value: 'dark', label: 'Dunkel', icon: Moon },
];

const LESSON_APPROVALS: { value: 'review' | 'direct'; label: string; icon: LucideIcon }[] = [
  { value: 'review', label: 'Zuerst anschauen', icon: CircleCheck },
  { value: 'direct', label: 'Direkt zeigen', icon: Send },
];

function LessonApprovalSetting({
  approval,
  onChanged,
}: {
  approval: 'review' | 'direct';
  onChanged: () => Promise<void>;
}) {
  const [error, setError] = useState('');
  return (
    <Setting
      name="Neue Lektionen"
      hint="Ibis schreibt Lektionen nur aus freigegebenem Material, mit festen Bausteinen und geprüften Fragen. «Direkt zeigen»: Das Kind sieht sie sofort, sie erscheinen trotzdem im Eingang und Sie können jede zurückziehen. Material und Funde aus dem Internet warten immer auf Sie."
      control={(ids) => (
        <Choices
          ids={ids}
          value={approval}
          options={LESSON_APPROVALS}
          onChange={async (v) => {
            const r = await ibis.setLessonApproval(v);
            if (failed(r)) return setError(r.error);
            setError('');
            await onChanged();
          }}
        />
      )}
      detail={error && <ErrorText role="alert">{error}</ErrorText>}
    />
  );
}

function ThemeSetting({ theme, onChanged }: { theme: AppTheme; onChanged: () => Promise<void> }) {
  const [error, setError] = useState('');
  return (
    <Setting
      name="Farben"
      hint="«System» folgt der Einstellung des Computers."
      control={(ids) => (
        <Choices
          ids={ids}
          value={theme}
          options={THEMES}
          onChange={async (v) => {
            const r = await ibis.setTheme(v);
            if (failed(r)) return setError(r.error);
            setError('');
            await onChanged();
          }}
        />
      )}
      detail={error && <ErrorText role="alert">{error}</ErrorText>}
    />
  );
}

// Why: day numbers as Date.getDay() counts them (0 = Sunday), listed Monday first.
const WEEK_DAYS: [WeekStart, string][] = [
  [1, 'Montag'],
  [2, 'Dienstag'],
  [3, 'Mittwoch'],
  [4, 'Donnerstag'],
  [5, 'Freitag'],
  [6, 'Samstag'],
  [0, 'Sonntag'],
];

function WeekStartSetting({ day, onChanged }: { day: WeekStart; onChanged: () => Promise<void> }) {
  const [error, setError] = useState('');
  return (
    <Setting
      name="Woche beginnt am"
      hint="Im Kalender des Lernplans und in der Datumsauswahl."
      control={() => (
        <Select
          aria-label="Woche beginnt am"
          value={String(day)}
          auto
          onChange={async (v) => {
            const r = await ibis.setWeekStart(Number(v) as WeekStart);
            if (failed(r)) return setError(r.error);
            setError('');
            await onChanged();
          }}
          options={WEEK_DAYS.map(([value, label]) => ({ value: String(value), label }))}
        />
      )}
      detail={error && <ErrorText role="alert">{error}</ErrorText>}
    />
  );
}

function RewardsSetting({ on, onChanged }: { on: boolean; onChanged: () => Promise<void> }) {
  const [error, setError] = useState('');
  return (
    <Setting
      name="Sterne und Stufen zeigen"
      hint="Sterne, Stufen und Abzeichen erscheinen auf Heute und am Ende einer Übung. Ausgeblendet zählt Ibis im Hintergrund weiter."
      control={(ids) => (
        <Switch>
          <input
            type="checkbox"
            role="switch"
            aria-labelledby={ids.name}
            aria-describedby={ids.hint}
            checked={on}
            onChange={async (e) => {
              const r = await ibis.setRewards(e.target.checked);
              if (failed(r)) return setError(r.error);
              setError('');
              await onChanged();
            }}
          />
        </Switch>
      )}
      detail={error && <ErrorText role="alert">{error}</ErrorText>}
    />
  );
}

const AMOUNT_ROWS: { name: keyof AmountsView; label: string; hint: string; unit: string }[] = [
  {
    name: 'tasksPer10',
    label: 'Aufgaben pro Übung',
    hint: 'Pro 10 Minuten geplante Zeit. Eine Übung von 30 Minuten hat dreimal so viele.',
    unit: 'Aufgaben',
  },
  {
    name: 'wordsPer10',
    label: 'Voci pro Übung',
    hint: 'Pro 10 Minuten geplante Zeit, im Karteikasten.',
    unit: 'Wörter',
  },
  {
    name: 'pagesPerSheet',
    label: 'Seiten pro Arbeitsblatt',
    hint: 'Etwa 15 Aufgaben pro Seite. Die Lösungen stehen auf einem eigenen Blatt.',
    unit: 'Seiten',
  },
];

function AmountSettings({ amounts, onChanged }: { amounts: AmountsView; onChanged: () => Promise<void> }) {
  return (
    <>
      {AMOUNT_ROWS.map((row) => (
        <AmountSetting key={row.name} {...row} amount={amounts[row.name]} onChanged={onChanged} />
      ))}
    </>
  );
}

function AmountSetting({
  name,
  label,
  hint,
  unit,
  amount,
  onChanged,
}: (typeof AMOUNT_ROWS)[number] & { amount: AmountView; onChanged: () => Promise<void> }) {
  const [error, setError] = useState('');
  async function save(value: number | null) {
    const r = await ibis.setPracticeAmounts({ [name]: value });
    if (failed(r)) return setError(r.error);
    setError('');
    await onChanged();
  }
  const options = Array.from({ length: amount.max - amount.min + 1 }, (_, i) => amount.min + i).map((n) => ({
    value: String(n),
    label: `${n} ${unit}${n === amount.suggested ? ' (Vorschlag)' : ''}`,
  }));
  return (
    <Setting
      name={label}
      hint={hint}
      control={() => (
        <>
          <Select
            aria-label={label}
            value={String(amount.value)}
            auto
            onChange={(v) => save(Number(v))}
            options={options}
          />
          {amount.changed && (
            <Button $variant="ghost" data-end onClick={() => save(null)}>
              <Icon of={RotateCcw} size={18} /> Zurück auf Vorschlag ({amount.suggested})
            </Button>
          )}
        </>
      )}
      detail={error && <ErrorText role="alert">{error}</ErrorText>}
    />
  );
}

function SourceSearchSetting({ on, onChanged }: { on: boolean; onChanged: () => Promise<void> }) {
  const [error, setError] = useState('');
  return (
    <Setting
      name="Ibis darf im Internet nach Quellen suchen"
      hint="Fehlt Material zu einem Thema, sucht Ibis im Hintergrund ein paar gute Seiten. Jede Seite wartet im Eingang, bis Eltern sie freigeben. Das Kind sucht nie selber."
      control={(ids) => (
        <Switch>
          <input
            type="checkbox"
            role="switch"
            aria-labelledby={ids.name}
            aria-describedby={ids.hint}
            checked={on}
            onChange={async (e) => {
              const r = await ibis.setSourceSearch(e.target.checked);
              if (failed(r)) return setError(r.error);
              setError('');
              await onChanged();
            }}
          />
        </Switch>
      )}
      detail={error && <ErrorText role="alert">{error}</ErrorText>}
    />
  );
}

function FolderSetting({ folder, fixed }: { folder: string; fixed: boolean }) {
  const [picked, setPicked] = useState<{ path: string; ibisData: boolean } | null>(null);
  const [error, setError] = useState('');
  const [restarting, setRestarting] = useState(false);

  async function pick() {
    const r = await ibis.pickDataFolder();
    if (failed(r)) return setError(r.error);
    setError('');
    setPicked(r);
  }

  async function move(how: 'copy' | 'use') {
    if (!picked) return;
    setRestarting(true);
    const r = await ibis.moveDataFolder(picked.path, how);
    if (failed(r)) {
      setRestarting(false);
      return setError(r.error);
    }
  }

  return (
    <Setting
      name="Datenordner"
      hint="Profile, Pläne, Übungen und Material."
      control={() => (
        <>
          <RowFolderPath>{folder}</RowFolderPath>
          {!fixed && !picked && (
            <Button $variant="ghost" data-end onClick={pick}>
              <Icon of={FolderOpen} size={18} /> Anderen Ordner wählen …
            </Button>
          )}
        </>
      )}
      detail={
        (fixed || picked || error) && (
          <>
            {fixed && <Fixed>Der Ordner ist mit IBIS_HOME fest eingestellt.</Fixed>}
            {picked && (
              <Notice $tone="warm">
                <Stack $gap="var(--space-2)">
                  <span>Neuer Ordner:</span>
                  <FolderPath>{picked.path}</FolderPath>
                  {restarting ? (
                    <Muted $small>Ibis Tutor startet neu …</Muted>
                  ) : picked.ibisData ? (
                    <>
                      <span>
                        Dort liegen schon Daten von Ibis Tutor. Die App verwendet dann diese Daten. Die jetzigen bleiben
                        im alten Ordner.
                      </span>
                      <Row>
                        <Button onClick={() => move('use')}>Diesen Ordner verwenden</Button>
                        <Button $variant="quiet" onClick={() => setPicked(null)}>
                          Abbrechen
                        </Button>
                      </Row>
                    </>
                  ) : (
                    <>
                      <span>
                        Ibis Tutor kopiert die Daten dorthin, prüft die Kopie und startet neu. Der alte Ordner bleibt
                        als Sicherung liegen.
                      </span>
                      <Row>
                        <Button onClick={() => move('copy')}>Daten mitnehmen</Button>
                        <Button $variant="ghost" onClick={() => move('use')}>
                          Leer beginnen
                        </Button>
                        <Button $variant="quiet" onClick={() => setPicked(null)}>
                          Abbrechen
                        </Button>
                      </Row>
                    </>
                  )}
                </Stack>
              </Notice>
            )}
            {error && <ErrorText role="alert">{error}</ErrorText>}
          </>
        )
      }
    />
  );
}

function LogSetting() {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  async function open() {
    setSaved(false);
    const r = await ibis.openLog();
    setError(failed(r) ? r.error : '');
  }

  async function save() {
    setSaving(true);
    setSaved(false);
    const r = await ibis.saveLog();
    setSaving(false);
    if (failed(r)) return setError(r.error);
    setError('');
    setSaved(r.saved);
  }

  return (
    <Setting
      name="App-Log"
      hint="Als Datei sichern, um es bei einem Fehler weiterzugeben."
      control={() => (
        <>
          <Button $variant="ghost" onClick={open}>
            <Icon of={FolderOpen} size={18} /> Log öffnen
          </Button>
          <Button $variant="ghost" onClick={save} disabled={saving}>
            <Icon of={Download} size={18} /> {saving ? 'Wird gesichert …' : 'Log sichern …'}
          </Button>
        </>
      )}
      detail={
        (saved || error) && (
          <>
            {saved && (
              <Muted $small role="status">
                Gesichert.
              </Muted>
            )}
            {error && <ErrorText role="alert">{error}</ErrorText>}
          </>
        )
      }
    />
  );
}

const CHANNELS: { value: UpdateChannel; label: string }[] = [
  { value: 'stable', label: 'Stabil' },
  { value: 'prerelease', label: 'Vorabversionen' },
];

type UpdateRow = 'check' | 'install' | 'auto' | 'channel';

function UpdateSettings({ version }: { version: string }) {
  const [view, setView] = useUpdates();
  const [error, setError] = useState<{ row: UpdateRow; text: string } | null>(null);
  const [installing, setInstalling] = useState(false);
  // Why: an error right after a found version is a failed download, so it belongs to that version's row.
  const lastFound = useRef<{ version: string; state: 'available' | 'ready' } | null>(null);
  // Why: «vor 4 Min.» gets older while the page stays open, so it is drawn again every minute.
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => clearInterval(timer);
  }, []);

  const about = 'Neue Versionen kommen von GitHub. Ibis Tutor lädt sie und installiert sie beim nächsten Start.';
  const versionRow = (detail?: ReactNode) => (
    <Setting
      name="Version"
      hint="Die Version, die läuft."
      control={() => <RowValue>Ibis Tutor {version}</RowValue>}
      detail={detail}
    />
  );
  if (!view)
    return (
      <Group title="Updates" about={about}>
        {versionRow()}
      </Group>
    );
  const { status } = view;
  const checking = status.state === 'checking';
  const errorIn = (row: UpdateRow) => error?.row === row && <ErrorText role="alert">{error.text}</ErrorText>;

  async function run(row: UpdateRow, action: () => Promise<unknown>) {
    const r = await action();
    if (r && typeof r === 'object' && failed(r)) return setError({ row, text: r.error });
    setError(null);
    if (r && typeof r === 'object' && 'status' in r) setView(r as UpdateView);
  }

  const lastCheck = checking
    ? 'Sucht …'
    : !view.lastCheck
      ? 'Noch nie'
      : ago(view.lastCheck) + (status.state === 'none' ? ': aktuell' : '');

  const found =
    status.state === 'available' || status.state === 'downloading' || status.state === 'ready' ? status : null;
  if (found) lastFound.current = { version: found.version, state: found.state === 'ready' ? 'ready' : 'available' };
  else if (status.state !== 'error') lastFound.current = null;
  const downloadError = status.state === 'error' && lastFound.current ? status.message : null;
  const shown = found ?? (downloadError ? lastFound.current : null);

  return (
    <Group title="Updates" about={about}>
      {versionRow(
        !view.available && <Fixed>Diese Version kann sich nicht selbst aktualisieren (Entwicklungsversion).</Fixed>,
      )}

      <Setting
        name="Zuletzt geprüft"
        control={() => (
          <>
            <RowValue>{lastCheck}</RowValue>
            <Button
              $variant="ghost"
              data-end
              disabled={!view.available || checking}
              onClick={() => run('check', () => ibis.checkUpdates())}
            >
              <Icon of={RefreshCw} size={18} /> Nach Updates suchen
            </Button>
          </>
        )}
        detail={
          ((status.state === 'error' && !downloadError) || error?.row === 'check') && (
            <>
              {status.state === 'error' && !downloadError && <ErrorText role="alert">{status.message}</ErrorText>}
              {errorIn('check')}
            </>
          )
        }
      />

      {shown && (
        <Setting
          name="Neue Version"
          hint={
            <span role="status">
              {shown.state === 'available' && `Version ${shown.version} ist da.`}
              {shown.state === 'downloading' && `Version ${shown.version} wird geladen.`}
              {shown.state === 'ready' && `Version ${shown.version} ist bereit. Ein Neustart installiert sie.`}
              {shown.state === 'ready' &&
                shown.version.includes('-') &&
                view.channel === 'stable' &&
                ' (Eine Vorabversion von vorher: sie wird trotzdem installiert.)'}
            </span>
          }
          control={() =>
            found?.state === 'downloading' ? (
              <RowValue data-end>{found.percent} %</RowValue>
            ) : (
              <Button
                data-end
                disabled={installing}
                onClick={async () => {
                  setInstalling(true);
                  await run('install', () => ibis.installUpdate());
                  setInstalling(false);
                }}
              >
                {installing
                  ? 'Bitte warten …'
                  : shown.state === 'ready'
                    ? 'Neu starten und installieren'
                    : 'Herunterladen und installieren'}
              </Button>
            )
          }
          detail={
            (downloadError || error?.row === 'install') && (
              <>
                {downloadError && <ErrorText role="alert">{downloadError}</ErrorText>}
                {errorIn('install')}
              </>
            )
          }
        />
      )}

      <Setting
        name="Automatische Updates"
        hint="Sucht alle paar Stunden nach einer neuen Version und lädt sie im Hintergrund. Aus: nur «Nach Updates suchen» sucht."
        control={(ids) => (
          <Switch>
            <input
              type="checkbox"
              role="switch"
              aria-labelledby={ids.name}
              aria-describedby={ids.hint}
              checked={view.auto}
              disabled={view.autoFixed}
              onChange={(e) => run('auto', () => ibis.setAutoUpdate(e.target.checked))}
            />
          </Switch>
        )}
        detail={
          (view.autoFixed || error?.row === 'auto') && (
            <>
              {view.autoFixed && <Fixed>Automatische Updates sind mit IBIS_AUTO_UPDATE fest eingestellt.</Fixed>}
              {errorIn('auto')}
            </>
          )
        }
      />

      <Setting
        name="Kanal"
        hint={view.channel === 'stable' ? 'Nur fertige Versionen.' : 'Auch Vorabversionen, zum Ausprobieren.'}
        control={(ids) => (
          <Choices
            ids={ids}
            value={view.channel}
            options={CHANNELS}
            arrowsChoose={false}
            disabled={view.channelFixed}
            onChange={(v) => run('channel', () => ibis.setUpdateChannel(v))}
          />
        )}
        detail={
          (view.channelFixed || error?.row === 'channel') && (
            <>
              {view.channelFixed && <Fixed>Der Kanal ist mit IBIS_UPDATE_CHANNEL fest eingestellt.</Fixed>}
              {errorIn('channel')}
            </>
          )
        }
      />
    </Group>
  );
}
