/* eslint-disable no-control-regex -- terminal escape codes are control characters */
export const stripAnsi = (s: string): string =>
  s
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
    .replace(/\r/g, '');
/* eslint-enable no-control-regex */
