import type { LucideIcon } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useState } from 'react';

import type { Profile } from '../../../../shared/views/kids.ts';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Icon,
  Inbox,
  Library,
  Lock,
  Settings,
  TrendingUp,
  Users,
} from '../../components/Icon.tsx';
import { AppIcon, Avatar } from '../../components/Pictures.tsx';
import { Badge, Brand, MeButton, Menu, NavLink, ProfileArea, Side } from '../../components/Sidebar.styled.tsx';
import { Muted, Stack } from '../../components/ui.styled.tsx';
import { UpdateNotice } from '../../components/UpdateNotice.tsx';
import { MaterialOverview } from '../../dialogs/MaterialOverview.tsx';
import { useDropdown } from '../../lib/useDropdown.ts';
import { ibis, KidProvider, type ParentsTarget } from '../../store.tsx';
import { ApprovalsTab } from './ApprovalsTab.tsx';
import { useFeedbackDrafts } from './FeedbackDrafts.tsx';
import { KidsTab } from './KidsTab.tsx';
import { AdminLayout, AdminMain, KidChip, KidChips, ParentName, ParentPicture } from './parents.styled.tsx';
import { ProgressTab } from './ProgressTab.tsx';
import { SettingsTab } from './SettingsTab.tsx';
import { SubjectsTab } from './SubjectsTab.tsx';

type Tab = 'kids' | 'approvals' | 'subjects' | 'material' | 'progress' | 'settings';

type Props = {
  kids: Profile[];
  kidId: string | null;
  onLearnAs: (kidId: string) => void;
  onLocked: () => void;
  onKidsChanged: () => Promise<void>;
  onSettingsChanged: () => Promise<void>;
  start?: ParentsTarget | null;
};

export function ParentsProfile({ kids, kidId, onLearnAs, onLocked, onKidsChanged, onSettingsChanged, start }: Props) {
  const [tab, setTab] = useState<Tab>(start?.tab ?? 'kids');
  useEffect(() => {
    if (start) setTab(start.tab);
  }, [start]);
  const [shownKid, setShownKid] = useState(kidId && kids.some((k) => k.id === kidId) ? kidId : (kids[0]?.id ?? null));
  const menu = useDropdown();
  const [waitingJobs, setWaitingJobs] = useState(0);
  const waiting = waitingJobs + useFeedbackDrafts().length;
  const kid = kids.find((k) => k.id === shownKid) ?? kids[0] ?? null;

  const countWaiting = useCallback(async () => {
    const all = await Promise.all(kids.map((k) => ibis.inbox(k.id)));
    setWaitingJobs(all.flat().filter((j) => j.actions.waitsForParents).length);
  }, [kids]);
  useEffect(() => {
    void countWaiting();
    return ibis.onNews(() => void countWaiting());
  }, [countWaiting]);

  useEffect(() => {
    const timer = setInterval(async () => {
      if (await ibis.parentsOpen()) return;
      if (kids[0]) onLearnAs(kids.some((k) => k.id === kidId) ? kidId! : kids[0].id);
      else onLocked();
    }, 30_000);
    return () => clearInterval(timer);
  }, [kids, kidId, onLearnAs, onLocked]);

  const tabs: [Tab, LucideIcon, string][] = [
    ['kids', Users, 'Kinder'],
    ['approvals', Inbox, 'Freigaben'],
    ['subjects', BookOpen, 'Fächer'],
    ['material', Library, 'Material'],
    ['progress', TrendingUp, 'Fortschritt'],
    ['settings', Settings, 'Einstellungen'],
  ];

  const perKid = (content: ReactNode) => (
    <Stack>
      {kids.length > 1 && (
        <KidChips role="tablist" aria-label="Kind wählen">
          {kids.map((k) => (
            <KidChip
              key={k.id}
              type="button"
              role="tab"
              aria-selected={k.id === kid?.id}
              onClick={() => setShownKid(k.id)}
            >
              <Avatar profile={k} size={26} /> {k.nickname}
            </KidChip>
          ))}
        </KidChips>
      )}
      {kid ? (
        <KidProvider key={kid.id} kidId={kid.id}>
          {content}
        </KidProvider>
      ) : (
        <Muted>Noch kein Kind.</Muted>
      )}
    </Stack>
  );

  return (
    <AdminLayout>
      <Side>
        <Brand>
          <AppIcon size={40} />
          <b>Ibis Tutor</b>
        </Brand>
        <nav aria-label="Eltern-Bereich">
          {tabs.map(([id, icon, label]) => (
            <NavLink
              key={id}
              href={'#parents-' + id}
              aria-current={tab === id ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                setTab(id);
              }}
            >
              <Icon of={icon} /> {label}
              {id === 'approvals' && waiting > 0 && <Badge>{waiting}</Badge>}
            </NavLink>
          ))}
        </nav>
        <UpdateNotice />
        <ProfileArea ref={menu.areaRef}>
          <MeButton ref={menu.buttonRef} type="button" {...menu.buttonProps}>
            <ParentPicture>
              <Icon of={Lock} size={22} />
            </ParentPicture>
            <ParentName>
              <b>Eltern</b>
              <small>mit Passwort</small>
            </ParentName>
            <Icon of={menu.open ? ChevronUp : ChevronDown} size={18} />
          </MeButton>
          {menu.open && (
            <Menu id={menu.menuId}>
              {kids.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => {
                    menu.close();
                    onLearnAs(k.id);
                  }}
                >
                  <Avatar profile={k} size={28} /> {k.nickname}
                  {k.grade ? ' · ' + k.grade : ''}
                </button>
              ))}
              {!kids.length && <Muted $small>Lege zuerst ein Kind an.</Muted>}
            </Menu>
          )}
        </ProfileArea>
      </Side>
      <AdminMain>
        {tab === 'kids' && <KidsTab kids={kids} onLearnAs={onLearnAs} onKidsChanged={onKidsChanged} />}
        {tab === 'approvals' && <ApprovalsTab kids={kids} />}
        {tab === 'subjects' &&
          perKid(<SubjectsTab subjectId={start?.tab === 'subjects' ? start.subjectId : undefined} />)}
        {tab === 'material' &&
          perKid(
            <>
              <h1>Material</h1>
              <MaterialOverview />
            </>,
          )}
        {tab === 'progress' && perKid(<ProgressTab />)}
        {tab === 'settings' && <SettingsTab onSettingsChanged={onSettingsChanged} />}
      </AdminMain>
    </AdminLayout>
  );
}
