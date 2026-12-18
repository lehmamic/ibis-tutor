import type { JobNotice } from '../abstractions/IJobNotices.ts';
import type { JobEnd } from '../abstractions/IJobs.ts';

const DONE_TITLE: Record<JobEnd['kind'], string> = {
  material: 'Material ist fertig gelesen',
  exercises: 'Neue Übungen sind fertig',
  'worksheet-check': 'Blatt ist geprüft',
  'source-search': 'Die Suche nach Quellen ist fertig',
  source: 'Eine Quelle wartet auf die Eltern',
  representation: 'Darstellung ist überarbeitet',
  lesson: 'Eine neue Lektion ist geschrieben',
  reference: 'Ein Spickzettel ist geschrieben',
  'photo-reading': 'Das Foto der Hausaufgabe ist gelesen',
};
const FAILED_TITLE = 'Ein Auftrag hat nicht geklappt';
const OPEN_HINT = 'Klick hier, um es in Ibis Tutor anzusehen.';

// Why no name and no content: a system notification can show on a locked screen.
export const jobNotice = (end: JobEnd): JobNotice => ({
  title: end.outcome === 'done' ? DONE_TITLE[end.kind] : FAILED_TITLE,
  body: OPEN_HINT,
});
