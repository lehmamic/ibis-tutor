import { styled } from 'next-yak';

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
  align-items: center;
  gap: var(--space-2-5);
  font-size: var(--text-sm);
`;

export const Thumb = styled.span`
  width: var(--space-7);
  height: var(--space-7);
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  background: var(--paper);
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
