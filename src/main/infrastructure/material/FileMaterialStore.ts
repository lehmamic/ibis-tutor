// FileMaterialStore.ts – Uploaded material: material.json, the files in material/ (material.ts).
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { FSYNC, kidFolder, syncFolder } from "../persistence/storage.ts";
import { correctMaterial, materialList, materialOverview, withdrawMaterial } from "./material.ts";
import { KidError } from "../../domain/KidError.ts";
import { MATERIAL_FILE, savedName } from "../../../shared/contracts/material.ts";
import type { MaterialTree } from "../../../shared/views/material.ts";
import type { IMaterialStore } from "../../application/abstractions/IMaterialStore.ts";

// A long name is cut before its extension, so «…_Seite_45_bis_47.pdf» stays a PDF.
const shortName = (name: string, max: number) => {
  const ext = path.extname(name).slice(0, 10);
  return name.length <= max ? name : name.slice(0, max - ext.length) + ext;
};

export const fileMaterialStore: IMaterialStore = {
  list: (kidId) => materialList(kidId),
  overview: async (kidId) => (await materialOverview(kidId)) as MaterialTree,
  correct: (kidId, materialId, change, parents) => correctMaterial(kidId, materialId, change, parents),
  withdraw: (kidId, materialId) => withdrawMaterial(kidId, materialId),
  async saveUpload(kidId, files) {
    const names = files.map((f) => shortName(path.basename(f.name).replace(/[^\w.\-äöüÄÖÜ]/g, "_"), 80));
    const wrong = names.find((n) => !MATERIAL_FILE.test(n)); // the pages filter first: this is only the check
    if (wrong !== undefined) throw new KidError(`Nur Fotos (JPG, PNG, HEIC) oder PDF: «${wrong}» geht nicht.`);
    const folder = path.join(kidFolder(kidId), "material");
    await fs.mkdir(folder, { recursive: true });
    const stamp = `${Date.now()}-${randomBytes(3).toString("hex")}`;
    const saved = names.map((n, i) => savedName(stamp, i, n)); // the same name twice in one upload stays two files
    const written: string[] = []; // only these are removed when it fails (never a file of another upload)
    const remove = () => Promise.all(written.map((n) => fs.rm(path.join(folder, n), { force: true }))).then(() => {});
    try {
      for (const [i, f] of files.entries()) { await fs.writeFile(path.join(folder, saved[i]), Buffer.from(f.bytes), { flag: "wx", flush: FSYNC }); written.push(saved[i]); } // never over another file
      await syncFolder(folder);
    } catch (e) {
      await remove();
      throw e;
    }
    return { names: saved, remove };
  },
};
