import { z } from 'zod';

import { MATERIAL_FILE } from '../../../shared/contracts/material.ts';
import { SHEET_PHOTOS } from '../../domain/worksheets/Worksheet.ts';
import { forKid } from '../schemas.ts';

export const SHEET_ID = z.string().regex(/^ws-[a-z0-9-]+$/, 'a worksheet id looks like ws-…');

const MAX_PHOTO_BYTES = 25_000_000;
const MAX_NAME = 80;

type Photo = { name?: unknown; bytes: ArrayBuffer };
const isPhoto = (f: unknown): f is Photo => !!f && (f as Photo).bytes instanceof ArrayBuffer;

const photo = z
  .custom<Photo>(isPhoto, 'a photo has its bytes as an ArrayBuffer')
  .refine((f) => f.bytes.byteLength <= MAX_PHOTO_BYTES, forKid('Das Foto ist zu gross.'))
  .transform((f) => ({
    name: String(f.name ?? '')
      .trim()
      .slice(0, MAX_NAME),
    bytes: f.bytes,
  }))
  .refine((f) => MATERIAL_FILE.test(f.name), forKid('Nur Fotos (JPG, PNG, HEIC) oder PDF.'));

export const SHEET_PHOTO_LIST = z
  .array(photo)
  .min(1)
  .refine((list) => list.length <= SHEET_PHOTOS, forKid(`Höchstens ${SHEET_PHOTOS} Fotos, eins pro Seite.`));
