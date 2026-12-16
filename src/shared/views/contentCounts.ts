export type ContentCount = { tasks: number; words: number };

export type ContentCountsView = ContentCount & { bySubject: Record<string, ContentCount> };
