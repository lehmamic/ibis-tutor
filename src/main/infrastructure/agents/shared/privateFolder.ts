import fs from 'node:fs/promises';

const OWNER_ONLY = 0o700;

export async function makePrivateFolder(folder: string): Promise<void> {
  await fs.mkdir(folder, { recursive: true, mode: OWNER_ONLY });
  // Why again: mkdir leaves the rights of a folder that is already there.
  await fs.chmod(folder, OWNER_ONLY);
}
