import fs from 'node:fs/promises';
import path from 'node:path';

export async function kidFolderNames(homes: (string | null)[]): Promise<string[]> {
  const lists = await Promise.all(
    homes
      .filter((home): home is string => Boolean(home))
      .map((home) =>
        fs
          .readdir(path.join(home, 'kids'), { withFileTypes: true })
          .then((entries) => entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name))
          // Why silent: a data folder without kids is normal on a first start; the names are only a hint for the log.
          .catch(() => [] as string[]),
      ),
  );
  return [...new Set(lists.flat())];
}
