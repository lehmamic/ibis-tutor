// Why: only a hint while typing; the main process decides on save whether a name is an existing topic.
export const sameText = (a: string, b: string): boolean => a.localeCompare(b, 'de', { sensitivity: 'base' }) === 0;
