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
  homework?: { ask: string },
): Promise<{ sent: string[]; error: string }> {
  const ok = files.filter((f) => MATERIAL_FILE.test(f.name));
  const skipped = files.filter((f) => !ok.includes(f)).map((f) => f.name);
  const skippedText = skipped.length ? `Nur Fotos (JPG, PNG, HEIC) oder PDF. Weggelassen: ${skipped.join(', ')}.` : '';
  if (!ok.length) return { sent: [], error: skippedText };
  // Why: checked before reading, because a too big upload would not even reach the engine room.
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
    return { sent: [], error: 'Eine Datei liess sich nicht lesen. Wähl sie bitte nochmals.' };
  }
  const sending = homework
    ? ibis.uploadHomework(kidId, parts, context, homework.ask)
    : ibis.uploadMaterial(kidId, parts, context);
  const r = await sending.catch(() => ({ error: 'Das Hochladen hat nicht geklappt. Versuch es nochmals.' }));
  if (failed(r)) return { sent: [], error: [r.error, skippedText].filter(Boolean).join(' ') };
  return { sent: ok.map((f) => f.name), error: skippedText };
}
