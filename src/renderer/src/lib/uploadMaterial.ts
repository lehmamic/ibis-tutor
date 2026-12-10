// uploadMaterial.ts – Sends the files of one upload to the engine room: together they are one material.
// Used by the Material page and by the Ibis panel (files dropped on Ibis), so both act the same.
// Files that cannot be material (e.g. a .webp) are left out and named, the others still go.
import { failed } from '../../../shared/contracts/api.ts';
import { type MaterialContext } from '../../../shared/contracts/inputs.ts';
import {
  MATERIAL_FILE,
  MAX_FILE_BYTES,
  MAX_MATERIAL_FILES,
  MAX_UPLOAD_BYTES,
  TOO_BIG_FILE,
  TOO_BIG_UPLOAD,
} from '../../../shared/contracts/material.ts';
import { ibis } from '../store.tsx';

export async function uploadFiles(
  kidId: string,
  files: File[],
  context?: MaterialContext,
): Promise<{ sent: string[]; error: string }> {
  const ok = files.filter((f) => MATERIAL_FILE.test(f.name));
  const skipped = files.filter((f) => !ok.includes(f)).map((f) => f.name);
  const skippedText = skipped.length ? `Nur Fotos (JPG, PNG, HEIC) oder PDF. Weggelassen: ${skipped.join(', ')}.` : '';
  if (!ok.length) return { sent: [], error: skippedText };
  // Checked before reading: a too big upload would not even reach the engine room.
  const tooMuch =
    ok.length > MAX_MATERIAL_FILES
      ? `Höchstens ${MAX_MATERIAL_FILES} Dateien auf einmal.`
      : ok.some((f) => f.size > MAX_FILE_BYTES)
        ? TOO_BIG_FILE
        : ok.reduce((n, f) => n + f.size, 0) > MAX_UPLOAD_BYTES
          ? TOO_BIG_UPLOAD
          : '';
  if (tooMuch) return { sent: [], error: [tooMuch, skippedText].filter(Boolean).join(' ') };
  let parts: { name: string; bytes: ArrayBuffer }[];
  try {
    parts = await Promise.all(ok.map(async (f) => ({ name: f.name, bytes: await f.arrayBuffer() })));
  } catch {
    return { sent: [], error: 'Eine Datei liess sich nicht lesen. Wähl sie bitte nochmals.' }; // e.g. moved after choosing it
  }
  const r = await ibis
    .uploadMaterial(kidId, parts, context)
    .catch(() => ({ error: 'Das Hochladen hat nicht geklappt. Versuch es nochmals.' }));
  if (failed(r)) return { sent: [], error: [r.error, skippedText].filter(Boolean).join(' ') };
  return { sent: ok.map((f) => f.name), error: skippedText };
}
