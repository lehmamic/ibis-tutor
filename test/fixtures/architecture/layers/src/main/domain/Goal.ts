// import fs from "node:fs"; a comment is not an import
/* import { app } from "electron"; */
import type {
  Files,
} from "../infrastructure/Files.ts";
import * as path from "path";
import type { Topic } from "./Topic.ts";

export const home = "https://example.com"; // a URL in a string is no comment
export const text = 'import x from "electron"';
export const slash = /["'`]/;
export type Goal = { topic: Topic; files?: Files; separator: typeof path.sep };
