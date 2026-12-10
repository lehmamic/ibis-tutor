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
  log: 'Log excerpt',
} as const;
export type IssueField = keyof typeof ISSUE_FIELDS;

export const FIELDS_OF: Record<FeedbackKind, IssueField[]> = {
  bug: ['description', 'steps', 'actual', 'expected', 'details', 'log'],
  idea: ['description', 'details', 'log'],
  question: ['description', 'details', 'log'],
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

export type IssueOverflow = 'none' | 'attachmentsShortened' | 'textTooLong';

export type IssueInput = { text: FeedbackText; details: TechDetail[]; log: string; limit?: number };
export type Issue = { url: string; overflow: IssueOverflow; fullText: string };

type Fields = Partial<Record<IssueField, string>>;

const detailsText = (details: TechDetail[]) => details.map((d) => `- ${DETAIL_LABELS[d.key]}: ${d.value}`).join('\n');

const longestBacktickRun = (text: string) => Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));

function logBlock(lines: string[], total: number): string {
  if (!lines.length) return '';
  const body = lines.join('\n');
  const fence = '`'.repeat(Math.max(3, longestBacktickRun(body) + 1));
  const summary =
    lines.length === total
      ? `Log excerpt (${total} lines)`
      : `Log excerpt (last ${lines.length} of ${total} lines, the full excerpt is saved as a file)`;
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

export function issueUrl({ text, details, log, limit = URL_LIMIT }: IssueInput): Issue {
  const logLines = log.split('\n').filter((line) => line.trim());
  const own = textFields(text);
  const full: Fields = { ...own, details: detailsText(details), log: logBlock(logLines, logLines.length) };
  const fullText = fullTextOf(text, full);
  const fits = (fields: Fields) => urlOf(text.kind, text.title, fields).length <= limit;
  const done = (fields: Fields, overflow: IssueOverflow): Issue => ({
    url: urlOf(text.kind, text.title, fields),
    overflow,
    fullText,
  });

  if (fits(full)) return done(full, 'none');
  for (let kept = logLines.length - 1; kept >= 0; kept--) {
    const fields = { ...full, log: logBlock(logLines.slice(logLines.length - kept), logLines.length) };
    if (fits(fields)) return done(fields, 'attachmentsShortened');
  }
  for (let kept = details.length - 1; kept >= 0; kept--) {
    const fields = { ...own, details: detailsText(details.slice(0, kept)) };
    if (fits(fields)) return done(fields, 'attachmentsShortened');
  }
  return done({ description: TEXT_IN_CLIPBOARD }, 'textTooLong');
}
