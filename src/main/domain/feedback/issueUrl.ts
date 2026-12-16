import type { FeedbackKind, FeedbackText, TechDetail, TechDetailKey } from './types.ts';

export const ISSUE_PAGE = 'https://github.com/lehmamic/ibis-tutor/issues/new';
export const URL_LIMIT = 8000;

export const ISSUE_TEMPLATES: Record<FeedbackKind, string> = {
  bug: 'feedback-bug.yml',
  idea: 'feedback-idea.yml',
  question: 'feedback.yml',
};

export const ISSUE_FIELDS = {
  description: 'Description',
  steps: 'What did you do?',
  actual: 'What happened?',
  expected: 'What did you expect?',
  details: 'Technical details',
  screenshot: 'Screenshot',
  log: 'Log excerpt',
} as const;
export type IssueField = keyof typeof ISSUE_FIELDS;

export const FIELDS_OF: Record<FeedbackKind, IssueField[]> = {
  bug: ['description', 'steps', 'actual', 'expected', 'details', 'screenshot', 'log'],
  idea: ['description', 'details', 'screenshot', 'log'],
  question: ['description', 'details', 'screenshot', 'log'],
};

const DETAIL_LABELS: Record<TechDetailKey, string> = {
  app: 'App version',
  os: 'macOS',
  claude: 'Claude Code',
  page: 'App page',
  channel: 'Update channel',
};

export const TEXT_IN_CLIPBOARD =
  'Der ganze Text ist in der Zwischenablage. Lösche diese Zeile und füge ihn hier mit ⌘V ein.';

export const SCREENSHOT_IN_CLIPBOARD =
  'Das Bildschirmfoto ist in der Zwischenablage. Lösche diese Zeile und füge es hier mit ⌘V ein.';

export type IssueOverflow = 'none' | 'attachmentsShortened' | 'textTooLong';

export type IssueInput = {
  text: FeedbackText;
  details: TechDetail[];
  log: string;
  screenshot?: boolean;
  limit?: number;
};
export type Issue = { url: string; overflow: IssueOverflow; fullText: string };

type Fields = Partial<Record<IssueField, string>>;

const detailsText = (details: TechDetail[]) => details.map((d) => `- ${DETAIL_LABELS[d.key]}: ${d.value}`).join('\n');

const longestBacktickRun = (text: string) => Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));

const isProblemLine = (line: string) => /^\S+ (WARN|ERROR) /.test(line);

function cutOrder(lines: string[]): number[] {
  const indexes = lines.map((_, i) => i);
  return [...indexes.filter((i) => !isProblemLine(lines[i])), ...indexes.filter((i) => isProblemLine(lines[i]))];
}

function keptLines(lines: string[], order: number[], dropped: number): string[] {
  const gone = new Set(order.slice(0, dropped));
  return lines.filter((_, i) => !gone.has(i));
}

function summaryOf(lines: string[], all: string[]): string {
  const total = all.length;
  if (lines.length === total) return `Log excerpt (${total} lines)`;
  const which = lines.every((line, i) => line === all[total - lines.length + i]) ? 'last ' : '';
  return `Log excerpt (${which}${lines.length} of ${total} lines, the full excerpt is saved as a file)`;
}

function logBlock(lines: string[], all: string[]): string {
  if (!lines.length) return '';
  const body = lines.join('\n');
  const fence = '`'.repeat(Math.max(3, longestBacktickRun(body) + 1));
  const summary = summaryOf(lines, all);
  return `<details><summary>${summary}</summary>\n\n${fence}text\n${body}\n${fence}\n</details>`;
}

function textFields(text: FeedbackText): Fields {
  const fields: Fields = { description: text.description };
  if (text.kind !== 'bug') return fields;
  return { ...fields, steps: text.steps, actual: text.actual, expected: text.expected };
}

function urlOf(kind: FeedbackKind, title: string, fields: Fields): string {
  const params: [string, string][] = [
    ['template', ISSUE_TEMPLATES[kind]],
    ['title', title],
    ...FIELDS_OF[kind].flatMap((field): [string, string][] => (fields[field] ? [[field, fields[field]]] : [])),
  ];
  return `${ISSUE_PAGE}?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

function fullTextOf(text: FeedbackText, fields: Fields): string {
  const parts = FIELDS_OF[text.kind]
    .filter((field) => fields[field])
    .map((field) => `### ${ISSUE_FIELDS[field]}\n\n${fields[field]}`);
  return [`# ${text.title}`, ...parts].join('\n\n');
}

export function issueUrl({ text, details, log, screenshot = false, limit = URL_LIMIT }: IssueInput): Issue {
  const logLines = log.split('\n').filter((line) => line.trim());
  const attachments: Fields = { details: detailsText(details), log: logBlock(logLines, logLines) };
  const fullText = fullTextOf(text, { ...textFields(text), ...attachments });
  const own: Fields = { ...textFields(text), ...(screenshot ? { screenshot: SCREENSHOT_IN_CLIPBOARD } : {}) };
  const full: Fields = { ...own, ...attachments };
  const fits = (fields: Fields) => urlOf(text.kind, text.title, fields).length <= limit;
  const done = (fields: Fields, overflow: IssueOverflow): Issue => ({
    url: urlOf(text.kind, text.title, fields),
    overflow,
    fullText,
  });

  if (fits(full)) return done(full, 'none');
  const order = cutOrder(logLines);
  for (let dropped = 1; dropped <= logLines.length; dropped++) {
    const fields = { ...full, log: logBlock(keptLines(logLines, order, dropped), logLines) };
    if (fits(fields)) return done(fields, 'attachmentsShortened');
  }
  for (let kept = details.length - 1; kept >= 0; kept--) {
    const fields = { ...own, details: detailsText(details.slice(0, kept)) };
    if (fits(fields)) return done(fields, 'attachmentsShortened');
  }
  if (screenshot && fits(textFields(text))) return done(textFields(text), 'attachmentsShortened');
  return done({ description: TEXT_IN_CLIPBOARD }, 'textTooLong');
}
