import { styled } from 'next-yak';
import { useCallback, useEffect, useRef, useState } from 'react';

import { failed } from '../../shared/contracts/api.ts';
import { type Profile } from '../../shared/views/kids.ts';
import { type SettingsView } from '../../shared/views/settings.ts';
import { CLAUDE_ABOUT, ClaudeSetup, PYTHON_STILL_INSTALLING, WITHOUT_CLAUDE } from './components/ClaudeSetup.tsx';
import { FeedbackHost } from './components/FeedbackHost.tsx';
import { IbisPanel } from './components/IbisPanel.tsx';
import { JobEndNotice } from './components/JobEndNotice.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { StartupLoading } from './components/StartupLoading.tsx';
import { Button, Muted, Row, Sheet, Stack } from './components/ui.styled.tsx';
import { SheetResultHost } from './components/worksheets/SheetResult.tsx';
import { MissingFolder } from './dialogs/MissingFolder.tsx';
import { ParentsLogin } from './dialogs/ParentsLogin.tsx';
import { ProfileDialog } from './dialogs/ProfileDialog.tsx';
import { Welcome } from './dialogs/Welcome.tsx';
import { type NoticeTarget, type NoticeView } from './lib/jobEndNotice.ts';
import { openSheetResult } from './lib/sheetResultRequest.ts';
import { markStartupOnce } from './lib/startupMarks.ts';
import { pythonInstalling } from './lib/toolsJob.ts';
import { claudeNotReady, pythonNotReady, useTools } from './lib/useTools.ts';
import { Glossary } from './pages/Glossary.tsx';
import { Lesson } from './pages/Lesson.tsx';
import { Material } from './pages/Material.tsx';
import { SettingsCard } from './pages/parents/parents.styled.tsx';
import { ParentsProfile } from './pages/parents/ParentsProfile.tsx';
import { SettingsTab } from './pages/parents/SettingsTab.tsx';
import { Plan } from './pages/Plan.tsx';
import { Practice } from './pages/Practice.tsx';
import { Reference } from './pages/Reference.tsx';
import { Subjects } from './pages/Subjects.tsx';
import { Today } from './pages/Today.tsx';
import { Tutor } from './pages/Tutor.tsx';
import { routeMark } from './scrollToFocus.ts';
import {
  goTo,
  ibis,
  IbisContext,
  KidProvider,
  onParentsRequest,
  type ParentsTarget,
  SettingsContext,
  useAdults,
  useHashRoute,
  useIbis,
  useKid,
} from './store.tsx';
import { NARROW } from './theme/breakpoints.ts';

const Layout = styled.div<{ $panel: boolean }>`
  display: grid;
  /* Why: the whole value is swapped; an empty part would make the rule invalid */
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

const READING_PAGES = new Set(['lesson', 'reference', 'glossary']);

const LAST_KID = 'ibis-last-kid';
const SETUP_SEEN = 'ibis-setup-seen';

type Dialog = 'profile' | 'parents-login' | null;

export function App() {
  const [kids, setKids] = useState<Profile[] | null>(null);
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [kidId, setKidId] = useState<string | null>(null);
  const [parentsOpen, setParentsOpen] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [tools] = useTools();
  const [firstStart] = useState(() => {
    try {
      return !localStorage.getItem(SETUP_SEEN);
    } catch {
      return true;
    }
  });
  // Why: after the first start the app does not wait for the Claude check; a problem shows in Ibis' panel instead.
  const [setup, setSetup] = useState<'unknown' | 'show' | 'done'>(firstStart ? 'unknown' : 'done');
  useEffect(() => {
    if (!tools || setup !== 'unknown') return;
    if (tools.claude.state === 'checking' || (firstStart && tools.python.state === 'checking')) return;
    setSetup(claudeNotReady(tools) || (firstStart && pythonNotReady(tools)) ? 'show' : 'done');
  }, [tools, firstStart, setup]);
  useEffect(() => {
    if (setup === 'done' && tools && tools.python.state !== 'checking')
      try {
        localStorage.setItem(SETUP_SEEN, '1');
      } catch {
        /* Why: ignored; at worst the start screen shows again next time */
      }
  }, [setup, tools]);
  // Why: never an empty window without an answer; a running check may take 15 s per program, but not forever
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
  const [loadError, setLoadError] = useState('');
  const loadSettings = useCallback(async () => {
    const s = await ibis.settings();
    if (failed(s)) return setLoadError(s.error);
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

  const learnAs = useCallback((id: string) => {
    void ibis.parentLogout();
    setParentsOpen(false);
    setKidId(id);
    if (location.hash) location.hash = 'overview';
  }, []);
  const closeParents = useCallback(() => setParentsOpen(false), []);
  const showParents = useCallback(() => {
    void loadKids();
    setParentsOpen(true);
  }, [loadKids]);
  const [parentsTarget, setParentsTarget] = useState<ParentsTarget | null>(null);
  const openParents = () => {
    setParentsTarget(null);
    setDialog('parents-login');
  };
  useEffect(
    () =>
      onParentsRequest((target) => {
        setParentsTarget(target);
        setDialog('parents-login');
      }),
    [],
  );

  const mode = settings?.mode;
  const openJob = useCallback((target: NoticeTarget) => {
    if ('parentsTab' in target) setParentsTarget({ tab: target.parentsTab });
    else if ('sheetOfJob' in target) openSheetResult({ jobId: target.sheetOfJob });
    else goTo(target.page);
  }, []);
  const lastMode = useRef(mode);
  useEffect(() => {
    const before = lastMode.current;
    lastMode.current = mode;
    if (before === 'adults' && mode === 'kids') showParents();
    if (before === 'kids' && mode === 'adults') {
      setParentsOpen(false);
      location.hash = 'settings';
    }
  }, [mode, showParents]);

  const shown = (settings === null && !!loadError) || (kids !== null && settings !== null && setup !== 'unknown');
  useEffect(() => {
    if (shown) markStartupOnce('dataLoaded');
  }, [shown]);

  if (settings === null && loadError)
    return (
      // Why direct={false}: without settings the mode is unknown, so the report waits for the parents like in kids mode.
      <FeedbackHost page={() => 'load-failed'} direct={false} onSettings={() => {}}>
        <LoadFailed error={loadError} onRetry={loadSettings} />
      </FeedbackHost>
    );
  if (kids === null || settings === null) return <StartupLoading />;
  const adults = settings.mode === 'adults';
  const withFeedback = (node: React.ReactNode) => (
    <FeedbackHost
      page={() => (parentsOpen && !adults ? 'parents' : location.hash.slice(1).split('/')[0] || 'overview')}
      direct={adults || parentsOpen}
      onSettings={() => {
        if (adults) location.hash = 'settings';
        else if (!parentsOpen) openParents();
      }}
    >
      {node}
    </FeedbackHost>
  );
  if (settings.dataFolderMissing)
    return withFeedback(<MissingFolder folder={settings.dataFolder} hasPassword={settings.hasPassword} />);
  if (setup === 'unknown') return <StartupLoading />;
  // Why: a parents' password typed on the start screen (install, log in) must not stay open for the kid.
  if (setup === 'show')
    return withFeedback(
      <SetupScreen
        ready={!claudeNotReady(tools)}
        installing={pythonInstalling(tools)}
        onDone={() => {
          setSetup('done');
          void ibis.parentLogout();
        }}
      />,
    );

  const learner = adults ? settings.adultProfile : kidId;
  const noticeView: NoticeView =
    parentsOpen && !adults ? { kind: 'parents' } : learner ? { kind: 'learner', learner } : { kind: 'none' };
  let content: React.ReactNode;
  if (parentsOpen && !adults) {
    content = (
      <ParentsProfile
        kids={kids}
        kidId={kidId}
        start={parentsTarget}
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
      // Why: key={learner} remounts everything below, so nothing of the previous kid's state survives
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
  return withFeedback(
    <SettingsContext.Provider value={settings}>
      {content}
      <JobEndNotice view={noticeView} onOpen={openJob} />
      {dialog === 'parents-login' && (
        <ParentsLogin
          onClose={() => setDialog(null)}
          onOpen={() => {
            setDialog(null);
            showParents();
          }}
        />
      )}
    </SettingsContext.Provider>,
  );
}

function SetupScreen({ ready, installing, onDone }: { ready: boolean; installing: boolean; onDone: () => void }) {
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
            <Button onClick={onDone} disabled={installing}>
              Weiter
            </Button>
          ) : (
            <Button $variant="ghost" onClick={onDone} disabled={installing}>
              Später
            </Button>
          )}
          {installing ? (
            <Muted $small role="status">
              {PYTHON_STILL_INSTALLING}
            </Muted>
          ) : (
            !ready && <Muted $small>In den Einstellungen unter «Werkzeuge» geht es auch später.</Muted>
          )}
        </Row>
      </Stack>
    </Center>
  );
}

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
  const page = route === 'settings' && !adults ? 'overview' : route;
  const { profile, reload } = useKid();
  const ibisView = useIbis(profile.id, page, () => void reload());
  const practising = page === 'tutor' && ibisView?.owner === 'practice' && ibisView.practice?.status !== 'done';
  const pages: Record<string, React.ReactNode> = {
    overview: <Today />,
    plan: <Plan />,
    // Why: older links still point here; appointments are part of the plan now
    appointments: <Plan />,
    subjects: <Subjects subjectId={detail} topicId={extra} />,
    lesson: <Lesson lessonId={detail} />,
    reference: <Reference topicId={detail} />,
    glossary: <Glossary subjectId={detail} />,
    practice: <Practice subjectId={detail} focus={extra} />,
    tutor: <Tutor />,
    material: <Material subjectId={detail} topicId={extra} />, // from a subject or topic page: the upload goes there
    worksheets: <Plan />,
    settings: <SettingsTab onSettingsChanged={onSettingsChanged} />, // adults only
  };
  const panel = !practising && page !== 'settings';
  return (
    <IbisContext.Provider value={ibisView}>
      <Layout $panel={panel}>
        <Sidebar
          page={page === 'tutor' ? 'practice' : READING_PAGES.has(page) ? 'subjects' : page}
          kids={kids}
          onSwitchKid={onSwitchKid}
          onEditProfile={onEditProfile}
          onParents={onParents}
        />
        <Main {...routeMark([route, detail, extra].filter(Boolean).join('/'))}>{pages[page] ?? pages.overview}</Main>
        {panel && <IbisPanel page={page} />}
        <SheetResultHost />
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
