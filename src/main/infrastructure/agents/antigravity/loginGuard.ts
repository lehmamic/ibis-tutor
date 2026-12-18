import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { LOGIN_TOKEN } from './antigravityHome.ts';

const identity = (file: string): string | null => {
  try {
    const { dev, ino } = fs.statSync(file);
    return `${dev}:${ino}`;
  } catch {
    return null;
  }
};

const FILE_URL = /^file:/i;
const FILE_URL_START = /^file:\/\//i;

// Why not path.resolve: it removes `..` by text, but the system follows a link before it goes up.
const asWritten = (requested: string, home: string, folder: string): string => {
  const plain = requested.replace(FILE_URL_START, '').replace(/^~(?=\/|$)/, home);
  return path.isAbsolute(plain) ? plain : `${folder}/${plain}`;
};

const decoded = (url: string): string | null => {
  try {
    return fileURLToPath(url);
  } catch {
    return null;
  }
};

// Why the file's identity and not its path: macOS ignores case and follows links, so one file has many spellings.
export function loginGuard(login: string, home: string, folder: string): (requested: string) => boolean {
  const atStart = identity(login);
  // Why asked again on each read: a new login during the call replaces the file.
  const isLogin = (file: string): boolean => {
    const read = identity(file);
    return read !== null && [atStart, identity(login), identity(path.join(home, LOGIN_TOKEN))].includes(read);
  };
  return (requested) => {
    if (isLogin(asWritten(requested, home, folder))) return true;
    if (!FILE_URL.test(requested)) return false;
    const file = decoded(requested);
    // Why: a file URL that cannot be read here may still mean the login to agy.
    return file === null || isLogin(file);
  };
}
