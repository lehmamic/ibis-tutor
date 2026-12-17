import { styled } from 'next-yak';

import { turn } from './InboxCard.styled.tsx';

export const Files = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-2-5) var(--space-3);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: var(--inbox-foot-bg);
`;

export const FilesHead = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--control-h-small);
  font-size: var(--text-sm);
  color: var(--muted);
  > span {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
    flex: 1;
    min-width: 0;
  }
  b {
    color: var(--ink);
    font-weight: 600;
  }
`;

export const FilesBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
`;

export const FilesToggle = styled.button`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: var(--control-h-small);
  padding: 0 var(--space-2);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color var(--dur-fast) var(--ease-out),
    color var(--dur-fast) var(--ease-out);
  svg {
    transition: transform var(--dur-fast) var(--ease-out);
  }
  &:hover {
    background: var(--blue-soft);
    color: var(--ink);
  }
  &[aria-expanded='true'] svg {
    transform: rotate(180deg);
  }
`;

export const FileGrid = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--file-tile-min), 1fr));
  gap: var(--space-2);
`;

export const FileTile = styled.li`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  font-size: var(--text-xs);
  > b {
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  > small {
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export const TileThumb = styled.span`
  display: grid;
  place-items: center;
  aspect-ratio: var(--file-tile-ratio);
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  background: var(--sheet);
  overflow: hidden;
  color: var(--muted);
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

export const StateMark = styled.span`
  position: absolute;
  top: var(--space-1);
  right: var(--space-1);
  display: grid;
  place-items: center;
  width: var(--file-mark-size);
  height: var(--file-mark-size);
  border-radius: var(--radius-full);
  background: var(--sheet);
  box-shadow: var(--shadow-1);
  &[data-state='read'] {
    color: var(--good);
  }
  &[data-state='reading'] {
    color: var(--orange);
  }
  &[data-state='waiting'] {
    color: var(--muted);
  }
  &[data-state='problem'] {
    color: var(--bad);
  }
  .spin {
    animation: ${turn} var(--inbox-spin) linear infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: none;
    }
  }
`;

export const FileList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
`;

export const FileRow = styled.li`
  display: grid;
  grid-template-columns: var(--space-7) minmax(0, 1fr) auto;
  align-items: start;
  gap: var(--space-2-5);
  font-size: var(--text-sm);
`;

export const Thumb = styled.span`
  width: var(--space-7);
  height: var(--space-7);
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  background: var(--sheet);
  display: grid;
  place-items: center;
  overflow: hidden;
  color: var(--muted);
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

export const FileName = styled.span`
  display: flex;
  flex-direction: column;
  gap: var(--space-0-5);
  min-width: 0;
  b {
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    color: var(--muted);
  }
`;

export const HiddenInput = styled.input`
  display: none;
`;
