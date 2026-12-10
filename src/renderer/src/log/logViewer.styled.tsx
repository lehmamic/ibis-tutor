import { styled } from 'next-yak';

import type { LogLevelView } from '../../../shared/views/log.ts';
import type { JsonTokenKind } from '../lib/jsonTokens.ts';

export const Frame = styled.div`
  display: grid;
  grid-template-rows: auto auto 1fr;
  height: 100vh;
  background: var(--paper);
`;

export const Bar = styled.header`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  background: var(--sheet);
  border-bottom: 1px solid var(--line);
`;

export const BarRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
`;

export const Grow = styled.div`
  flex: 1;
`;

export const SearchBox = styled.label`
  position: relative;
  flex: 1 1 var(--combo-min-w);
  min-width: var(--combo-min-w);
  > svg {
    position: absolute;
    left: var(--space-2-5);
    top: 50%;
    transform: translateY(-50%);
    color: var(--muted);
    pointer-events: none;
  }
  > input {
    padding: var(--input-pad-small);
    padding-left: calc(var(--space-2-5) * 2 + var(--space-4));
    min-height: var(--control-h-small);
    font-size: var(--text-sm);
  }
`;

export const Toggle = styled.button<{ $level?: LogLevelView }>`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1-5);
  min-height: var(--control-h-small);
  padding: var(--btn-pad-small);
  border-radius: var(--radius-full);
  border: 1px solid var(--line);
  background: var(--sheet);
  color: var(--muted);
  font: 600 var(--text-sm) var(--font-body);
  white-space: nowrap;
  transition:
    border-color var(--dur-fast) var(--ease-out),
    background-color var(--dur-fast) var(--ease-out),
    color var(--dur-fast) var(--ease-out);
  &:hover:not(:disabled) {
    border-color: var(--blue);
    color: var(--ink);
  }
  &[aria-pressed='true'] {
    border-color: ${({ $level }) => ($level ? `var(--log-${$level}-ink)` : 'var(--blue)')};
    background: ${({ $level }) => ($level ? `var(--log-${$level}-bg)` : 'var(--blue-soft)')};
    color: ${({ $level }) => ($level ? `var(--log-${$level}-ink)` : 'var(--blue)')};
  }
`;

export const Status = styled.p`
  font-size: var(--text-xs);
  color: var(--muted);
  white-space: nowrap;
`;

export const GroupBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2-5);
  padding: var(--space-2) var(--space-4);
  background: var(--blue-soft);
  border-bottom: 1px solid var(--line);
  font-size: var(--text-sm);
  color: var(--ink);
  > b {
    font-family: var(--font-mono);
    overflow-wrap: anywhere;
  }
`;

export const Scroller = styled.div`
  overflow: auto;
  min-height: 0;
  contain: strict;
  font-size: var(--text-sm);
`;

export const Sizer = styled.div`
  position: relative;
  width: 100%;
`;

export const RowBox = styled.div<{ $selected: boolean }>`
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  border-bottom: 1px solid var(--line);
  background: ${({ $selected }) => ($selected ? 'var(--log-selected-bg)' : 'var(--sheet)')};
`;

export const RowHead = styled.div`
  display: grid;
  grid-template-columns: var(--log-row-columns);
  align-items: center;
  gap: var(--space-2);
  height: var(--log-row-h);
  padding-right: var(--space-3);
  cursor: default;
  user-select: none;
  &:hover {
    background: color-mix(in srgb, var(--blue-soft) 55%, transparent);
  }
  &:focus-visible {
    border-radius: 0;
    box-shadow: var(--log-focus);
  }
`;

export const Expander = styled.button`
  display: grid;
  place-items: center;
  height: var(--log-row-h);
  border: 0;
  background: transparent;
  color: var(--muted);
  svg {
    transition: transform var(--dur-fast) var(--ease-out);
  }
  &[aria-expanded='true'] svg {
    transform: rotate(90deg);
  }
  &:hover {
    color: var(--ink);
  }
`;

export const Time = styled.span`
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--muted);
  white-space: nowrap;
`;

export const Level = styled.span<{ $level: LogLevelView }>`
  justify-self: start;
  padding: var(--space-0-5) var(--space-2);
  border-radius: var(--radius-full);
  font: 600 var(--text-xs) var(--font-mono);
  text-transform: uppercase;
  color: ${({ $level }) => `var(--log-${$level}-ink)`};
  background: ${({ $level }) => `var(--log-${$level}-bg)`};
`;

export const Area = styled.span`
  justify-self: start;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: var(--space-0-5) var(--space-2);
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  font-size: var(--text-xs);
  color: var(--muted);
  white-space: nowrap;
`;

export const Event = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-mono);
  color: var(--ink);
  > small {
    margin-left: var(--space-2);
    font-family: var(--font-body);
    color: var(--muted);
  }
`;

export const GroupChip = styled.button`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  max-width: var(--log-time-w);
  padding: var(--space-0-5) var(--space-2);
  border-radius: var(--radius-full);
  border: 1px solid var(--line);
  background: var(--sheet-raised);
  color: var(--muted);
  font: 500 var(--text-xs) var(--font-mono);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  &:hover {
    border-color: var(--blue);
    color: var(--blue);
  }
`;

export const Duration = styled.span`
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--muted);
  text-align: right;
  white-space: nowrap;
`;

export const Detail = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-4) var(--space-3) calc(var(--control-h-small) + var(--space-2));
  user-select: text;
`;

export const DetailTitle = styled.p`
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--muted);
`;

export const Code = styled.pre`
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--sheet-raised);
  border: 1px solid var(--line);
  font: 400 var(--text-xs) / 1.6 var(--font-mono);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

export const Token = styled.span<{ $kind: JsonTokenKind }>`
  color: ${({ $kind }) =>
    $kind === 'key'
      ? 'var(--json-key)'
      : $kind === 'string'
        ? 'var(--json-string)'
        : $kind === 'number'
          ? 'var(--json-number)'
          : $kind === 'literal'
            ? 'var(--json-literal)'
            : 'var(--json-punct)'};
`;

export const Mark = styled.mark`
  background: var(--log-mark-bg);
  color: var(--log-mark-ink);
  border-radius: var(--space-0-5);
  box-shadow: 0 0 0 1px var(--orange);
`;

export const More = styled.div`
  display: grid;
  place-items: center;
  height: var(--log-row-h);
  color: var(--muted);
  font-size: var(--text-xs);
`;

export const Empty = styled.div`
  display: grid;
  place-items: center;
  gap: var(--space-2);
  padding: var(--space-7) var(--space-4);
  color: var(--muted);
  text-align: center;
`;

export const ContextPanel = styled.div`
  position: fixed;
  z-index: 10;
  min-width: var(--menu-min);
  padding: var(--popover-pad);
  border: var(--popover-border);
  border-radius: var(--popover-radius);
  background: var(--popover-bg);
  box-shadow: var(--popover-shadow);
`;

export const ContextEntry = styled.button`
  display: flex;
  align-items: center;
  gap: var(--space-2-5);
  width: 100%;
  padding: var(--option-pad);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink);
  font: 500 var(--text-sm) var(--font-body);
  text-align: left;
  white-space: nowrap;
  svg {
    color: var(--muted);
  }
  &:hover,
  &:focus-visible {
    background: var(--blue-soft);
    box-shadow: none;
  }
`;
