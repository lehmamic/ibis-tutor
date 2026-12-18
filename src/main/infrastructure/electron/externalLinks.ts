import { shell } from 'electron';

const SAFE_SCHEME = 'https://';

export async function openHttpsLink(url: string): Promise<void> {
  if (!url.startsWith(SAFE_SCHEME)) return;
  await shell.openExternal(url);
}

const VOICE_SETTINGS = 'x-apple.systempreferences:com.apple.Accessibility-Settings.extension?SpokenContent';

export async function openVoiceSettings(): Promise<boolean> {
  if (process.platform !== 'darwin') return false;
  await shell.openExternal(VOICE_SETTINGS);
  return true;
}
