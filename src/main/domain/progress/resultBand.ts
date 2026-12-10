export type ResultBand = 'good' | 'ok' | 'weak';

const GOOD = 0.8;
const WEAK = 0.6;

export const resultBand = (rate: number): ResultBand => (rate >= GOOD ? 'good' : rate < WEAK ? 'weak' : 'ok');

export const rateOf = (right: number, total: number): number | null => (total ? right / total : null);
