import { isRequired } from './checkFigure.ts';
import { fractionText } from './geometry.ts';
import type { Expected, FieldSolution, KidScene, Scene } from './types.ts';

function shown(e: Expected): FieldSolution | undefined {
  switch (e.kind) {
    case 'fraction':
      return fractionText(e.value);
    case 'number':
    case 'point-line':
    case 'pointer':
      return e.value;
    case 'word':
      return e.values[0];
    case 'point-grid':
      return e.value;
    case 'regions-ids':
      return e.ids;
    case 'segment-ends':
      return [e.from, e.to];
    case 'regions-count':
    case 'segment-length':
      return undefined;
  }
}

export function kidScene(scene: Scene, solved: boolean): KidScene {
  return {
    size: scene.size,
    alt: scene.alt,
    items: scene.items,
    fields: scene.fields.map((f) => {
      const solution = solved ? shown(f.expected) : undefined;
      return {
        id: f.id,
        label: f.label,
        shape: f.shape,
        required: isRequired(f),
        ...(solution !== undefined ? { solution } : {}),
        ...(solved ? { text: f.solution } : {}),
      };
    }),
  };
}

export function solutionLine(scene: Scene): string {
  return scene.fields.map((f) => f.solution).join(' · ');
}

export type FieldGuide = { id: string; label: string; kind: string };

export function fieldGuide(scene: Scene): FieldGuide[] {
  return scene.fields.map((f) => ({
    id: f.id,
    label: f.label,
    kind: f.shape.kind === 'input' ? f.shape.input : f.shape.kind,
  }));
}
