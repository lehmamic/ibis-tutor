import { z } from 'zod';

import type { MaterialChange, MaterialContext } from '../../../shared/contracts/inputs.ts';
import {
  MATERIAL_FILE,
  MAX_FILE_BYTES,
  MAX_MATERIAL_FILES,
  MAX_UPLOAD_BYTES,
  TOO_BIG_FILE,
  TOO_BIG_UPLOAD,
} from '../../../shared/contracts/material.ts';
import type { MaterialUpload } from '../abstractions/IMaterialStore.ts';
import { kidIssue } from '../schemas.ts';

const clip = (v: unknown, n: number) =>
  String(v ?? '')
    .trim()
    .slice(0, n);
const optional = (v: unknown, n: number) => (v !== undefined ? clip(v, n) : undefined);

export const materialContext = z
  .unknown()
  .optional()
  .transform((v): MaterialContext | undefined => {
    const c = v && typeof v === 'object' ? (v as MaterialContext) : undefined;
    if (!c?.subjectId) return undefined;
    return { subjectId: clip(c.subjectId, 20), ...(c.topicId ? { topicId: clip(c.topicId, 60) } : {}) };
  });

export const materialChange = z
  .unknown()
  .optional()
  .transform((v): MaterialChange => {
    const c = (v && typeof v === 'object' ? v : {}) as MaterialChange;
    return {
      subject: optional(c.subject, 20),
      subjectName: optional(c.subjectName, 30),
      topicId: optional(c.topicId, 60),
      topicName: optional(c.topicName, 40),
      topics: Array.isArray(c.topics) ? c.topics.map((t) => clip(t, 60)) : undefined,
      goalId: optional(c.goalId, 60),
    };
  });

const MAX_NAME = 80;
const MAX_EXTENSION = 10;

// Why cut before the extension: so «…_Seite_45_bis_47.pdf» stays a PDF.
const shortName = (name: string) => {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot, dot + MAX_EXTENSION) : '';
  return name.length <= MAX_NAME ? name : name.slice(0, MAX_NAME - ext.length) + ext;
};
const baseName = (name: unknown) => String(name ?? '').replace(/^.*[\\/]/, '');
const cleanName = (name: unknown) => shortName(baseName(name).replace(/[^\w.\-äöüÄÖÜ]/g, '_'));

const isUpload = (f: unknown): f is MaterialUpload =>
  !!f && typeof f === 'object' && (f as MaterialUpload).bytes instanceof ArrayBuffer;

export const materialUploads = z.unknown().transform((v, ctx): MaterialUpload[] => {
  const files: unknown[] = Array.isArray(v) ? v : [];
  if (!files.length) kidIssue(ctx, 'Wähl mindestens eine Datei.');
  else if (files.length > MAX_MATERIAL_FILES) kidIssue(ctx, `Höchstens ${MAX_MATERIAL_FILES} Dateien auf einmal.`);
  else if (!files.every(isUpload) || files.some((f) => f.bytes.byteLength > MAX_FILE_BYTES))
    kidIssue(ctx, TOO_BIG_FILE);
  else if (files.reduce((n, f) => n + f.bytes.byteLength, 0) > MAX_UPLOAD_BYTES) kidIssue(ctx, TOO_BIG_UPLOAD);
  else {
    const uploads = files.map((f) => ({ name: cleanName(f.name), bytes: f.bytes }));
    const wrong = uploads.find((f) => !MATERIAL_FILE.test(f.name));
    if (!wrong) return uploads;
    kidIssue(ctx, `Nur Fotos (JPG, PNG, HEIC) oder PDF: «${wrong.name}» geht nicht.`);
  }
  return z.NEVER;
});

export const optionalPhoto = z
  .unknown()
  .optional()
  .transform((v) => (v === undefined || (Array.isArray(v) && !v.length) ? undefined : v))
  .pipe(materialUploads.optional());
