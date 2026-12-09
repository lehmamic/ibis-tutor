// JsonSubjects.ts – The kid adds a subject (subjects.ts, under the content lock).
import { addSubject } from "./subjects.ts";
import type { ISubjects } from "../../application/abstractions/ISubjects.ts";

export const jsonSubjects: ISubjects = { add: (kidId, input) => addSubject(kidId, input) };
