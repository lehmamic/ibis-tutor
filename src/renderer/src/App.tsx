// App.tsx – The frame of the whole app: sidebar on the left, the current page on the right.
//
// The first time, there are no kids yet. Then the parents set a password and add the first kid (Welcome).
import { useCallback, useEffect, useState } from "react";
import { styled } from "next-yak";
import type { Profile } from "../../shared/types.ts";
import { IbisContext, KidProvider, ibis, useHashRoute, useIbis, useKid } from "./store.tsx";
import { Sidebar } from "./components/Sidebar.tsx";
import { IbisPanel } from "./components/IbisPanel.tsx";
import { ProfileDialog } from "./dialogs/ProfileDialog.tsx";
import { ParentsDialog } from "./dialogs/ParentsDialog.tsx";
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

export function App() {
  const [kids, setKids] = useState<Profile[] | null>(null);
  const [kidId, setKidId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"profile" | "parents" | null>(null);

  const loadKids = useCallback(async () => {
    const list = await ibis.listKids();
    setKids(list);
    setKidId((current) => {
      const wanted = current || localStorage.getItem(LAST_KID);
      return list.find((k) => k.id === wanted)?.id || list[0]?.id || null;
    });
  }, []);
  useEffect(() => { loadKids(); }, [loadKids]);
  useEffect(() => { if (kidId) localStorage.setItem(LAST_KID, kidId); }, [kidId]);

  if (kids === null) return null; // still loading
  if (!kidId) return <Welcome onDone={loadKids} />;

  return (
    // key={kidId}: when you switch the kid, everything below starts fresh with the other kid's data
    <KidProvider key={kidId} kidId={kidId}>
      <Shell
        kids={kids}
        onSwitchKid={setKidId}
        dialog={dialog}
        setDialog={setDialog}
        onKidsChanged={loadKids}
      />
    </KidProvider>
  );
}

type ShellProps = {
  kids: Profile[];
  onSwitchKid: (id: string) => void;
  dialog: "profile" | "parents" | null;
  setDialog: (d: "profile" | "parents" | null) => void;
  onKidsChanged: () => void;
};

function Shell({ kids, onSwitchKid, dialog, setDialog, onKidsChanged }: ShellProps) {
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
      <Sidebar page={page === "tutor" ? "practice" : page} kids={kids} onSwitchKid={onSwitchKid} onEditProfile={() => setDialog("profile")} onParents={() => setDialog("parents")} />
      <Main>{pages[page] ?? pages.overview}</Main>
      {/* While practising, Ibis talks right next to the task (Tutor.tsx): the chat column steps aside. */}
      {!practising && <IbisPanel page={page} />}
      {dialog === "profile" && <ProfileDialog onClose={() => { setDialog(null); onKidsChanged(); }} />}
      {dialog === "parents" && <ParentsDialog kids={kids} onSwitchKid={onSwitchKid} onClose={() => { setDialog(null); onKidsChanged(); }} />}
    </Layout>
    </IbisContext.Provider>
  );
}
