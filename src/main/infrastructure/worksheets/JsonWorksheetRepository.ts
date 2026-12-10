// JsonWorksheetRepository.ts – The printed worksheets: one JSON file per sheet in worksheets/<id>.json.
import fs from "node:fs/promises";
import path from "node:path";
import { kidFolder, readJson, writeJson } from "../persistence/storage.ts";
import type { WorksheetRecord } from "../../domain/worksheets/types.ts";

function worksheetFile(kidId: string, id: string): string {
  if (!/^ws-[a-z0-9-]+$/.test(id)) throw new Error("Invalid worksheet id");
  return path.join(kidFolder(kidId), "worksheets", id + ".json");
}

export async function readWorksheet(kidId: string, id: string): Promise<WorksheetRecord | null> {
  return readJson<WorksheetRecord | null>(worksheetFile(kidId, id), null);
}

export async function writeWorksheet(kidId: string, sheet: WorksheetRecord): Promise<void> {
  await writeJson(worksheetFile(kidId, sheet.id), sheet);
}

export async function listWorksheets(kidId: string): Promise<WorksheetRecord[]> {
  let names: string[] = [];
  try { names = (await fs.readdir(path.join(kidFolder(kidId), "worksheets"))).filter((n) => /^ws-[a-z0-9-]+\.json$/.test(n)); } catch { return []; }
  const list = await Promise.all(names.map((n) => readWorksheet(kidId, n.slice(0, -5)).catch(() => null)));
  return list.filter((w): w is WorksheetRecord => w !== null).sort((a, b) => b.created.localeCompare(a.created));
}
