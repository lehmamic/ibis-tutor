import type { LessonPrompt } from '../abstractions/IClaudeWork.ts';
import type { LessonDeps } from './LessonDeps.ts';
import type { LessonPlace } from './lessonPlace.ts';

export async function promptSources(
  deps: LessonDeps,
  kidId: string,
  place: LessonPlace,
): Promise<LessonPrompt['sources']> {
  const [files, notes] = await Promise.all([deps.materials.list(kidId), deps.sources.read(kidId)]);
  return place.sources.map((s) => {
    const file = files.find((f) => f.id === s.materialId);
    const useFor = notes.purpose(s.materialId);
    return {
      materialId: s.materialId,
      title: s.title,
      ...(useFor ? { useFor } : {}),
      files: file?.files ?? [],
      ...(file?.text ? { text: file.text } : {}),
      ...(s.find ? { web: s.find.summary } : {}),
    };
  });
}
