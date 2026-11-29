// Sidebar.styled.tsx – How the sidebar looks. (What it does is in Sidebar.tsx.)
import { styled } from "next-yak";

export const Side = styled.aside`
  position: sticky;
  top: 0;
  height: 100vh;
  padding: var(--space-5) 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  border-right: 1.5px solid var(--line);
  background: color-mix(in srgb, var(--sheet) 82%, transparent);
`;

export const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 8px 14px;
  b { font: 800 1.3rem var(--font-display); }
`;

export const NavLink = styled.a`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: var(--radius-md);
  color: var(--ink);
  text-decoration: none;
  font-weight: 500;
  &[aria-current="page"] {
    background: var(--blue);
    color: var(--sheet);
  }
`;

export const Badge = styled.span`
  margin-left: auto;
  background: var(--orange);
  color: #fff;
  border-radius: var(--radius-full);
  font-size: 0.72rem;
  padding: 0 7px;
`;

export const ProfileArea = styled.div`
  margin-top: auto;
  display: flex;
  flex-direction: column-reverse;
  gap: 8px;
`;

export const MeButton = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border-radius: 12px;
  border: 1.5px solid var(--line);
  background: var(--sheet);
  color: var(--ink);
  font: inherit;
  text-align: left;
  width: 100%;
  cursor: pointer;
  b { font: 800 1rem var(--font-display); display: block; }
  small { color: var(--muted); }
`;

export const Menu = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: var(--sheet);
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
    padding: 6px 8px;
    font: 500 0.9rem var(--font-body);
    cursor: pointer;
  }
  button:hover { background: var(--paper); }
  hr { border: 0; border-top: 1px dashed var(--line); margin: 2px 0; }
`;
