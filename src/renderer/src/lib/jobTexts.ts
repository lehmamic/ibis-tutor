import type {
  InboxJob,
  JobAgent,
  JobEndNoteView,
  JobKind,
  JobProgressView,
  JobStep,
  TimingSuggestion,
} from '../../../shared/views/material.ts';
import type { AgentId } from '../../../shared/views/setup.ts';

const MINUTE = 60_000;

const STEP_TEXT: Record<JobKind, Record<JobStep, string>> = {
  material: {
    starting: 'startet',
    reading: 'liest das Material',
    checkingMath: 'prüft die Mathe-Aufgaben',
    drawing: 'vergleicht mit dem Original',
    writing: 'schreibt Übungen',
    checking: 'prüft',
  },
  exercises: {
    starting: 'denkt nach',
    reading: 'liest',
    checkingMath: 'prüft die Mathe-Aufgaben',
    drawing: 'zeichnet',
    writing: 'schreibt Übungen',
    checking: 'prüft',
  },
  'worksheet-check': {
    starting: 'startet',
    reading: 'liest das Foto',
    checkingMath: 'prüft die Antworten',
    drawing: 'zeichnet',
    writing: 'schreibt',
    checking: 'prüft die Antworten',
  },
  representation: {
    starting: 'schaut die Rückmeldung an',
    reading: 'liest das Original',
    checkingMath: 'prüft die Mathe-Aufgaben',
    drawing: 'vergleicht mit dem Original',
    writing: 'baut die neue Darstellung',
    checking: 'prüft',
  },
  'source-search': {
    starting: 'sucht Quellen im Internet',
    reading: 'liest die Seiten',
    checkingMath: 'prüft',
    drawing: 'zeichnet',
    writing: 'fasst die Funde zusammen',
    checking: 'prüft',
  },
  source: {
    starting: 'startet',
    reading: 'liest',
    checkingMath: 'prüft',
    drawing: 'zeichnet',
    writing: 'schreibt',
    checking: 'prüft',
  },
  lesson: {
    starting: 'liest das Material',
    reading: 'liest das Material',
    checkingMath: 'prüft die Beispiele und Fragen',
    drawing: 'sucht passende Bilder',
    writing: 'schreibt die Lektion',
    checking: 'prüft',
  },
  reference: {
    starting: 'liest das Material',
    reading: 'liest die Lektionen',
    checkingMath: 'prüft die Beispiele',
    drawing: 'sucht passende Bilder',
    writing: 'schreibt den Spickzettel',
    checking: 'prüft',
  },
  'photo-reading': {
    starting: 'startet',
    reading: 'liest die Hausaufgabe',
    checkingMath: 'prüft',
    drawing: 'zeichnet',
    writing: 'schreibt die Aufgaben ab',
    checking: 'prüft',
  },
};

export const STEP_NAME: Record<JobStep, string> = {
  starting: 'Start',
  reading: 'Lesen',
  checkingMath: 'Mathe prüfen',
  drawing: 'Mit dem Original vergleichen',
  writing: 'Schreiben',
  checking: 'Antworten prüfen',
};

export const KIND_NAME: Record<JobKind, string> = {
  material: 'Material',
  exercises: 'Übungen',
  'worksheet-check': 'Blätter prüfen',
  representation: 'Darstellungen',
  'source-search': 'Quellen suchen',
  source: 'Quelle aus dem Internet',
  lesson: 'Lektion',
  reference: 'Spickzettel',
  'photo-reading': 'Hausaufgabe',
};

export const kindOf = (job: Pick<InboxJob, 'kind'>): JobKind => job.kind ?? 'material';

export function stepText(kind: JobKind, step: JobStep, at?: { file?: number; files: number; pages: number }): string {
  if (kind === 'material' && step === 'reading' && at) {
    if (at.files > 1 && at.file) return `liest Datei ${at.file} von ${at.files}`;
    if (at.pages > 1) return `liest das Material (${at.pages} Seiten)`;
  }
  return STEP_TEXT[kind][step];
}

export function currentText(kind: JobKind, progress: JobProgressView): string {
  return stepText(kind, progress.step, progress);
}

const AGENT_NAME: Record<AgentId, string> = { claude: 'Claude', antigravity: 'Antigravity', codex: 'Codex' };

export function agentText({ agent, insteadOf }: JobAgent): string | null {
  if (!agent) return null;
  const reason = insteadOf ? ` (das Kontingent von ${AGENT_NAME[insteadOf]} war aufgebraucht)` : '';
  return `Agent: ${AGENT_NAME[agent]}${reason}`;
}

export function resumedText(kind: JobKind, progress: JobProgressView): string | null {
  const resumed = progress.resumed;
  if (!resumed) return null;
  const at = stepText(kind, resumed.step, { file: resumed.file, files: progress.files, pages: progress.pages });
  return `Nach dem Neustart wieder aufgenommen. Zuletzt: ${at}.`;
}

export function expectedText(range: { lowMs: number; highMs: number }): string {
  const low = Math.max(1, Math.round(range.lowMs / MINUTE));
  const high = Math.max(low + 1, Math.ceil(range.highMs / MINUTE));
  return `dauert etwa ${low}–${high} Minuten`;
}

export function clockText(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function minutesText(ms: number): string {
  const minutes = ms / MINUTE;
  return minutes < 1 ? `${Math.round(ms / 1000)} s` : `${minutes.toFixed(1).replace(/\.0$/, '')} min`;
}

const DONE_TEXT: Record<JobKind, string> = {
  material: 'Material ist fertig gelesen',
  exercises: 'Neue Übungen sind fertig',
  'worksheet-check': 'Blatt ist geprüft',
  representation: 'Darstellung ist überarbeitet',
  'source-search': 'Die Suche nach Quellen ist fertig',
  source: 'Eine Quelle wartet auf die Eltern',
  lesson: 'Eine neue Lektion ist geschrieben',
  reference: 'Ein Spickzettel ist geschrieben',
  'photo-reading': 'Ibis hat deine Hausaufgabe gelesen und kann dir helfen',
};

export const endText = (note: JobEndNoteView): string =>
  note.outcome === 'done' ? DONE_TEXT[note.kind] : 'Das hat nicht geklappt';

export const SUGGESTION_TEXT: Record<TimingSuggestion, string> = {
  parallelPages:
    'Das Lesen der Seiten braucht am meisten Zeit. Mehrere Seiten gleichzeitig lesen zu lassen, würde Importe schneller machen.',
  mathOnlyWhereNeeded:
    'Das Prüfen der Mathe-Aufgaben braucht viel Zeit. Es lohnt sich, nur Material mit Rechnungen so genau prüfen zu lassen.',
  fasterModelOrShorterPrompt:
    'Das Schreiben der Übungen braucht am meisten Zeit. Ein schnelleres Modell oder ein kürzerer Auftrag würde helfen.',
  collectMoreData: 'Noch zu wenige Aufträge gemessen. Nach ein paar weiteren Importen gibt es hier Vorschläge.',
};
