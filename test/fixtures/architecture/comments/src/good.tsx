/// <reference types="vite/client" />
// Why: Chromium drops the first focus event after the window opens,
// so the field is focused again on the next frame,
// and only once.
export const focusLater = (field: HTMLInputElement) => requestAnimationFrame(() => field.focus());

/* Why: the API sends seconds, not milliseconds. */
export const toMillis = (seconds: number) => seconds * 1000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the fixture needs an any
export const anything: any = 'https://example.org/path';

export const Label = () => (
  <p>
    {/* Why: the label stays empty until the text has loaded. */}
    {'// not a comment'}
  </p>
);
