// SettingsTab.tsx – Tab «Einstellungen»: for kids or adults, the Claude model, colours, the first day of the week, the data folder, the password and updates.
import { useState } from "react";
import { MODEL_CHOICES, failed, type AppMode, type AppTheme, type UpdateChannel, type UpdateView, type WeekStart } from "../../../../shared/types.ts";
import { ibis, useSettings } from "../../store.tsx";
import { Button, Field, Muted, Notice, Row, Sheet, Stack, ErrorText } from "../../components/ui.styled.tsx";
import { FolderOpen, Icon, KeyRound, RefreshCw, TriangleAlert } from "../../components/Icon.tsx";
import { ChoiceCard, FolderPath, Facts, Switch } from "./parents.styled.tsx";
import { checkedAt, useUpdates } from "../../lib/useUpdates.ts";
import { Select } from "../../components/Select.tsx";

export function SettingsTab({ onSettingsChanged }: { onSettingsChanged: () => Promise<void> }) {
  const settings = useSettings();
  if (!settings) return null;
  return (
    <Stack>
      <h1>Einstellungen</h1>
      <ModeSetting mode={settings.mode ?? "kids"} hasPassword={settings.hasPassword} onChanged={onSettingsChanged} />
      <ModelSetting model={settings.model} fixed={settings.modelFixed} onChanged={onSettingsChanged} />
      <ThemeSetting theme={settings.theme} onChanged={onSettingsChanged} />
      <WeekStartSetting day={settings.weekStart} onChanged={onSettingsChanged} />
      <FolderSetting folder={settings.dataFolder} fixed={settings.dataFolderFixed} />
      {(settings.mode === "kids" || settings.hasPassword) && <PasswordSetting onChanged={onSettingsChanged} />}
      <UpdateSetting />
      <Sheet>
        <h2>Über Ibis Tutor</h2>
        <Muted $small>Version {settings.version}. Alle Daten liegen als Dateien im Datenordner (pro Profil ein Ordner unter «kids»).</Muted>
      </Sheet>
    </Stack>
  );
}

// ---------- For kids or for adults ----------
function ModeSetting({ mode, hasPassword, onChanged }: { mode: AppMode; hasPassword: boolean; onChanged: () => Promise<void> }) {
  const [wanted, setWanted] = useState<AppMode>(mode);
  const [error, setError] = useState("");
  const needsPassword = wanted === "kids" && mode === "adults" && !hasPassword;

  async function save(password?: string) {
    if (password !== undefined) {
      const r = await ibis.setParentPassword(password);
      if (failed(r)) return setError(r.error);
    }
    const r = await ibis.setMode(wanted);
    if (failed(r)) return setError(r.error);
    setError("");
    await onChanged();
  }

  return (
    <Sheet>
      <h2>Wer benutzt Ibis Tutor?</h2>
      <Stack $gap="var(--space-2)">
        <ChoiceCard>
          <input type="radio" name="mode" checked={wanted === "kids"} onChange={() => setWanted("kids")} />
          <b>Kinder</b>
          <small>Kinder lernen, die Eltern haben ein eigenes Profil mit Passwort. Nur dort lassen sich Kinder anlegen, Material freigeben und Einstellungen ändern.</small>
        </ChoiceCard>
        <ChoiceCard>
          <input type="radio" name="mode" checked={wanted === "adults"} onChange={() => setWanted("adults")} />
          <b>Erwachsene</b>
          <small>Kein Passwort und keine Freigaben: Wer lernt, darf alles. Material ist sofort zum Üben bereit.</small>
        </ChoiceCard>
      </Stack>
      {wanted !== mode && (needsPassword
        ? <NewPasswordForm label="Für den Kinder-Modus braucht es ein Eltern-Passwort." submit="Passwort festlegen und wechseln" onSubmit={save} />
        : <Row><Button onClick={() => save()}>Wechseln zu «{wanted === "kids" ? "Kinder" : "Erwachsene"}»</Button></Row>)}
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Sheet>
  );
}

// ---------- Claude model ----------
const OTHER = "__other__"; // the entry «Anderes Modell …» (no Claude model has this name)
function ModelSetting({ model, fixed, onChanged }: { model: string; fixed: boolean; onChanged: () => Promise<void> }) {
  const known = MODEL_CHOICES.some((m) => m.id === model);
  const [other, setOther] = useState(!known); // «Anderes Modell …» chosen: a field for the name
  const [custom, setCustom] = useState(known ? "" : model);
  const [error, setError] = useState("");

  async function save(next: string) {
    const r = await ibis.setModel(next.trim());
    if (failed(r)) return setError(r.error);
    setError("");
    await onChanged();
  }

  return (
    <Sheet>
      <h2>Claude-Modell</h2>
      <Muted $small>Mit diesem Modell arbeitet Claude überall: Ibis im Gespräch und beim Üben, Material lesen, Arbeitsblätter prüfen. Ein Wechsel gilt ab dem nächsten Gespräch.</Muted>
      {fixed && <Notice><Icon of={TriangleAlert} size={18} /> Das Modell ist mit IBIS_TUTOR_MODEL fest eingestellt ({model}).</Notice>}
      <Row>
        <Field>Modell
          <Select disabled={fixed} value={other ? OTHER : model} auto onChange={(v) => {
            if (v === OTHER) return setOther(true);
            setOther(false);
            save(v);
          }} options={[...MODEL_CHOICES.map((m) => ({ value: m.id, label: `${m.label} (${m.hint})` })), { value: OTHER, label: "Anderes Modell …" }]} />
        </Field>
        {other && (
          <form onSubmit={(e) => { e.preventDefault(); if (custom.trim()) save(custom); }}>
            <Row>
              <Field>Name aus Claude Code
                <input value={custom} disabled={fixed} onChange={(e) => setCustom(e.target.value)} placeholder="z.B. claude-sonnet-5-5" maxLength={60} />
              </Field>
              <Button type="submit" $variant="ghost" disabled={fixed || !custom.trim() || custom.trim() === model}>Verwenden</Button>
            </Row>
          </form>
        )}
      </Row>
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Sheet>
  );
}

// ---------- Light or dark ----------
const THEMES: [AppTheme, string][] = [["system", "Systemeinstellung"], ["light", "Hell"], ["dark", "Dunkel"]];

function ThemeSetting({ theme, onChanged }: { theme: AppTheme; onChanged: () => Promise<void> }) {
  const [error, setError] = useState("");
  return (
    <Sheet>
      <h2>Darstellung</h2>
      <Row><Field>Farben
        <Select value={theme} auto onChange={async (v) => {
          const r = await ibis.setTheme(v as AppTheme);
          if (failed(r)) return setError(r.error);
          setError("");
          await onChanged();
        }} options={THEMES.map(([value, label]) => ({ value, label }))} />
      </Field></Row>
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Sheet>
  );
}

// ---------- First day of the week ----------
// Day numbers like Date.getDay(): 1 = Monday … 0 = Sunday. Listed Monday first.
const WEEK_DAYS: [WeekStart, string][] = [[1, "Montag"], [2, "Dienstag"], [3, "Mittwoch"], [4, "Donnerstag"], [5, "Freitag"], [6, "Samstag"], [0, "Sonntag"]];

function WeekStartSetting({ day, onChanged }: { day: WeekStart; onChanged: () => Promise<void> }) {
  const [error, setError] = useState("");
  return (
    <Sheet>
      <h2>Kalender</h2>
      <Muted $small>Mit diesem Tag beginnt die Woche im Kalender des Lernplans und in der Datumsauswahl.</Muted>
      <Row><Field>Woche beginnt am
        <Select value={String(day)} auto onChange={async (v) => {
          const r = await ibis.setWeekStart(Number(v) as WeekStart);
          if (failed(r)) return setError(r.error);
          setError("");
          await onChanged();
        }} options={WEEK_DAYS.map(([value, label]) => ({ value: String(value), label }))} />
      </Field></Row>
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Sheet>
  );
}

// ---------- Data folder ----------
function FolderSetting({ folder, fixed }: { folder: string; fixed: boolean }) {
  const [picked, setPicked] = useState<{ path: string; ibisData: boolean } | null>(null);
  const [error, setError] = useState("");
  const [restarting, setRestarting] = useState(false);

  async function pick() {
    const r = await ibis.pickDataFolder();
    if (failed(r)) return setError(r.error);
    setError("");
    setPicked(r);
  }

  async function move(how: "copy" | "use") {
    if (!picked) return;
    setRestarting(true);
    const r = await ibis.moveDataFolder(picked.path, how);
    if (failed(r)) { setRestarting(false); return setError(r.error); }
  }

  return (
    <Sheet>
      <h2>Datenordner</h2>
      <Muted $small>Hier liegen alle Profile, Pläne, Übungen und das Material als Dateien.</Muted>
      <FolderPath>{folder}</FolderPath>
      {fixed && <Notice><Icon of={TriangleAlert} size={18} /> Der Ordner ist mit IBIS_HOME fest eingestellt.</Notice>}
      {!fixed && !picked && <Row><Button $variant="ghost" onClick={pick}><Icon of={FolderOpen} size={18} /> Anderen Ordner wählen …</Button></Row>}
      {picked && (
        <Notice $tone="warm">
          <Stack $gap="var(--space-2)">
            <span>Neuer Ordner:</span>
            <FolderPath>{picked.path}</FolderPath>
            {restarting ? <Muted $small>Ibis Tutor startet neu …</Muted> : picked.ibisData ? (
              <>
                <span>Dort liegen schon Daten von Ibis Tutor. Die App verwendet dann diese Daten. Die jetzigen bleiben im alten Ordner.</span>
                <Row>
                  <Button onClick={() => move("use")}>Diesen Ordner verwenden</Button>
                  <Button $variant="quiet" onClick={() => setPicked(null)}>Abbrechen</Button>
                </Row>
              </>
            ) : (
              <>
                <span>Ibis Tutor kopiert die Daten dorthin, prüft die Kopie und startet neu. Der alte Ordner bleibt als Sicherung liegen.</span>
                <Row>
                  <Button onClick={() => move("copy")}>Daten mitnehmen</Button>
                  <Button $variant="ghost" onClick={() => move("use")}>Leer beginnen</Button>
                  <Button $variant="quiet" onClick={() => setPicked(null)}>Abbrechen</Button>
                </Row>
              </>
            )}
          </Stack>
        </Notice>
      )}
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Sheet>
  );
}

// ---------- Updates (see src/main/updates.ts) ----------
const CHANNELS: { value: UpdateChannel; label: string }[] = [
  { value: "stable", label: "Stabil (nur fertige Versionen)" },
  { value: "prerelease", label: "Vorabversionen (zum Ausprobieren)" },
];

function UpdateSetting() {
  const [view, setView] = useUpdates();
  const [error, setError] = useState("");
  const [installing, setInstalling] = useState(false);
  if (!view) return null;
  const { status } = view;
  const checking = status.state === "checking";

  async function run(action: () => Promise<unknown>) {
    const r = await action();
    if (r && typeof r === "object" && failed(r)) return setError(r.error);
    setError("");
    if (r && typeof r === "object" && "status" in r) setView(r as UpdateView);
  }

  return (
    <Sheet aria-labelledby="updates-title">
      <h2 id="updates-title">Updates</h2>
      <Facts>
        <dt>Version</dt><dd>{view.version}</dd>
        <dt>Zuletzt geprüft</dt><dd>{checkedAt(view.lastCheck)}</dd>
      </Facts>
      {!view.available && <Notice><Icon of={TriangleAlert} size={18} /> Diese Version kann sich nicht selbst aktualisieren (Entwicklungsversion).</Notice>}
      <Row>
        <Button $variant="ghost" disabled={!view.available || checking} onClick={() => run(() => ibis.checkUpdates())}>
          <Icon of={RefreshCw} size={18} /> {checking ? "Sucht …" : "Nach Updates suchen"}
        </Button>
        <Muted $small role="status">
          {status.state === "none" && "Ibis Tutor ist auf dem neusten Stand."}
          {status.state === "available" && `Version ${status.version} ist da.`}
          {status.state === "downloading" && `Version ${status.version} wird geladen (${status.percent} %).`}
          {status.state === "ready" && `Version ${status.version} ist bereit. Ein Neustart installiert sie.`}
          {status.state === "ready" && status.version.includes("-") && view.channel === "stable" && " (Eine Vorabversion von vorher: sie wird trotzdem installiert.)"}
        </Muted>
      </Row>
      {status.state === "error" && <ErrorText role="alert">{status.message}</ErrorText>}
      {(status.state === "available" || status.state === "ready") && (
        <Row><Button disabled={installing} onClick={async () => { setInstalling(true); await run(() => ibis.installUpdate()); setInstalling(false); }}>
          {installing ? "Bitte warten …" : status.state === "ready" ? "Neu starten und installieren" : "Herunterladen und installieren"}
        </Button></Row>
      )}
      <Switch>
        <input type="checkbox" role="switch" checked={view.auto} disabled={view.autoFixed} onChange={(e) => run(() => ibis.setAutoUpdate(e.target.checked))} />
        <span><b>Automatische Updates</b><small>Sucht alle paar Stunden nach einer neuen Version und lädt sie im Hintergrund. Installiert wird beim nächsten Start oder per Klick.</small></span>
      </Switch>
      {view.autoFixed && <Notice><Icon of={TriangleAlert} size={18} /> Automatische Updates sind mit IBIS_AUTO_UPDATE fest eingestellt.</Notice>}
      <Row><Field>Kanal
        <Select value={view.channel} disabled={view.channelFixed} auto onChange={(v) => run(() => ibis.setUpdateChannel(v as UpdateChannel))} options={CHANNELS} />
      </Field></Row>
      {view.channelFixed && <Notice><Icon of={TriangleAlert} size={18} /> Der Kanal ist mit IBIS_UPDATE_CHANNEL fest eingestellt.</Notice>}
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Sheet>
  );
}

// ---------- Parents' password ----------
function PasswordSetting({ onChanged }: { onChanged: () => Promise<void> }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  return (
    <Sheet>
      <h2><Icon of={KeyRound} size={20} /> Eltern-Passwort</h2>
      {done ? <Muted>Das neue Passwort gilt ab jetzt.</Muted> : (
        <NewPasswordForm label="Neues Passwort für das Eltern-Profil." submit="Passwort ändern" onSubmit={async (pw) => {
          const r = await ibis.setParentPassword(pw);
          if (failed(r)) return setError(r.error);
          setError("");
          setDone(true);
          await onChanged();
        }} />
      )}
      {error && <ErrorText role="alert">{error}</ErrorText>}
    </Sheet>
  );
}

function NewPasswordForm({ label, submit, onSubmit }: { label: string; submit: string; onSubmit: (pw: string) => void }) {
  const [pw, setPw] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (pw !== repeat) return setError("Die beiden Passwörter sind nicht gleich."); setError(""); onSubmit(pw); }}>
      <Stack $gap="var(--space-2-5)">
        <Muted $small>{label}</Muted>
        <Row>
          <Field>Passwort<input type="password" required minLength={4} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
          <Field>Nochmals<input type="password" required minLength={4} value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" /></Field>
        </Row>
        {error && <ErrorText role="alert">{error}</ErrorText>}
        <Row><Button type="submit">{submit}</Button></Row>
      </Stack>
    </form>
  );
}
