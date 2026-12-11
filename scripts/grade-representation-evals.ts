import { readFileSync } from 'node:fs';

import { cleanTask } from '../src/main/domain/content/variant.ts';
import { checkFigure } from '../src/main/domain/representations/checkFigure.ts';
import { resolveRepresentation } from '../src/main/domain/representations/resolve.ts';
import type { Expected, Representation } from '../src/main/domain/representations/types.ts';

const [evalId, file] = process.argv.slice(2);
const text = readFileSync(file, 'utf8');
const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
const results: { text: string; passed: boolean; evidence: string }[] = [];
const check = (name: string, run: () => [boolean, string]) => {
  try {
    const [passed, evidence] = run();
    results.push({ text: name, passed, evidence });
  } catch (e) {
    results.push({ text: name, passed: false, evidence: String((e as Error).message) });
  }
};
const value = (e: Expected) =>
  'value' in e ? e.value : 'count' in e ? `count ${e.count}` : 'ids' in e ? `ids ${e.ids}` : '';
let raw: { representation?: Representation } = {};
check('The answer is JSON with a representation', () => {
  raw = JSON.parse(json);
  return [!!raw.representation?.template && !!raw.representation?.values, Object.keys(raw).join(', ')];
});
const task = (() => {
  try {
    return cleanTask({ question: ['?'], ...raw });
  } catch {
    return null;
  }
})();
check('The app accepts the template (kind representation)', () => [
  task?.kind === 'representation',
  String(task?.kind),
]);
check('No SVG, HTML or script', () => [!/<svg|<script|<div|javascript:/i.test(text), 'searched the answer']);
const scene = task?.representation ? resolveRepresentation(task.representation) : null;
const expected = scene ? scene.fields.map((f) => value(f.expected)) : [];
if (evalId === '1') {
  check('Answers are 2.7, 3.2, 4.5, 5.3, 6.9', () => [
    JSON.stringify(expected) === '[2.7,3.2,4.5,5.3,6.9]',
    JSON.stringify(expected),
  ]);
  check('66 ticks crossing one axis', () => {
    const ticks = scene!.items.filter((p) => p.kind === 'line' && p.from[0] === p.to[0]);
    const xs = new Set(ticks.map((t) => (t.kind === 'line' ? t.from[0] : 0)));
    return [xs.size >= 66 && xs.size <= 72, `${xs.size} vertical line positions`];
  });
  check('Numbers only at 1 to 7 (plus the printed example)', () => {
    const labels = scene!.items.flatMap((p) => (p.kind === 'text' ? [p.text] : []));
    return [
      ['1', '2', '3', '4', '5', '6', '7'].every((n) => labels.includes(n)) && labels.length <= 9,
      labels.join(' '),
    ];
  });
}
if (evalId === '2') {
  check('Answers 19, 16, 35', () => [
    JSON.stringify([...expected].sort()) === JSON.stringify([16, 19, 35].sort()),
    JSON.stringify(expected),
  ]);
  check('Other bottom values give 8, 7, 15', () => {
    const values = Object.fromEntries(
      Object.entries(task!.representation!.values).map(([k, v]) => [k, Array.isArray(v) ? [3, 5, 2] : v]),
    );
    const s = resolveRepresentation({ template: task!.representation!.template, values });
    const got = s.fields.map((f) => value(f.expected));
    return [JSON.stringify([...got].sort()) === JSON.stringify([15, 7, 8].sort()), JSON.stringify(got)];
  });
}
if (evalId === '3') {
  check('One regions answer with 8 shapes and count 3', () => {
    const f = scene!.fields.find((x) => x.shape.kind === 'regions');
    const ok =
      !!f &&
      f.shape.kind === 'regions' &&
      f.shape.shapes.length === 8 &&
      f.expected.kind === 'regions-count' &&
      f.expected.count === 3;
    return [
      ok,
      f ? `${f.shape.kind === 'regions' ? f.shape.shapes.length : 0} shapes, ${f.expected.kind}` : 'no regions',
    ];
  });
  check('Any three pieces are right', () => [
    !!scene && checkFigure(scene, JSON.stringify({ [scene.fields[0].id]: [1, 4, 6] })).ok,
    'pieces 1, 4, 6',
  ]);
}
console.log(
  JSON.stringify(
    { expectations: results, summary: { passed: results.filter((r) => r.passed).length, total: results.length } },
    null,
    2,
  ),
);
