import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { MATERIAL_FILE, savedName } from '../../../shared/contracts/material.ts';
import type { IMaterialStore } from '../../application/abstractions/IMaterialStore.ts';
import { KidError } from '../../domain/KidError.ts';
import { FSYNC, kidFolder, syncFolder } from '../persistence/storage.ts';

// Why cut before the extension: so «…_Seite_45_bis_47.pdf» stays a PDF.
const shortName = (name: string, max: number) => {
  const ext = path.extname(name).slice(0, 10);
  return name.length <= max ? name : name.slice(0, max - ext.length) + ext;
};

export const fileMaterialStore: IMaterialStore = {
  async saveUpload(kidId, files) {
    const names = files.map((f) => shortName(path.basename(f.name).replace(/[^\w.\-äöüÄÖÜ]/g, '_'), 80));
    const wrong = names.find((n) => !MATERIAL_FILE.test(n));
    if (wrong !== undefined) throw new KidError(`Nur Fotos (JPG, PNG, HEIC) oder PDF: «${wrong}» geht nicht.`);
    const folder = path.join(kidFolder(kidId), 'material');
    await fs.mkdir(folder, { recursive: true });
    const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
    // Why the index: the same name twice in one upload stays two files.
    const saved = names.map((n, i) => savedName(stamp, i, n));
    const writtenByThisUpload: string[] = [];
    const remove = () =>
      Promise.all(writtenByThisUpload.map((n) => fs.rm(path.join(folder, n), { force: true }))).then(() => {});
    try {
      for (const [i, f] of files.entries()) {
        // Why 'wx': never write over another file.
        await fs.writeFile(path.join(folder, saved[i]), Buffer.from(f.bytes), { flag: 'wx', flush: FSYNC });
        writtenByThisUpload.push(saved[i]);
      }
      await syncFolder(folder);
    } catch (e) {
      await remove();
      throw e;
    }
    return { names: saved, remove };
  },
};
