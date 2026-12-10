// ParentsProfile.tsx – The parents' profile: a profile of its own with tabs, chosen like a kid.
//
// Only for kids (mode "kids"): it opens only with the parents' password, and it locks itself again after
// 15 minutes without a parents' action. Adults find the settings in their own menu (App.tsx).
//
//   Kinder        add, edit, delete kids · start learning as a kid
//   Freigaben     what Claude made, waiting for approval (all kids)
//   Material      all material of one kid, by subject and topic
//   Fortschritt   stars, goals, plan and the last practice sessions of one kid
//   Einstellungen for kids or adults, Claude model, data folder, password
import type { LucideIcon } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useState } from 'react';

import type { Profile } from '../../../../shared/views/kids.ts';
import {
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
import { ibis, KidProvider } from '../../store.tsx';
import { ApprovalsTab } from './ApprovalsTab.tsx';
import { KidsTab } from './KidsTab.tsx';
import { AdminLayout, AdminMain, KidChip, KidChips, ParentName, ParentPicture } from './parents.styled.tsx';
import { ProgressTab } from './ProgressTab.tsx';
import { SettingsTab } from './SettingsTab.tsx';

type Tab = 'kids' | 'approvals' | 'material' | 'progress' | 'settings';

type Props = {
  kids: Profile[];
  kidId: string | null; // the kid chosen last (the per-kid tabs start with it)
  onLearnAs: (kidId: string) => void; // leave the parents' profile and learn as this kid
  onLocked: () => void; // the lock closed (no kid to switch to): leave the parents' profile
  onKidsChanged: () => Promise<void>;
  onSettingsChanged: () => Promise<void>;
};

export function ParentsProfile({ kids, kidId, onLearnAs, onLocked, onKidsChanged, onSettingsChanged }: Props) {
  const [tab, setTab] = useState<Tab>('kids');
  const [shownKid, setShownKid] = useState(kidId && kids.some((k) => k.id === kidId) ? kidId : (kids[0]?.id ?? null));
  const menu = useDropdown();
  const [waiting, setWaiting] = useState(0);
  const kid = kids.find((k) => k.id === shownKid) ?? kids[0] ?? null;

  // How many results wait for approval, over all kids (the number next to «Freigaben»).
  const countWaiting = useCallback(async () => {
    const all = await Promise.all(kids.map((k) => ibis.inbox(k.id)));
    setWaiting(all.flat().filter((j) => j.status === 'waiting' && j.kind !== 'worksheet-check').length);
  }, [kids]);
  useEffect(() => {
    void countWaiting();
    return ibis.onNews(() => void countWaiting());
  }, [countWaiting]);

  // The lock closes after 15 minutes without a parents' action: then the parents' profile closes, too.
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
    ['material', Library, 'Material'],
    ['progress', TrendingUp, 'Fortschritt'],
    ['settings', Settings, 'Einstellungen'],
  ];

  // Tabs about one kid: a row to choose the kid, then the tab with that kid's data.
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
