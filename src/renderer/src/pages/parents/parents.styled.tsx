// parents.styled.tsx – How the parents' profile looks. (What it does is in ParentsProfile.tsx and the tabs.)
import { styled } from 'next-yak';

import { SETTING_ROW } from '../../theme/breakpoints.ts';

// menu · page (no Ibis column: Ibis talks with the kids, not in the parents' profile)
export const AdminLayout = styled.div`
  display: grid;
  grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  min-height: 100vh;
`;

export const AdminMain = styled.main`
  padding: var(--space-5) var(--page-pad-x) var(--space-8);
  max-width: var(--content-max);
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
`;

// The picture of the parents' profile: an icon in a round badge (no photo, no emoji).
export const ParentPicture = styled.span`
  display: inline-grid;
  place-items: center;
  flex: none;
  width: var(--hit);
  height: var(--hit);
  border-radius: 50%;
  background: var(--gradient);
  color: var(--on-blue);
`;

// Name and hint next to the picture of the parents' profile (fills the button)
export const ParentName = styled.span`
  flex: 1;
`;

// Choose the kid for the tabs about one kid (Material, Fortschritt).
export const KidChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
`;

export const KidChip = styled.button`
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-3) var(--space-1) var(--space-1);
  border-radius: var(--radius-full);
  border: var(--card-border);
  background: var(--sheet);
  color: var(--ink);
  font: 600 var(--text-sm) var(--font-body);
  cursor: pointer;
  &:hover {
    background: var(--blue-soft);
  }
  &[aria-selected='true'] {
    background: var(--nav-active-bg);
    color: var(--nav-active-ink);
    border-color: var(--blue);
  }
`;

// One kid in the list of the tab «Kinder»
export const KidCard = styled.div`
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: var(--space-3);
  align-items: center;
  padding: var(--space-3) 0;
  & + & {
    border-top: 1px solid var(--line);
  }
  b {
    font: 800 1.05rem var(--font-display);
  }
`;

// A choice that is a whole card (for kids / for adults, the Claude model)
export const ChoiceCard = styled.label`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-1) var(--space-3);
  align-items: start;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
  border: var(--card-border);
  background: var(--sheet-raised);
  cursor: pointer;
  input {
    margin-top: var(--space-1);
    accent-color: var(--blue);
    width: auto;
  }
  b {
    font: 700 1rem var(--font-display);
  }
  small {
    grid-column: 2;
    color: var(--muted);
    font-size: var(--text-sm);
  }
  &:has(input:checked) {
    border-color: var(--blue);
    background: var(--blue-soft);
  }
  &:has(input:disabled) {
    cursor: default;
    opacity: 0.7;
  }
`;

export const FolderPath = styled.code`
  display: block;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--input-bg);
  border: 1px solid var(--line);
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
`;

// An on/off switch: <Switch><input type="checkbox" role="switch" /><span><b>…</b><small>…</small></span></Switch>
export const Switch = styled.label`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-3);
  align-items: start;
  cursor: pointer;
  input {
    appearance: none;
    position: relative;
    width: 44px;
    height: 26px;
    margin: 0;
    border-radius: var(--radius-full);
    background: var(--line);
    border: var(--input-border);
    cursor: pointer;
    transition: background-color var(--dur) var(--ease-out);
  }
  input::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--sheet);
    box-shadow: var(--shadow-1);
    transition: transform var(--dur) var(--ease-out);
  }
  input:checked {
    background: var(--blue);
    border-color: var(--blue);
  }
  input:checked::after {
    transform: translateX(18px);
  }
  input:focus-visible {
    box-shadow: var(--ring);
  }
  input:disabled {
    opacity: 0.6;
    cursor: default;
  }
  b {
    display: block;
    font: 700 1rem var(--font-display);
  }
  small {
    color: var(--muted);
    font-size: var(--text-sm);
  }
`;

// ---------- The settings page (like a settings window: groups of rows) ----------
//   <SettingsGroup>
//     <GroupHead><h2>Updates</h2><p>What the group is about</p></GroupHead>
//     <SettingsCard>
//       <SettingRow><RowLabel><b>Name</b><small>Hint</small></RowLabel><RowControl>…</RowControl><RowDetail>…</RowDetail></SettingRow>
//     </SettingsCard>
//   </SettingsGroup>
export const SettingsPage = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  max-width: var(--settings-max);
  width: 100%;
`;

export const SettingsGroup = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
`;

// Title and a short line about the group, side by side (the line wraps below on narrow pages)
export const GroupHead = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-3);
  padding: 0 var(--space-1);
  h2 {
    margin: 0;
    font: 800 var(--text-xl) var(--font-display);
  }
  p {
    margin: 0;
    color: var(--muted);
    font-size: var(--text-sm);
  }
`;

export const SettingsCard = styled.div`
  background: var(--sheet);
  border: var(--card-border);
  border-radius: var(--card-radius);
  box-shadow: var(--card-shadow);
  padding: 0 var(--space-6);
  container-type: inline-size;
`;

// One setting: name and hint on the left, the control on the right. Narrow: the control goes below.
export const SettingRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr);
  gap: var(--space-2) var(--space-6);
  align-items: center;
  padding: var(--space-4) 0;
  & + & {
    border-top: 1px solid var(--line);
  }
  @container (max-width: ${SETTING_ROW}px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const RowLabel = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-0-5);
  min-width: 0;
  b {
    font: 700 1rem var(--font-display);
  }
  small {
    color: var(--muted);
    font-size: var(--text-sm);
    line-height: 1.45;
  }
`;

// The control side. An element with $end sits at the right end (e.g. «Nach Updates suchen»).
export const RowControl = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2-5) var(--space-3);
  min-width: 0;
  > [data-end] {
    margin-left: auto;
  }
`;

// A value that is only shown (version, last check)
export const RowValue = styled.span`
  font-weight: 500;
  overflow-wrap: anywhere;
`;

// What opens below a row over its whole width: a form, a question, a note
export const RowDetail = styled.div`
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  gap: var(--space-2-5);
  min-width: 0;
`;

// Choose one of a few: Kinder | Erwachsene, System | Hell | Dunkel (role="radiogroup" with role="radio" buttons)
export const Segmented = styled.div`
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  padding: var(--space-1);
  border-radius: var(--radius-full);
  background: var(--paper);
  border: 1px solid var(--line);
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-1-5);
    min-height: var(--control-h);
    padding: 0 var(--space-4);
    border: 0;
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--muted);
    font: 600 var(--text-sm) var(--font-body);
    cursor: pointer;
    transition:
      background-color var(--dur) var(--ease-out),
      color var(--dur) var(--ease-out);
  }
  button:hover:not(:disabled) {
    color: var(--ink);
  }
  button:focus-visible {
    box-shadow: var(--ring);
    outline: none;
  }
  button[aria-checked='true'] {
    background: var(--sheet);
    color: var(--blue);
    box-shadow: var(--shadow-1);
  }
  button:disabled {
    cursor: default;
    opacity: 0.5;
  }
`;

// The data folder in its settings row: a line of its own above the button
export const RowFolderPath = styled(FolderPath)`
  flex: 1 1 100%;
`;
