// Sidebar.tsx – The menu on the left: pages, and the button for the profile.
// The profile menu lists the other kids and the parents' profile (for adults: «Einstellungen»).
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { CalendarDays, ChevronDown, ChevronUp, Icon, ImageUp, Library, Lock, Pencil, PencilLine, Settings, Sun } from "./Icon.tsx";
import type { Profile } from "../../../shared/types.ts";
import { useAdults, useKid } from "../store.tsx";
import { AppIcon, Avatar } from "./Pictures.tsx";
import { Badge, Brand, MeButton, Menu, MenuPicture, NavLink, ProfileArea, Side } from "./Sidebar.styled.tsx";

export const PAGES: [id: string, icon: LucideIcon, label: string][] = [
  ["overview", Sun, "Heute"],
  ["plan", CalendarDays, "Lernplan"],
  ["practice", PencilLine, "Üben"],
  ["material", ImageUp, "Material"],
  ["subjects", Library, "Fächer"],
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
  const [menuOpen, setMenuOpen] = useState(false);
  const waiting = inbox.filter((j) => j.status === "waiting").length;
  const choose = (action: () => void) => () => { setMenuOpen(false); action(); };

  return (
    <Side>
      <Brand><AppIcon size={40} /><b>Ibis Tutor</b></Brand>
      <nav aria-label="Hauptnavigation">
        {PAGES.map(([id, icon, label]) => (
          <NavLink key={id} href={"#" + id} aria-current={page === id ? "page" : undefined}>
            <Icon of={icon} /> {label}
            {id === "material" && waiting > 0 && <Badge>{waiting}</Badge>}
          </NavLink>
        ))}
      </nav>

      {/* One button shows who is learning. Clicking opens the menu to switch to another profile (also the parents') or to edit. */}
      <ProfileArea>
        <MeButton type="button" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          <Avatar profile={profile} size={44} />
          <span style={{ flex: 1 }}><b>{profile.nickname}</b><small>{profile.grade}</small></span>
          <Icon of={menuOpen ? ChevronUp : ChevronDown} size={18} />
        </MeButton>
        {menuOpen && (
          <Menu role="menu">
            {kids.filter((k) => k.id !== profile.id).map((k) => (
              <button key={k.id} type="button" role="menuitem" onClick={choose(() => onSwitchKid(k.id))}>
                <Avatar profile={k} size={28} /> {k.nickname} · {k.grade}
              </button>
            ))}
            <button type="button" role="menuitem" onClick={choose(onParents)}>
              <MenuPicture><Icon of={adults ? Settings : Lock} size={16} /></MenuPicture> {adults ? "Einstellungen" : "Eltern"}
            </button>
            <hr />
            <button type="button" role="menuitem" onClick={choose(onEditProfile)}><Icon of={Pencil} size={18} /> Profil bearbeiten</button>
          </Menu>
        )}
      </ProfileArea>
    </Side>
  );
}
