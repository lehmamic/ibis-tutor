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
  border-right: 1px solid var(--line);
  background: var(--panel-bg);
  backdrop-filter: var(--panel-blur);
`;

export const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 8px 14px;
  b { font: 800 1.3rem var(--font-display); }
`;

export const NavLink = styled.a`
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: var(--hit);
  padding: 0 14px;
  border-radius: var(--radius-md);
  color: var(--muted);
  text-decoration: none;
  font-weight: 600;
  transition: background-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out);
  &:hover { background: var(--blue-soft); color: var(--ink); }
  &[aria-current="page"] {
    background: var(--nav-active-bg);
    color: var(--nav-active-ink);
  }
  /* the active page has a small accent bar on the left */
  &[aria-current="page"]::before {
    content: "";
    position: absolute;
    left: 0;
    top: 10px;
    bottom: 10px;
    width: 4px;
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
  display: flex;
  flex-direction: column-reverse;
  gap: 8px;
`;

export const MeButton = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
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
  b { font: 800 1rem var(--font-display); display: block; }
  small { color: var(--muted); }
`;

export const Menu = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px;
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
    padding: 8px 10px;
    font: 500 0.9rem var(--font-body);
    cursor: pointer;
  }
  button:hover { background: var(--blue-soft); }
  hr { border: 0; border-top: 1px dashed var(--line); margin: 2px 0; }
`;
