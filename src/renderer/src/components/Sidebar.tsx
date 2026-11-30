// Sidebar.tsx – The menu on the left: pages, and the button for the profile.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { CalendarDays, ChevronDown, ChevronUp, Icon, ImageUp, Library, Lock, Pencil, PencilLine, Sun } from "./Icon.tsx";
import type { Profile } from "../../../shared/types.ts";
import { useKid } from "../store.tsx";
import { AppIcon, Avatar } from "./Pictures.tsx";
import { Badge, Brand, MeButton, Menu, NavLink, ProfileArea, Side } from "./Sidebar.styled.tsx";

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
  const [menuOpen, setMenuOpen] = useState(false);
  const waiting = inbox.filter((j) => j.status === "waiting").length;
  const areaRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // Close the menu. If the keyboard focus was in it, give the focus back to the profile button so it is not lost.
  const closeMenu = useCallback(() => {
    const hadFocus = areaRef.current?.contains(document.activeElement) ?? false;
    setMenuOpen(false);
    if (hadFocus) buttonRef.current?.focus();
  }, []);
  const choose = (action: () => void) => () => { closeMenu(); action(); };

  // While the menu is open, it closes on a click somewhere else, when the keyboard focus leaves it, or on Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (!areaRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    // Only focus that leaves the profile area (the button or the menu) counts. Focus that moves elsewhere without starting here does not.
    const onFocusOut = (e: FocusEvent) => {
      const area = areaRef.current;
      const to = e.relatedTarget as Node | null;
      if (area?.contains(e.target as Node) && to && !area.contains(to)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || e.defaultPrevented) return;
      // Only an Escape pressed in the profile area is used up. Elsewhere (a search field, a dialog) it keeps its own meaning too.
      if (areaRef.current?.contains(e.target as Node)) e.preventDefault();
      closeMenu();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen, closeMenu]);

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

      {/* One button shows who is learning. Clicking opens the menu to switch, edit, or go to the parents' area. */}
      <ProfileArea ref={areaRef}>
        <MeButton ref={buttonRef} type="button" aria-expanded={menuOpen} aria-controls={menuOpen ? menuId : undefined} onClick={() => setMenuOpen(!menuOpen)}>
          <Avatar profile={profile} size={44} />
          <span style={{ flex: 1 }}><b>{profile.nickname}</b><small>{profile.grade}</small></span>
          <Icon of={menuOpen ? ChevronUp : ChevronDown} size={18} />
        </MeButton>
        {menuOpen && (
          <Menu id={menuId}>
            {kids.filter((k) => k.id !== profile.id).map((k) => (
              <button key={k.id} type="button" onClick={choose(() => onSwitchKid(k.id))}>
                <Avatar profile={k} size={28} /> {k.nickname} · {k.grade}
              </button>
            ))}
            {kids.length > 1 && <hr />}
            <button type="button" onClick={choose(onEditProfile)}><Icon of={Pencil} size={18} /> Profil bearbeiten</button>
            <button type="button" onClick={choose(onParents)}><Icon of={Lock} size={18} /> Eltern-Bereich</button>
          </Menu>
        )}
      </ProfileArea>
    </Side>
  );
}
