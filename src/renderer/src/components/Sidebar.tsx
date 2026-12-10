// Sidebar.tsx – The menu on the left: pages, and the button for the profile.
// The profile menu lists the other kids and the parents' profile.
// Adults have no profiles to switch: the menu ends with «Einstellungen», and there is no profile button.
import type { LucideIcon } from 'lucide-react';

import type { Profile } from '../../../shared/views/kids.ts';
import { useDropdown } from '../lib/useDropdown.ts';
import { useAdults, useKid } from '../store.tsx';
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Icon,
  ImageUp,
  Library,
  Lock,
  Pencil,
  PencilLine,
  Settings,
  Sun,
} from './Icon.tsx';
import { AppIcon, Avatar } from './Pictures.tsx';
import { Badge, Brand, MeButton, Menu, MenuPicture, NavLink, ProfileArea, Side } from './Sidebar.styled.tsx';
import { UpdateNotice } from './UpdateNotice.tsx';

export const PAGES: [id: string, icon: LucideIcon, label: string][] = [
  ['overview', Sun, 'Heute'],
  ['plan', CalendarDays, 'Lernplan'],
  ['practice', PencilLine, 'Üben'],
  ['material', ImageUp, 'Material'],
  ['subjects', Library, 'Fächer'],
];

type Props = {
  page: string;
  kids: Profile[];
  onSwitchKid: (id: string) => void;
  onEditProfile: () => void;
  onParents: () => void;
};

export function Sidebar({ page, kids, onSwitchKid, onEditProfile, onParents }: Props) {
  const { profile, inbox } = useKid();
  const adults = useAdults();
  const menu = useDropdown();
  // Kids: what waits for the parents. Adults approve nothing by hand: only what could not be taken over or failed.
  const waiting = inbox.filter((j) =>
    adults ? j.kind !== 'worksheet-check' && (j.status === 'waiting' || j.status === 'failed') : j.status === 'waiting',
  ).length;
  const choose = (action: () => void) => () => {
    menu.close();
    action();
  };

  return (
    <Side>
      <Brand>
        <AppIcon size={40} />
        <b>Ibis Tutor</b>
      </Brand>
      <nav aria-label="Hauptnavigation">
        {PAGES.map(([id, icon, label]) => (
          <NavLink key={id} href={'#' + id} aria-current={page === id ? 'page' : undefined}>
            <Icon of={icon} /> {label}
            {id === 'material' && waiting > 0 && <Badge>{waiting}</Badge>}
          </NavLink>
        ))}
        {adults && (
          <NavLink href="#settings" aria-current={page === 'settings' ? 'page' : undefined}>
            <Icon of={Settings} /> Einstellungen
          </NavLink>
        )}
      </nav>

      <UpdateNotice />

      {/* One button shows who is learning. Clicking opens the menu to switch to another profile (also the parents') or to edit. */}
      {!adults && (
        <ProfileArea ref={menu.areaRef}>
          <MeButton ref={menu.buttonRef} type="button" {...menu.buttonProps}>
            <Avatar profile={profile} size={44} />
            <span style={{ flex: 1 }}>
              <b>{profile.nickname}</b>
              <small>{profile.grade}</small>
            </span>
            <Icon of={menu.open ? ChevronUp : ChevronDown} size={18} />
          </MeButton>
          {menu.open && (
            <Menu id={menu.menuId}>
              {kids
                .filter((k) => k.id !== profile.id)
                .map((k) => (
                  <button key={k.id} type="button" onClick={choose(() => onSwitchKid(k.id))}>
                    <Avatar profile={k} size={28} /> {k.nickname} · {k.grade}
                  </button>
                ))}
              <button type="button" onClick={choose(onParents)}>
                <MenuPicture>
                  <Icon of={Lock} size={16} />
                </MenuPicture>{' '}
                Eltern
              </button>
              <hr />
              <button type="button" onClick={choose(onEditProfile)}>
                <Icon of={Pencil} size={18} /> Profil bearbeiten
              </button>
            </Menu>
          )}
        </ProfileArea>
      )}
    </Side>
  );
}
