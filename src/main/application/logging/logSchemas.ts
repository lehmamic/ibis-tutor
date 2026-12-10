import { z } from 'zod';

export const MAX_LOG_KEYS = 500;

export const logKey = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z#\d{1,6}$/);
