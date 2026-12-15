export const MAX_ADDRESS = 500;

const TRACKING = /^(utm_.*|fbclid|gclid|mc_eid|ref)$/i;
const IP_HOST = /^(\d{1,3}\.){3}\d{1,3}$|^\[/;

// Why so strict: the parents open the address in their browser, so only plain public https pages pass.
export function webAddress(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  if (!url.hostname.includes('.') || IP_HOST.test(url.hostname)) return null;
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
  const address = url.toString();
  return address.length <= MAX_ADDRESS ? address : null;
}

export const addressKey = (raw: unknown): string | null => webAddress(raw)?.replace(/\/$/, '') ?? null;
