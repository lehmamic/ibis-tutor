// Why "~": a cleaned name (letters, digits, ".", "-", "_") never contains it, so the kid's own name comes back exactly.
export const savedName = (stamp: string, index: number, name: string): string => `${stamp}-${index + 1}~${name}`;
// Why the fallback: uploads before v7 were saved as "<time>-<name>".
export const uploadedName = (file: string): string =>
  (file.includes('~') ? file.slice(file.indexOf('~') + 1) : file.replace(/^\d{13}-/, '')) || file;

export const MIN_MATERIAL_TEXT = 10;
export const MAX_MATERIAL_TEXT = 4000;
export const TOO_SHORT_TEXT = `Schreib mindestens ${MIN_MATERIAL_TEXT} Zeichen.`;

export const MATERIAL_FILE = /\.(jpe?g|png|heic|pdf)$/i;
export const MATERIAL_ACCEPT = '.jpg,.jpeg,.png,.heic,.pdf';
export const MAX_MATERIAL_FILES = 20;
// Why: all files of one upload go in one IPC message; the total stays well below what Electron can send at once.
export const MAX_FILE_BYTES = 25_000_000;
export const MAX_UPLOAD_BYTES = 100_000_000;
export const TOO_BIG_FILE = 'Eine Datei ist zu gross (höchstens 25 MB).';
export const TOO_BIG_UPLOAD =
  'Das sind zu viele Daten auf einmal (höchstens 100 MB). Lade weniger Dateien zusammen hoch.';

export const MAX_HOMEWORK_ASK = 300;
