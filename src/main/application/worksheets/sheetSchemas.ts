import { z } from 'zod';

export const SHEET_ID = z.string().regex(/^ws-[a-z0-9-]+$/);
