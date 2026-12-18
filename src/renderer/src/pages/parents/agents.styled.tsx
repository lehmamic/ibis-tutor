import { styled } from 'next-yak';

import { Pill } from '../../components/ui.styled.tsx';
import { AGENTS_SPLIT } from '../../theme/breakpoints.ts';
import { SettingsCard } from './parents.styled.tsx';

export const AgentsCard = styled(SettingsCard)`
  padding: 0;
`;

export const Split = styled.div`
  display: grid;
  grid-template-columns: var(--agent-list-w) minmax(0, 1fr);
  @container (max-width: ${AGENTS_SPLIT}px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const ListPane = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
  padding: var(--space-4);
  border-right: 1px solid var(--line);
  @container (max-width: ${AGENTS_SPLIT}px) {
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }
`;

export const AgentItems = styled.ul`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const AgentItem = styled.li`
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding-right: var(--space-2);
  border-radius: var(--radius-md);
  &:hover {
    background: var(--blue-soft);
  }
  &[data-selected] {
    background: var(--nav-active-bg);
  }
`;

export const AgentButton = styled.button`
  flex: 1;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
  min-height: var(--hit);
  padding: var(--space-2) var(--space-3);
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--ink);
  font: 400 var(--text-sm) / 1.4 var(--font-body);
  text-align: left;
  &:focus-visible {
    position: relative;
    z-index: 1;
    border-radius: var(--radius-md);
  }
  &[aria-current='true'] b {
    color: var(--nav-active-ink);
  }
`;

export const Position = styled.span`
  flex: none;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
`;

export const AgentFacts = styled.span`
  display: flex;
  flex-direction: column;
  gap: var(--space-0-5);
  min-width: 0;
  overflow-wrap: anywhere;
`;

export const AgentName = styled.span`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-2);
  b {
    font: 700 1rem var(--font-display);
  }
  small {
    color: var(--muted);
    font-size: var(--text-xs);
  }
`;

export const DefaultPill = styled(Pill)`
  border: 1px solid color-mix(in srgb, var(--blue) 45%, transparent);
  background: var(--sheet);
`;

export const StateText = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  color: var(--muted);
  &[data-tone='good'] .icon {
    color: var(--good);
  }
  &[data-tone='warn'] .icon {
    color: var(--orange);
  }
`;

export const SwitchHit = styled.span`
  display: grid;
  place-items: center;
  flex: none;
  min-height: var(--hit);
  label {
    display: block;
    padding: var(--space-2) 0;
  }
  input {
    display: block;
  }
`;

export const OrderBar = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-top: var(--space-3);
  border-top: 1px solid var(--line);
  button {
    min-height: var(--hit);
  }
  p {
    padding: 0 var(--space-3);
  }
`;

export const DetailPane = styled.section`
  min-width: 0;
  padding: var(--space-5) var(--space-6);
  container-type: inline-size;
  &[hidden] {
    display: none;
  }
`;

export const DetailHead = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  h3 {
    font: 800 var(--text-lg) var(--font-display);
  }
`;

export const DetailSection = styled.section`
  padding-top: var(--space-5);
  h4 {
    margin: 0;
    color: var(--muted);
    font: 600 var(--text-sm) var(--font-body);
  }
`;
