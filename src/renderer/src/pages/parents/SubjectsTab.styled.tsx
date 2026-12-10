import { styled } from 'next-yak';

import { SETTING_ROW } from '../../theme/breakpoints.ts';

export const MissionColumns = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  gap: var(--space-5);
  align-items: start;
  container-type: inline-size;
  @container (max-width: ${SETTING_ROW}px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const FrameBox = styled.aside`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
  background: var(--sheet-raised);
  border: 1px solid var(--line);
  font-size: var(--text-sm);
  h3 {
    margin: 0;
    font: 700 1rem var(--font-display);
  }
`;

export const Entry = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--space-2) var(--space-3);
  align-items: start;
  padding: var(--space-3) 0;
  & + & {
    border-top: 1px solid var(--line);
  }
  b {
    font: 700 1rem var(--font-display);
  }
  p {
    margin: var(--space-1) 0 0;
    overflow-wrap: anywhere;
  }
`;

export const EntryHead = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1-5) var(--space-2);
`;

export const EntryForm = styled.form`
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  gap: var(--space-2-5);
`;

export const Detail = styled.div`
  margin-top: var(--space-1);
  overflow-wrap: anywhere;
  color: var(--muted);
  font-size: var(--text-sm);
  b {
    font: 600 var(--text-sm) var(--font-body);
    color: var(--ink);
  }
`;

export const TopicBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3) 0;
  & + & {
    border-top: 1px solid var(--line);
  }
  h3 {
    margin: 0;
    font: 700 1.05rem var(--font-display);
  }
  ul {
    margin: 0;
    padding-left: var(--space-5);
  }
`;
