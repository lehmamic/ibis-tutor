import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// Why: storage.ts reads IBIS_HOME when it is loaded, so import it and the fakes that load it
// only after this call, with a dynamic import.
export async function useTempIbisHome(prefix: string): Promise<string> {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  process.env.IBIS_HOME = home;
  return home;
}
