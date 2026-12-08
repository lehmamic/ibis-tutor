import type { Files } from "../infrastructure/Files.ts";
import { now } from "../domain/Clock.ts";

export const wire = (files?: Files) => [files, now()];
