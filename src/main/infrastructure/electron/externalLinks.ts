import { shell } from 'electron';

const SAFE_SCHEME = 'https://';

export async function openHttpsLink(url: string): Promise<void> {
  if (!url.startsWith(SAFE_SCHEME)) return;
  await shell.openExternal(url);
}
