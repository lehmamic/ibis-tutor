export type Shape = { tasks: number };

export const enough = (shape: Shape): boolean => shape.tasks >= 4;

export function sameName(a: string, b: string): boolean {
  return a === b;
}
