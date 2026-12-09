// subjectTemplates.ts – Subjects the parents can tick when adding a kid. Only name and colour: the content comes
// from uploaded material.
import { SUBJECT_COLORS } from "../../../shared/views/subjectColors.ts";
import type { Subject } from "../../../shared/views/kids.ts";

export const SUBJECT_TEMPLATES: Record<string, Pick<Subject, "name" | "color">> = {
  fr: { name: "Französisch", color: SUBJECT_COLORS.blue },
  ma: { name: "Mathe", color: SUBJECT_COLORS.copper },
  en: { name: "Englisch", color: SUBJECT_COLORS.green },
  nmg: { name: "NMG", color: SUBJECT_COLORS.violet },
  de: { name: "Deutsch", color: SUBJECT_COLORS.rose },
  gy: { name: "Gymi-Vorbereitung", color: SUBJECT_COLORS.teal },
};
