import { useVirtualizer } from '@tanstack/react-virtual';
import { type KeyboardEvent, type MouseEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { LogEntryView } from '../../../shared/views/log.ts';
import { ChevronRight, Icon, Layers } from '../components/Icon.tsx';
import { durationText, timeText } from '../lib/logView.ts';
import { LogDetail } from './LogDetail.tsx';
import {
  Area,
  Duration,
  Event,
  Expander,
  GroupChip,
  Level,
  More,
  RowBox,
  RowHead,
  Scroller,
  Sizer,
  Time,
} from './logViewer.styled.tsx';
import { Marked } from './Marked.tsx';

const LOAD_AHEAD = 20;
const OVERSCAN = 12;

export type PickHow = { toggle: boolean; range: boolean };

type Props = {
  entries: LogEntryView[];
  hasMore: boolean;
  search: string;
  expanded: Set<string>;
  selected: Set<string>;
  onExpand: (key: string) => void;
  onPick: (key: string, how: PickHow) => void;
  onContext: (entry: LogEntryView, at: { x: number; y: number }) => void;
  onGroup: (id: string) => void;
  onNearEnd: () => void;
};

const rowHeight = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--log-row-h')) || 0;

export function LogList({
  entries,
  hasMore,
  search,
  expanded,
  selected,
  onExpand,
  onPick,
  onContext,
  onGroup,
  onNearEnd,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [row] = useState(rowHeight);
  const virtual = useVirtualizer({
    count: entries.length + (hasMore ? 1 : 0),
    getScrollElement: () => scroller.current,
    estimateSize: () => row,
    overscan: OVERSCAN,
    getItemKey: (i) => entries[i]?.key ?? 'more',
  });
  const items = virtual.getVirtualItems();
  const lastShown = items.at(-1)?.index ?? 0;

  useEffect(() => {
    if (hasMore && lastShown >= entries.length - LOAD_AHEAD) onNearEnd();
  }, [hasMore, lastShown, entries.length, onNearEnd]);

  const newestShown = useRef<string | undefined>(undefined);
  // Why: new entries arrive at the top while reading live; whoever scrolled down keeps the row they were looking at.
  useLayoutEffect(() => {
    const before = newestShown.current;
    newestShown.current = entries[0]?.key;
    const el = scroller.current;
    if (!before || !el || el.scrollTop === 0) return;
    const added = entries.findIndex((entry) => entry.key === before);
    if (added > 0) virtual.scrollToOffset(el.scrollTop + added * row);
  }, [entries, row, virtual]);

  const focusRow = (index: number) => {
    if (index < 0 || index >= entries.length) return;
    virtual.scrollToIndex(index);
    requestAnimationFrame(() => scroller.current?.querySelector<HTMLElement>(`[data-row="${index}"]`)?.focus());
  };

  const keys = (e: KeyboardEvent, index: number, entry: LogEntryView) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = index + (e.key === 'ArrowDown' ? 1 : -1);
      focusRow(next);
      if (e.shiftKey && entries[next]) onPick(entries[next].key, { toggle: false, range: true });
    } else if (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      if (e.key === 'Enter' || expanded.has(entry.key) === (e.key === 'ArrowLeft')) onExpand(entry.key);
    } else if (e.key === ' ') {
      e.preventDefault();
      onPick(entry.key, { toggle: true, range: false });
    } else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      e.preventDefault();
      const box = e.currentTarget.getBoundingClientRect();
      onContext(entry, { x: box.left + box.width / 3, y: box.bottom });
    }
  };

  const pick = (e: MouseEvent, key: string) => onPick(key, { toggle: e.metaKey || e.ctrlKey, range: e.shiftKey });

  return (
    <Scroller ref={scroller}>
      <Sizer role="listbox" aria-label="Protokoll" aria-multiselectable style={{ height: virtual.getTotalSize() }}>
        {items.map((item) => {
          const entry = entries[item.index];
          if (!entry)
            return (
              <RowBox
                key={item.key}
                data-index={item.index}
                ref={virtual.measureElement}
                $selected={false}
                style={{ transform: `translateY(${item.start}px)` }}
              >
                <More>Ältere Einträge werden geladen …</More>
              </RowBox>
            );
          const open = expanded.has(entry.key);
          return (
            <RowBox
              key={item.key}
              data-index={item.index}
              ref={virtual.measureElement}
              role="option"
              aria-selected={selected.has(entry.key)}
              $selected={selected.has(entry.key)}
              style={{ transform: `translateY(${item.start}px)` }}
            >
              <RowHead
                tabIndex={0}
                data-row={item.index}
                onClick={(e) => pick(e, entry.key)}
                onDoubleClick={() => onExpand(entry.key)}
                onKeyDown={(e) => keys(e, item.index, entry)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (!selected.has(entry.key)) onPick(entry.key, { toggle: false, range: false });
                  onContext(entry, { x: e.clientX, y: e.clientY });
                }}
              >
                <Expander
                  type="button"
                  tabIndex={-1}
                  aria-expanded={open}
                  aria-label={open ? 'Details zuklappen' : 'Details zeigen'}
                  onClick={(e) => {
                    e.stopPropagation();
                    onExpand(entry.key);
                  }}
                >
                  <Icon of={ChevronRight} size={16} />
                </Expander>
                <Time title={entry.t}>{timeText(entry.t)}</Time>
                <Level $level={entry.level}>{entry.level}</Level>
                <Area>
                  <Marked text={entry.area} search={search} />
                </Area>
                <Event title={entry.event}>
                  <Marked text={entry.event} search={search} />
                  {entry.error && (
                    <small>
                      <Marked text={entry.error.message} search={search} />
                    </small>
                  )}
                </Event>
                {entry.group ? (
                  <GroupChip
                    type="button"
                    tabIndex={-1}
                    title={`Gruppe ${entry.group} anzeigen`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onGroup(entry.group!);
                    }}
                  >
                    <Icon of={Layers} size={12} />
                    {entry.group}
                  </GroupChip>
                ) : (
                  <span />
                )}
                <Duration>{entry.durationMs !== undefined ? durationText(entry.durationMs) : ''}</Duration>
              </RowHead>
              {open && <LogDetail entry={entry} search={search} />}
            </RowBox>
          );
        })}
      </Sizer>
    </Scroller>
  );
}
