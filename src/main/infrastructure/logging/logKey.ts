import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const LOG_KEY_FILE = 'log-key';
const KEY_SHAPE = /^[0-9a-f]{64}$/;

const readKey = (file: string): string | null => {
  try {
    const key = fs.readFileSync(file, 'utf8').trim();
    return KEY_SHAPE.test(key) ? key : null;
  } catch {
    // Why silent: a missing or unreadable key only means a new one; the logger that could report it is not built yet.
    return null;
  }
};

export function loadLogKey(configFolder: string): string {
  const file = path.join(configFolder, LOG_KEY_FILE);
  const saved = readKey(file);
  if (saved) return saved;
  const key = randomBytes(32).toString('hex');
  try {
    fs.mkdirSync(configFolder, { recursive: true });
    fs.writeFileSync(file, key, { mode: 0o600 });
  } catch {
    // Why silent: an unsaved key only changes the pseudonyms at the next start; the app must start anyway.
  }
  return key;
}
