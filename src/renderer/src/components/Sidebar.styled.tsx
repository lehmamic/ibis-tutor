// Sidebar.styled.tsx – How the sidebar looks. (What it does is in Sidebar.tsx.)
import { styled } from 'next-yak';

export const Side = styled.aside`
  position: sticky;
  top: 0;
  height: 100vh;
  padding: var(--space-5) var(--space-3-5);
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
  border-right: 1px solid var(--line);
  background: var(--panel-bg);
  backdrop-filter: var(--panel-blur);
`;

export const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-2-5);
  padding: 0 8px var(--space-3-5);
  b {
    font: 800 var(--text-xl) var(--font-display);
  }
`;

export const NavLink = styled.a`
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: var(--hit);
  padding: 0 var(--space-3-5);
  border-radius: var(--radius-md);
  color: var(--muted);
  text-decoration: none;
  font-weight: 600;
  transition:
    background-color var(--dur) var(--ease-out),
    color var(--dur) var(--ease-out);
  &:hover {
    background: var(--blue-soft);
    color: var(--ink);
  }
  &[aria-current='page'] {
    background: var(--nav-active-bg);
    color: var(--nav-active-ink);
  }
  /* the active page has a small accent bar on the left */
  &[aria-current='page']::before {
    content: '';
    position: absolute;
    left: 0;
    top: var(--space-2-5);
    bottom: var(--space-2-5);
    width: var(--accent-bar);
    border-radius: var(--radius-full);
    background: var(--gradient);
  }
`;

export const Badge = styled.span`
  margin-left: auto;
  background: var(--orange);
  color: var(--on-blue);
  border-radius: var(--radius-full);
  font-size: var(--text-xs);
  font-weight: 700;
  padding: 1px 8px;
`;

export const ProfileArea = styled.div`
  margin-top: auto;
  section + & {
    margin-top: 0;
  } /* right below the update notice, which already sits at the bottom */
  display: flex;
  flex-direction: column-reverse;
  gap: 8px;
`;

export const MeButton = styled.button`
  display: flex;
  align-items: center;
  gap: var(--space-2-5);
  padding: 8px;
  border-radius: var(--radius-lg);
  border: var(--card-border);
  background: var(--sheet);
  box-shadow: var(--shadow-1);
  color: var(--ink);
  font: inherit;
  text-align: left;
  width: 100%;
  cursor: pointer;
  b {
    font: 800 1rem var(--font-display);
    display: block;
  }
  small {
    color: var(--muted);
  }
`;

// An icon in a round picture as big as the kids' pictures in the menu, so the names line up.
export const MenuPicture = styled.span`
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--blue-soft);
  color: var(--blue);
`;

export const Menu = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--space-1-5);
  border: var(--card-border);
  border-radius: var(--radius-lg);
  background: var(--sheet);
  box-shadow: var(--shadow-2);
  button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    text-align: left;
    white-space: nowrap;
    background: transparent;
    color: var(--ink);
    border: 0;
    border-radius: var(--radius-sm);
    padding: 8px var(--space-2-5);
    font: 500 var(--text-sm) var(--font-body);
    cursor: pointer;
  }
  button:hover {
    background: var(--blue-soft);
  }
  hr {
    border: 0;
    border-top: 1px dashed var(--line);
    margin: 2px 0;
  }
`;
