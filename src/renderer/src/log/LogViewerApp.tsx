import { useCallback, useEffect, useMemo, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { LogEntryView, LogFilter } from '../../../shared/views/log.ts';
import { FeedbackHost, useOpenFeedback } from '../components/FeedbackHost.tsx';
import { Bug, Copy, Icon, Layers, ScrollText, X } from '../components/Icon.tsx';
import { Button, ErrorText } from '../components/ui.styled.tsx';
import { ParentsLogin } from '../dialogs/ParentsLogin.tsx';
import {
  asJsonLines,
  durationText,
  NO_SELECTION,
  PROBLEM_LEVELS,
  reportTitle,
  select,
  type Selection,
} from '../lib/logView.ts';
import { ibis } from '../store.tsx';
import { type ContextItem, LogContextMenu } from './LogContextMenu.tsx';
import { LogList, type PickHow } from './LogList.tsx';
import { LogToolbar, type ToolbarState } from './LogToolbar.tsx';
import { Empty, Frame, GroupBar } from './logViewer.styled.tsx';
import { useLogPages } from './useLogPages.ts';

const MAX_REPORTED = 500;
const COPIED_SHOWN_MS = 2000;
const SEARCH_PAUSE_MS = 250;

function useSettled(value: string, ms: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

export function LogViewerApp() {
  return (
    <FeedbackHost page={() => 'log'} direct onSettings={() => {}}>
      <LogViewer />
    </FeedbackHost>
  );
}

type ContextMenuAt = { entry: LogEntryView; x: number; y: number };

const START: ToolbarState = { text: '', levels: [], areas: [], range: 'all', live: false };

function LogViewer() {
  const [tools, setTools] = useState<ToolbarState>(START);
  const [group, setGroup] = useState<string | undefined>(undefined);
  const [selection, setSelection] = useState<Selection>(NO_SELECTION);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [menu, setMenu] = useState<ContextMenuAt | null>(null);
  const [copied, setCopied] = useState(false);
  const openFeedback = useOpenFeedback();
  const search = useSettled(tools.text.trim(), SEARCH_PAUSE_MS);

  const filter = useMemo<LogFilter>(
    () => ({
      levels: tools.levels.length ? tools.levels : undefined,
      areas: tools.areas.length ? tools.areas : undefined,
      text: search || undefined,
      group,
    }),
    [tools.levels, tools.areas, search, group],
  );
  const { pages, reload, loadMore } = useLogPages(filter, tools.range, tools.live);
  const { entries } = pages;
  const locked = pages.status === 'locked';

  useEffect(() => {
    if (!locked) return;
    setSelection(NO_SELECTION);
    setExpanded(new Set());
    setMenu(null);
  }, [locked]);

  const chosen = useMemo(() => {
    const keys = new Set(selection.keys);
    return entries.filter((entry) => keys.has(entry.key));
  }, [entries, selection.keys]);
  const selected = useMemo(() => new Set(chosen.map((entry) => entry.key)), [chosen]);

  const copy = useCallback(async (list: LogEntryView[]) => {
    if (!list.length) return;
    await navigator.clipboard.writeText(asJsonLines(list));
    setCopied(true);
  }, []);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    const onCopy = (e: ClipboardEvent) => {
      const typing = document.activeElement instanceof HTMLInputElement;
      if (!chosen.length || typing || window.getSelection()?.toString()) return;
      e.preventDefault();
      e.clipboardData?.setData('text/plain', asJsonLines(chosen));
      setCopied(true);
    };
    document.addEventListener('copy', onCopy);
    return () => document.removeEventListener('copy', onCopy);
  }, [chosen]);

  const report = useCallback(
    async (scope: { group: string } | { entries: LogEntryView[] }) => {
      let list = 'entries' in scope ? scope.entries : [];
      if ('group' in scope) {
        const page = await ibis.readLog({ group: scope.group, limit: MAX_REPORTED });
        list = failed(page) ? entries.filter((entry) => entry.group === scope.group) : page.entries;
      }
      const titleFrom = list.length ? list : entries.filter((entry) => PROBLEM_LEVELS.includes(entry.level));
      openFeedback({
        kind: 'bug',
        title: reportTitle(titleFrom),
        logKeys: list.slice(0, MAX_REPORTED).map((entry) => entry.key),
      });
    },
    [entries, openFeedback],
  );
  const reportFromToolbar = () => void report(group ? { group } : { entries: chosen });

  const pick = useCallback(
    (key: string, how: PickHow) =>
      setSelection((now) =>
        select(
          now,
          entries.map((entry) => entry.key),
          key,
          how,
        ),
      ),
    [entries],
  );
  const toggleExpanded = useCallback(
    (key: string) =>
      setExpanded((now) => {
        const next = new Set(now);
        if (!next.delete(key)) next.add(key);
        return next;
      }),
    [],
  );
  const showGroup = useCallback((id: string) => setGroup(id), []);
  const onNearEnd = useCallback(() => void loadMore(), [loadMore]);
  const onContext = useCallback((entry: LogEntryView, at: { x: number; y: number }) => setMenu({ entry, ...at }), []);
  const closeMenu = useCallback(() => setMenu(null), []);

  const menuItems = (at: ContextMenuAt): ContextItem[] => {
    const list = selected.has(at.entry.key) ? chosen : [at.entry];
    const items: ContextItem[] = [
      {
        label: list.length > 1 ? `${list.length} Einträge kopieren` : 'Kopieren',
        icon: Copy,
        onSelect: () => void copy(list),
      },
      { label: 'Fehler melden …', icon: Bug, onSelect: () => void report({ entries: list }) },
    ];
    const id = at.entry.group;
    if (id) {
      items.push({ label: 'Gruppe anzeigen', icon: Layers, onSelect: () => setGroup(id) });
      items.push({ label: 'Gruppe als Fehler melden …', icon: Bug, onSelect: () => void report({ group: id }) });
    }
    return items;
  };

  if (locked)
    return (
      <Frame>
        <ParentsLogin onOpen={() => void reload()} onClose={() => window.close()} />
      </Frame>
    );

  const status = [
    pages.status === 'loading' ? 'Lädt …' : `${pages.total} ${pages.total === 1 ? 'Eintrag' : 'Einträge'}`,
    chosen.length ? `${chosen.length} ausgewählt` : '',
    copied ? 'Kopiert' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Frame>
      <LogToolbar
        state={tools}
        onChange={(change) => setTools((now) => ({ ...now, ...change }))}
        areas={pages.areas}
        status={status}
        canCopy={chosen.length > 0}
        onCopy={() => void copy(chosen)}
        onReport={reportFromToolbar}
      />
      {group ? (
        <GroupBar>
          <Icon of={Layers} size={16} />
          Gruppe <b>{group}</b>
          {pages.group && (
            <span>
              {pages.group.count} {pages.group.count === 1 ? 'Eintrag' : 'Einträge'} · Gesamtdauer{' '}
              {durationText(pages.group.durationMs)}
            </span>
          )}
          <Button type="button" $variant="quiet" $small onClick={() => setGroup(undefined)}>
            <Icon of={X} size={16} />
            Alle Einträge
          </Button>
        </GroupBar>
      ) : (
        <div />
      )}
      {pages.status === 'failed' ? (
        <Empty>
          <ErrorText role="alert">{pages.error}</ErrorText>
          <Button type="button" $variant="ghost" $small onClick={() => void reload()}>
            Nochmals laden
          </Button>
        </Empty>
      ) : entries.length === 0 && pages.status === 'ready' ? (
        <Empty>
          <Icon of={ScrollText} size={28} />
          Keine Einträge für diese Auswahl.
        </Empty>
      ) : (
        <LogList
          entries={entries}
          hasMore={pages.hasMore}
          search={search}
          expanded={expanded}
          selected={selected}
          onExpand={toggleExpanded}
          onPick={pick}
          onContext={onContext}
          onGroup={showGroup}
          onNearEnd={onNearEnd}
        />
      )}
      {menu && <LogContextMenu at={menu} items={menuItems(menu)} onClose={closeMenu} />}
    </Frame>
  );
}
