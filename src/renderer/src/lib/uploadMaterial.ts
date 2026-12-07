// uploadMaterial.ts – Sends the files of one upload to the engine room: together they are one material.
// Used by the Material page and by the Ibis panel (files dropped on Ibis), so both act the same.
// Files that cannot be material (e.g. a .webp) are left out and named, the others still go.
import { failed, type MaterialContext } from "../../../shared/types.ts";
import { MATERIAL_FILE } from "../../../shared/material.ts";
import { ibis } from "../store.tsx";

export async function uploadFiles(kidId: string, files: File[], context?: MaterialContext): Promise<{ sent: string[]; error: string }> {
  const ok = files.filter((f) => MATERIAL_FILE.test(f.name));
  const skipped = files.filter((f) => !ok.includes(f)).map((f) => f.name);
  const skippedText = skipped.length ? `Nur Fotos (JPG, PNG, HEIC) oder PDF. Weggelassen: ${skipped.join(", ")}.` : "";
  if (!ok.length) return { sent: [], error: skippedText };
  let parts: { name: string; bytes: ArrayBuffer }[];
  try {
    parts = await Promise.all(ok.map(async (f) => ({ name: f.name, bytes: await f.arrayBuffer() })));
  } catch {
    return { sent: [], error: "Eine Datei liess sich nicht lesen. Wähl sie bitte nochmals." }; // e.g. moved after choosing it
  }
  const r = await ibis.uploadMaterial(kidId, parts, context);
  if (failed(r)) return { sent: [], error: [r.error, skippedText].filter(Boolean).join(" ") };
  return { sent: ok.map((f) => f.name), error: skippedText };
}
