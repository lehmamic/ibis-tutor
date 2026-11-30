// App.tsx – The frame of the whole app: sidebar on the left, the current page on the right.
//
// The first time, nobody is there yet: Welcome asks «for kids or adults?» and makes the first profile.
// Then the app shows a kid (Shell) or the parents' profile (ParentsProfile). For kids the parents'
// profile needs the password (ParentsLogin); for adults it is called «Einstellungen» and is open.
import { useCallback, useEffect, useState } from "react";
import { styled } from "next-yak";
import type { Profile, SettingsView } from "../../shared/types.ts";
import { IbisContext, KidProvider, SettingsContext, ibis, useHashRoute, useIbis, useKid } from "./store.tsx";
import { Sidebar } from "./components/Sidebar.tsx";
import { IbisPanel } from "./components/IbisPanel.tsx";
import { ProfileDialog } from "./dialogs/ProfileDialog.tsx";
import { ParentsLogin } from "./dialogs/ParentsLogin.tsx";
import { MissingFolder } from "./dialogs/MissingFolder.tsx";
import { ParentsProfile } from "./pages/parents/ParentsProfile.tsx";
import { Welcome } from "./dialogs/Welcome.tsx";
import { Today } from "./pages/Today.tsx";
import { Plan } from "./pages/Plan.tsx";
import { Subjects } from "./pages/Subjects.tsx";
import { Practice } from "./pages/Practice.tsx";
import { Tutor } from "./pages/Tutor.tsx";
import { Material } from "./pages/Material.tsx";
import { NARROW } from "./theme/breakpoints.ts";

const Layout = styled.div<{ $panel: boolean }>`
  display: grid;
  /* menu · page · Ibis. Page and Ibis grow with the window. */
  /* (the whole value is swapped: an empty part would make the rule invalid) */
  grid-template-columns: ${({ $panel }) => ($panel ? "var(--sidebar-width) minmax(0, 1fr) var(--panel-width)" : "var(--sidebar-width) minmax(0, 1fr)")};
  @media (max-width: ${NARROW}px) { grid-template-columns: var(--sidebar-width) minmax(0, 1fr); }
  min-height: 100vh;
`;
const Main = styled.main`
  padding: var(--space-5) clamp(var(--space-4), 3vw, 36px) 90px;
  max-width: var(--content-max);
  width: 100%;
  min-width: 0;
`;

const LAST_KID = "ibis-last-kid"; // remember who learned last (only a convenience)

type Dialog = "profile" | "parents-login" | null;

export function App() {
  const [kids, setKids] = useState<Profile[] | null>(null);
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [kidId, setKidId] = useState<string | null>(null);
  const [parents, setParents] = useState(false); // the parents' profile is open
  const [dialog, setDialog] = useState<Dialog>(null);

  const loadKids = useCallback(async () => {
    const list = await ibis.listKids();
    setKids(list);
    setKidId((current) => {
      const wanted = current || localStorage.getItem(LAST_KID);
      return list.find((k) => k.id === wanted)?.id || list[0]?.id || null;
    });
  }, []);
  const loadSettings = useCallback(async () => { setSettings(await ibis.settings()); }, []);
  useEffect(() => { loadKids(); loadSettings(); }, [loadKids, loadSettings]);
  useEffect(() => { if (kidId) localStorage.setItem(LAST_KID, kidId); }, [kidId]);

  // Leave the parents' profile and learn as a kid. For kids the parents' lock closes again.
  const learnAs = useCallback((id: string) => {
    if (settings?.mode !== "adults") ibis.parentLogout();
    setParents(false);
    setKidId(id);
    if (location.hash) location.hash = "overview";
  }, [settings?.mode]);
  const closeParents = useCallback(() => setParents(false), []);
  // The parents' profile always starts with a fresh list of kids.
  const showParents = () => { loadKids(); setParents(true); };
  const openParents = () => { if (settings?.mode === "adults") showParents(); else setDialog("parents-login"); };

  if (kids === null || settings === null) return null; // still loading
  if (settings.dataFolderMissing) return <MissingFolder folder={settings.dataFolder} hasPassword={settings.hasPassword} />;

  let content: React.ReactNode;
  if (parents) {
    content = <ParentsProfile kids={kids} kidId={kidId} onLearnAs={learnAs} onLocked={closeParents} onKidsChanged={loadKids} onSettingsChanged={loadSettings} />;
  } else if (!settings.mode || !kidId) {
    content = <Welcome mode={settings.mode} onDone={loadKids} onSettingsChanged={loadSettings} />;
  } else {
    content = (
      // key={kidId}: when you switch the kid, everything below starts fresh with the other kid's data
      <KidProvider key={kidId} kidId={kidId}>
        <Shell kids={kids} onSwitchKid={setKidId} onEditProfile={() => setDialog("profile")} onParents={openParents} onKidsChanged={loadKids} dialog={dialog} setDialog={setDialog} />
      </KidProvider>
    );
  }
  return (
    <SettingsContext.Provider value={settings}>
      {content}
      {dialog === "parents-login" && <ParentsLogin onClose={() => setDialog(null)} onOpen={() => { setDialog(null); showParents(); }} />}
    </SettingsContext.Provider>
  );
}

type ShellProps = {
  kids: Profile[];
  onSwitchKid: (id: string) => void;
  onEditProfile: () => void;
  onParents: () => void;
  onKidsChanged: () => void;
  dialog: Dialog;
  setDialog: (d: Dialog) => void;
};

function Shell({ kids, onSwitchKid, onEditProfile, onParents, onKidsChanged, dialog, setDialog }: ShellProps) {
  const [page, detail, extra] = useHashRoute();
  const { profile, reload } = useKid();
  const ibisView = useIbis(profile.id, page, reload); // Ibis next to you on every page
  const practising = page === "tutor" && ibisView?.owner === "practice" && ibisView.practice?.status !== "done";
  const pages: Record<string, React.ReactNode> = {
    overview: <Today />,
    plan: <Plan />,
    appointments: <Plan />, // older links: appointments and worksheets are part of the plan now
    subjects: <Subjects subjectId={detail} />,
    practice: <Practice subjectId={detail} stepId={extra} />,
    tutor: <Tutor />,
    material: <Material />,
    worksheets: <Plan />,
  };
  return (
    <IbisContext.Provider value={ibisView}>
    <Layout $panel={!practising}>
      <Sidebar page={page === "tutor" ? "practice" : page} kids={kids} onSwitchKid={onSwitchKid} onEditProfile={onEditProfile} onParents={onParents} />
      <Main>{pages[page] ?? pages.overview}</Main>
      {/* While practising, Ibis talks right next to the task (Tutor.tsx): the chat column steps aside. */}
      {!practising && <IbisPanel page={page} />}
      {dialog === "profile" && <ProfileDialog onClose={() => { setDialog(null); onKidsChanged(); }} />}
    </Layout>
    </IbisContext.Provider>
  );
}
