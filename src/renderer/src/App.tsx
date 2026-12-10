// App.tsx – The frame of the whole app: sidebar on the left, the current page on the right.
//
// The first time, nobody is there yet: Welcome asks «for kids or adults?».
// For kids, Welcome makes the first kid. Then the app shows a kid (Shell) or the parents' profile
// (ParentsProfile), which needs the password (ParentsLogin).
// For adults there is nothing to choose: one profile of their own (settingsView.adultProfile), one menu
// with all pages and the settings, no profile switch.
// Before all that, while Claude Code is missing or not logged in, a start screen offers to set it up (ClaudeSetup).
// At the very first start it also shows when Python is missing (optional: the maths scripts of the skills).
// «Später» goes on without Ibis until the next start.
import { styled } from 'next-yak';
import { useCallback, useEffect, useRef, useState } from 'react';

import { failed } from '../../shared/contracts/api.ts';
import { type Profile } from '../../shared/views/kids.ts';
import { type SettingsView } from '../../shared/views/settings.ts';
import { CLAUDE_ABOUT, ClaudeSetup, WITHOUT_CLAUDE } from './components/ClaudeSetup.tsx';
import { IbisPanel } from './components/IbisPanel.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { Button, Muted, Row, Sheet, Stack } from './components/ui.styled.tsx';
import { MissingFolder } from './dialogs/MissingFolder.tsx';
import { ParentsLogin } from './dialogs/ParentsLogin.tsx';
import { ProfileDialog } from './dialogs/ProfileDialog.tsx';
import { Welcome } from './dialogs/Welcome.tsx';
import { claudeNotReady, pythonNotReady, useTools } from './lib/useTools.ts';
import { Material } from './pages/Material.tsx';
import { SettingsCard } from './pages/parents/parents.styled.tsx';
import { ParentsProfile } from './pages/parents/ParentsProfile.tsx';
import { SettingsTab } from './pages/parents/SettingsTab.tsx';
import { Plan } from './pages/Plan.tsx';
import { Practice } from './pages/Practice.tsx';
import { Subjects } from './pages/Subjects.tsx';
import { Today } from './pages/Today.tsx';
import { Tutor } from './pages/Tutor.tsx';
import { ibis, IbisContext, KidProvider, SettingsContext, useAdults, useHashRoute, useIbis, useKid } from './store.tsx';
import { NARROW } from './theme/breakpoints.ts';

const Layout = styled.div<{ $panel: boolean }>`
  display: grid;
  /* menu · page · Ibis. Page and Ibis grow with the window. */
  /* (the whole value is swapped: an empty part would make the rule invalid) */
  grid-template-columns: ${({ $panel }) => ($panel ? 'var(--sidebar-width) minmax(0, 1fr) var(--panel-width)' : 'var(--sidebar-width) minmax(0, 1fr)')};
  @media (max-width: ${NARROW}px) {
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  }
  min-height: 100vh;
`;
const Main = styled.main`
  padding: var(--space-5) clamp(var(--space-4), 3vw, 36px) 90px;
  max-width: var(--content-max);
  width: 100%;
  min-width: 0;
`;

const LAST_KID = 'ibis-last-kid'; // remember who learned last (only a convenience)
const SETUP_SEEN = 'ibis-setup-seen'; // the first start on this computer is over (Python is only offered then)

type Dialog = 'profile' | 'parents-login' | null;

export function App() {
  const [kids, setKids] = useState<Profile[] | null>(null);
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [kidId, setKidId] = useState<string | null>(null);
  const [parents, setParents] = useState(false); // the parents' profile is open
  const [dialog, setDialog] = useState<Dialog>(null);
  const [tools] = useTools();
  // The start screen shows when Claude Code was not ready at start, or at the first start on this computer
  // when Python is not ready. It stays until «Weiter» or «Später».
  const [setup, setSetup] = useState<'unknown' | 'show' | 'done'>('unknown');
  // The first start on this computer: the start screen was never closed here (Python belongs to the computer too).
  const [firstStart] = useState(() => {
    try {
      return !localStorage.getItem(SETUP_SEEN);
    } catch {
      return true;
    }
  });
  useEffect(() => {
    if (!tools || setup !== 'unknown') return;
    // Still checking (the window opened before the check was done): wait for the pushed result.
    if (tools.claude.state === 'checking' || (firstStart && tools.python.state === 'checking')) return;
    setSetup(claudeNotReady(tools) || (firstStart && pythonNotReady(tools)) ? 'show' : 'done');
  }, [tools, firstStart, setup]);
  useEffect(() => {
    if (setup === 'done' && tools && tools.python.state !== 'checking')
      try {
        localStorage.setItem(SETUP_SEEN, '1');
      } catch {
        /* asked again next time */
      }
  }, [setup, tools]);
  // No answer (the engine room cannot tell): never an empty window, the app goes on without the start screen.
  // A check that is still running gets longer (each program may take up to 15 s), but never forever.
  const answered = !!tools;
  useEffect(() => {
    const t = setTimeout(() => setSetup((s) => (s === 'unknown' ? 'done' : s)), answered ? 30_000 : 3000);
    return () => clearTimeout(t);
  }, [answered]);

  const loadKids = useCallback(async () => {
    const list = await ibis.listKids();
    setKids(list);
    setKidId((current) => {
      const wanted = current || localStorage.getItem(LAST_KID);
      return list.find((k) => k.id === wanted)?.id || list[0]?.id || null;
    });
  }, []);
  const [loadError, setLoadError] = useState(''); // the settings could not be read (only matters before the first answer)
  const loadSettings = useCallback(async () => {
    const s = await ibis.settings();
    if (failed(s)) return setLoadError(s.error); // an error keeps the settings from before
    setLoadError('');
    setSettings(s);
  }, []);
  useEffect(() => {
    void loadKids();
    void loadSettings();
  }, [loadKids, loadSettings]);
  useEffect(() => {
    if (kidId) localStorage.setItem(LAST_KID, kidId);
  }, [kidId]);

  // Leave the parents' profile and learn as a kid. The parents' lock closes again.
  const learnAs = useCallback((id: string) => {
    void ibis.parentLogout();
    setParents(false);
    setKidId(id);
    if (location.hash) location.hash = 'overview';
  }, []);
  const closeParents = useCallback(() => setParents(false), []);
  // The parents' profile always starts with a fresh list of kids.
  const showParents = useCallback(() => {
    void loadKids();
    setParents(true);
  }, [loadKids]);
  const openParents = () => setDialog('parents-login');

  // Switching between kids and adults in the settings: stay in the settings of the new mode.
  const mode = settings?.mode;
  const lastMode = useRef(mode);
  useEffect(() => {
    const before = lastMode.current;
    lastMode.current = mode;
    if (before === 'adults' && mode === 'kids') showParents(); // the parents' profile is open right after the switch
    if (before === 'kids' && mode === 'adults') {
      setParents(false);
      location.hash = 'settings';
    }
  }, [mode, showParents]);

  if (settings === null && loadError) return <LoadFailed error={loadError} onRetry={loadSettings} />;
  if (kids === null || settings === null) return null; // still loading
  if (settings.dataFolderMissing)
    return <MissingFolder folder={settings.dataFolder} hasPassword={settings.hasPassword} />;
  if (setup === 'unknown') return null; // asks the engine room once (it checked Claude Code before the window opened)
  // A parents' password typed on the start screen (install, log in) must not stay open for the kid.
  if (setup === 'show')
    return (
      <SetupScreen
        ready={!claudeNotReady(tools)}
        onDone={() => {
          setSetup('done');
          void ibis.parentLogout();
        }}
      />
    );

  const adults = settings.mode === 'adults';
  const learner = adults ? settings.adultProfile : kidId; // who learns now
  let content: React.ReactNode;
  if (parents && !adults) {
    content = (
      <ParentsProfile
        kids={kids}
        kidId={kidId}
        onLearnAs={learnAs}
        onLocked={closeParents}
        onKidsChanged={loadKids}
        onSettingsChanged={loadSettings}
      />
    );
  } else if (!settings.mode || !learner) {
    content = <Welcome mode={settings.mode} onDone={loadKids} onSettingsChanged={loadSettings} />;
  } else {
    content = (
      // key={learner}: when you switch the kid, everything below starts fresh with the other kid's data
      <KidProvider key={learner} kidId={learner}>
        <Shell
          kids={kids}
          onSwitchKid={setKidId}
          onEditProfile={() => setDialog('profile')}
          onParents={openParents}
          onKidsChanged={loadKids}
          onSettingsChanged={loadSettings}
          dialog={dialog}
          setDialog={setDialog}
        />
      </KidProvider>
    );
  }
  return (
    <SettingsContext.Provider value={settings}>
      {content}
      {dialog === 'parents-login' && (
        <ParentsLogin
          onClose={() => setDialog(null)}
          onOpen={() => {
            setDialog(null);
            showParents();
          }}
        />
      )}
    </SettingsContext.Provider>
  );
}

// Claude Code (needed) and Python (optional): what they are for, the rows to set them up, and «Weiter» or «Später».
function SetupScreen({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  return (
    <Center $wide>
      <Stack>
        <h1>Ibis einrichten</h1>
        <Muted>
          {CLAUDE_ABOUT} {WITHOUT_CLAUDE} Python ist optional: Damit prüft Ibis seine Mathe mit einem Rechenprogramm
          nach.
        </Muted>
        <SettingsCard>
          <ClaudeSetup />
        </SettingsCard>
        <Row>
          {ready ? (
            <Button onClick={onDone}>Weiter</Button>
          ) : (
            <Button $variant="ghost" onClick={onDone}>
              Später
            </Button>
          )}
          {!ready && <Muted $small>In den Einstellungen unter «Werkzeuge» geht es auch später.</Muted>}
        </Row>
      </Stack>
    </Center>
  );
}

// The very first answer failed: say so, and try again on a click (never an empty window).
function LoadFailed({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <Center>
      <Sheet>
        <Stack>
          <h1>Ibis Tutor startet nicht richtig</h1>
          <Muted>Die Einstellungen liessen sich nicht lesen: {error}</Muted>
          <Row>
            <Button onClick={onRetry}>Nochmals versuchen</Button>
          </Row>
        </Stack>
      </Sheet>
    </Center>
  );
}
const Center = styled.div<{ $wide?: boolean }>`
  max-width: ${({ $wide }) => ($wide ? 'var(--settings-max)' : 'var(--dialog-narrow)')};
  margin: var(--space-7) auto;
  padding: 0 var(--space-4);
`;

type ShellProps = {
  kids: Profile[];
  onSwitchKid: (id: string) => void;
  onEditProfile: () => void;
  onParents: () => void;
  onKidsChanged: () => void;
  onSettingsChanged: () => Promise<void>;
  dialog: Dialog;
  setDialog: (d: Dialog) => void;
};

function Shell({
  kids,
  onSwitchKid,
  onEditProfile,
  onParents,
  onKidsChanged,
  onSettingsChanged,
  dialog,
  setDialog,
}: ShellProps) {
  const [route, detail, extra] = useHashRoute();
  const adults = useAdults();
  const page = route === 'settings' && !adults ? 'overview' : route; // kids find the settings in the parents' profile
  const { profile, reload } = useKid();
  const ibisView = useIbis(profile.id, page, () => void reload()); // Ibis next to you on every page
  const practising = page === 'tutor' && ibisView?.owner === 'practice' && ibisView.practice?.status !== 'done';
  const pages: Record<string, React.ReactNode> = {
    overview: <Today />,
    plan: <Plan />,
    appointments: <Plan />, // older links: appointments and worksheets are part of the plan now
    subjects: <Subjects subjectId={detail} topicId={extra} />,
    practice: <Practice subjectId={detail} focus={extra} />,
    tutor: <Tutor />,
    material: <Material subjectId={detail} topicId={extra} />, // from a subject or topic page: the upload goes there
    worksheets: <Plan />,
    settings: <SettingsTab onSettingsChanged={onSettingsChanged} />, // adults only
  };
  const panel = !practising && page !== 'settings'; // the settings need no Ibis next to them
  return (
    <IbisContext.Provider value={ibisView}>
      <Layout $panel={panel}>
        <Sidebar
          page={page === 'tutor' ? 'practice' : page}
          kids={kids}
          onSwitchKid={onSwitchKid}
          onEditProfile={onEditProfile}
          onParents={onParents}
        />
        <Main>{pages[page] ?? pages.overview}</Main>
        {/* While practising, Ibis talks right next to the task (Tutor.tsx): the chat column steps aside. */}
        {panel && <IbisPanel page={page} />}
        {dialog === 'profile' && (
          <ProfileDialog
            onClose={() => {
              setDialog(null);
              onKidsChanged();
            }}
          />
        )}
      </Layout>
    </IbisContext.Provider>
  );
}
