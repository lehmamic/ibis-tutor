import fs from 'node:fs';

const CASK = /\/Caskroom\/([\w.@-]+)\//;

const realPath = (file: string): string => {
  try {
    return fs.realpathSync(file);
  } catch {
    // Why silent: a program that moved since the check is updated like one that is not from Homebrew.
    return file;
  }
};

// Why: a program from Homebrew does not update itself; only brew does.
export function brewUpgrade(file: string | undefined): string | undefined {
  const cask = file && CASK.exec(realPath(file))?.[1];
  return cask ? `brew upgrade --cask ${cask}` : undefined;
}
