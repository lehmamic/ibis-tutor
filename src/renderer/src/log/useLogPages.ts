import { useCallback, useEffect, useRef, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import type { LogEntryView, LogFilter, LogGroupView, LogPage, LogPageRequest } from '../../../shared/views/log.ts';
import { sinceOf, type TimeRange } from '../lib/logView.ts';
import { ibis } from '../store.tsx';

export const PAGE_SIZE = 300;
export const LIVE_EVERY_MS = 2000;
export const LOCK_CHECK_EVERY_MS = 30_000;

export type LogPages = {
  entries: LogEntryView[];
  total: number;
  hasMore: boolean;
  areas: string[];
  group?: LogGroupView;
  status: 'loading' | 'ready' | 'locked' | 'failed';
  error: string;
};

const START: LogPages = { entries: [], total: 0, hasMore: false, areas: [], status: 'loading', error: '' };
const LOCKED: LogPages = { ...START, status: 'locked' };

const pageFacts = (page: LogPage) => ({ total: page.total, areas: page.areas, group: page.group });

export function useLogPages(filter: LogFilter, range: TimeRange, live: boolean) {
  const [pages, setPages] = useState<LogPages>(START);
  const now = useRef(pages);
  const generation = useRef(0);
  const busy = useRef(false);
  useEffect(() => {
    now.current = pages;
  });

  const request = useCallback(
    (extra: LogPageRequest = {}): LogPageRequest => ({
      ...filter,
      since: sinceOf(range, Date.now()),
      limit: PAGE_SIZE,
      ...extra,
    }),
    [filter, range],
  );

  const lock = useCallback(() => {
    generation.current++;
    setPages(LOCKED);
  }, []);

  const fail = useCallback(
    async (error: string) => {
      if (!(await ibis.parentsOpen())) return lock();
      setPages((p) => ({ ...p, status: 'failed', error }));
    },
    [lock],
  );

  const load = useCallback(
    async (quietly: boolean) => {
      const mine = ++generation.current;
      if (!quietly) setPages((p) => ({ ...p, status: 'loading' }));
      const page = await ibis.readLog(request(quietly ? { live: true } : {}));
      if (mine !== generation.current) return;
      if (failed(page)) return fail(page.error);
      setPages({ ...pageFacts(page), entries: page.entries, hasMore: page.hasMore, status: 'ready', error: '' });
    },
    [request, fail],
  );
  const reload = useCallback(() => load(false), [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const ask = useCallback(
    async (cursor: { before: string } | { after: string; live: true }) => {
      busy.current = true;
      const mine = generation.current;
      try {
        const page = await ibis.readLog(request(cursor));
        if (mine !== generation.current) return null;
        if (failed(page)) {
          await fail(page.error);
          return null;
        }
        return page;
      } finally {
        busy.current = false;
      }
    },
    [request, fail],
  );

  const loadMore = useCallback(async () => {
    const { hasMore, status, entries } = now.current;
    if (!hasMore || status !== 'ready' || busy.current || !entries.length) return;
    const page = await ask({ before: entries.at(-1)!.key });
    if (page)
      setPages((p) => ({ ...p, ...pageFacts(page), entries: [...p.entries, ...page.entries], hasMore: page.hasMore }));
  }, [ask]);

  const poll = useCallback(async () => {
    const { status, entries } = now.current;
    if (status !== 'ready' || busy.current) return;
    if (!entries.length) return load(true);
    const page = await ask({ after: entries[0].key, live: true });
    if (!page) return;
    if (page.hasMore) return load(true);
    setPages((p) => ({ ...p, ...pageFacts(page), entries: [...page.entries, ...p.entries] }));
  }, [ask, load]);

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => void poll(), LIVE_EVERY_MS);
    return () => clearInterval(timer);
  }, [live, poll]);

  useEffect(() => {
    const check = () =>
      void ibis.parentsOpen().then((open) => {
        if (!open && now.current.status !== 'locked') lock();
      });
    const timer = setInterval(check, LOCK_CHECK_EVERY_MS);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, [lock]);

  return { pages, reload, loadMore };
}
