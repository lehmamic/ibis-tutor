import { today } from '../../../shared/contracts/dates.ts';
import type { IClock } from '../../application/abstractions/IClock.ts';
import type { IIdGenerator } from '../../application/abstractions/IIdGenerator.ts';
import type { IStopwatch } from '../../application/abstractions/IStopwatch.ts';
import { newId } from './ids.ts';

export const systemClock: IClock = { today, now: () => new Date().toISOString() };

export const idGenerator: IIdGenerator = { newId };

export const systemStopwatch: IStopwatch = { millis: () => performance.now() };
