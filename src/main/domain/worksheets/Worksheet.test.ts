import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MATH_READ, sheetTask, wrongMathSheet } from '../../../../test/fakes/worksheets.ts';
import { eventText } from '../../application/conversation/eventText.ts';
import { KidError } from '../KidError.ts';
import { cleanTemplate } from '../representations/template.ts';
import type { WorksheetDiagnosed } from './events.ts';
import type { WorksheetRecord } from './types.ts';
import { checkTitle, freeCode, mathMistakes, scansOf, Worksheet } from './Worksheet.ts';

const KID = 'kim';

const record = (over: Partial<WorksheetRecord> = {}): Omit<WorksheetRecord, 'status'> => ({
  id: 'ws-1',
  code: 'A2B',
  subject: 'fr',
  title: 'Blatt',
  test: false,
  tasks: [1, 2, 3, 4].map((i) => sheetTask(i)),
  created: '2026-12-07T10:00:00.000Z',
  ...over,
});

test('a sheet has 4 to 60 tasks and tells Ibis it was made', () => {
  assert.throws(() => Worksheet.create(KID, record({ tasks: [sheetTask(1)] })), /4 to 60 tasks \(now 1\)/);
  assert.throws(
    () => Worksheet.create(KID, record({ tasks: Array.from({ length: 61 }, (_, i) => sheetTask(i)) })),
    /4 to 60/,
  );
  const sheet = Worksheet.create(KID, record({ stepId: 's-1' }));
  assert.equal(sheet.state.status, 'created');
  const events = sheet.takeEvents();
  assert.deepEqual(events, [{ type: 'WorksheetMade', sheetId: 'ws-1', code: 'A2B', title: 'Blatt', stepId: 's-1' }]);
  assert.ok(eventText(events[0]));
});

test('a sheet clips its title and focus and drops blank focus items, whoever made it', () => {
  const sheet = Worksheet.create(
    KID,
    record({ title: 'T'.repeat(90), focus: ['F'.repeat(120), '  ', ...Array.from({ length: 12 }, (_, i) => `f${i}`)] }),
  );
  assert.equal(sheet.state.title.length, 80);
  assert.equal(sheet.state.focus?.length, 10);
  assert.equal(sheet.state.focus?.[0].length, 60);
  assert.equal(sheet.state.focus?.[1], 'f0');
  assert.equal(Worksheet.create(KID, record({ focus: [' ', ''] })).state.focus, undefined);
});

test('a sheet mixes the answers of its choice tasks once, and the right text counts at its new place', () => {
  const pick = {
    ...sheetTask(4),
    kind: 'choice' as const,
    question: ['Welche?'],
    choices: ['mes', 'mon', 'ma'],
    solutions: ['mes'],
  };
  const tasks = [sheetTask(1), sheetTask(2), sheetTask(3), pick];
  const sheet = Worksheet.create(KID, record({ tasks }), () => 0);
  assert.deepEqual(sheet.state.tasks[3].choices, ['mon', 'ma', 'mes']);
  assert.deepEqual(sheet.state.tasks.slice(0, 3), tasks.slice(0, 3));
  assert.deepEqual(pick.choices, ['mes', 'mon', 'ma']);
  const items = sheet.read({ items: [{ n: 4, read: 'mes' }] });
  assert.equal(items[3].correct, true);
  assert.equal(sheet.read({ items: [{ n: 4, read: 'mon' }] })[3].correct, false);
});

test('a code no other sheet has, without letters that look alike', () => {
  let n = 0;
  const seq = [0, 0, 0, 0.99, 0.99, 0.99];
  const code = freeCode(new Set(['AAA']), () => seq[n++ % seq.length]);
  assert.equal(code, '999');
  assert.doesNotMatch(freeCode(new Set()), /[IO01]/);
});

test('a sheet is given back once; a checked one or one in the check is an error the kid sees', () => {
  const sheet = Worksheet.restore(KID, { ...record(), status: 'created' });
  sheet.giveBack(['ws-1-scan.jpg', 'ws-1-scan-2.jpg']);
  assert.equal(sheet.state.status, 'returned');
  assert.deepEqual(scansOf(sheet.state), ['ws-1-scan.jpg', 'ws-1-scan-2.jpg']);
  assert.throws(
    () => sheet.giveBack(['x.jpg']),
    (e: unknown) => e instanceof KidError && e.message === 'Ibis prüft dieses Blatt gerade.',
  );
  const checked = Worksheet.restore(KID, { ...record(), status: 'checked' });
  assert.throws(() => checked.giveBack(['x.jpg']), { message: 'Dieses Blatt ist schon geprüft.' });
});

test('a failed check lets the kid give the sheet back again; a checked sheet stays checked', () => {
  const sheet = Worksheet.restore(KID, { ...record(), status: 'returned', scans: ['ws-1-scan.jpg'] });
  assert.deepEqual(sheet.checkFailed('Das Foto ist unscharf.'), { dropped: ['ws-1-scan.jpg'] });
  assert.equal(sheet.state.status, 'created');
  assert.deepEqual(scansOf(sheet.state), []);
  const [event] = sheet.takeEvents();
  assert.equal(event.type, 'WorksheetCheckFailed');
  assert.ok(eventText(event));
  const checked = Worksheet.restore(KID, { ...record(), status: 'checked' });
  assert.deepEqual(checked.checkFailed('x'), { dropped: [] });
  assert.equal(checked.state.status, 'checked');
  assert.deepEqual(checked.takeEvents(), []);
});

test('a checked sheet counts without the unsure items, and the kid clarifies one later', () => {
  const sheet = Worksheet.restore(KID, { ...record(), status: 'returned' });
  const items = sheet.read({
    code: 'a2b',
    items: [
      { n: 1, read: 'mot1' },
      { n: 2, read: 'nein' },
      { n: 3, read: '?', unsure: true },
    ],
  });
  assert.deepEqual(
    items.map((i) => i.correct),
    [true, false, null, null],
  );
  const session = sheet.session(items, '2026-12-07T10:00:00.000Z', 'tp-a');
  assert.deepEqual([session.mode, session.total, session.correct, session.topicId], ['worksheet', 2, 1, 'tp-a']);
  const count = sheet.recordCheck(items, 's.json', { id: 's-1', title: 'Üben' });
  assert.deepEqual(count, { right: 1, total: 2, unsure: [3, 4], title: 'Blatt A2B: 1 von 2 richtig, 2 unklar' });
  const [event] = sheet.takeEvents();
  assert.deepEqual(event, {
    type: 'WorksheetChecked',
    sheetId: 'ws-1',
    code: 'A2B',
    right: 1,
    total: 2,
    unsure: [3, 4],
    step: { id: 's-1', title: 'Üben' },
  });
  assert.ok(eventText(event));
  assert.deepEqual(sheet.clarify(3, true), {
    topic: 'Familie',
    level: 1,
    correct: true,
    attempts: 1,
    tag: undefined,
    taskId: 't-3',
    n: 3,
  });
  assert.throws(() => sheet.clarify(3, false), /Task 3 is not unsure/);
  assert.throws(() => Worksheet.restore(KID, { ...record(), status: 'created' }).clarify(1, true), /unchecked/);
});

test('a small form slip on a sheet counts as right, keeps its tag and note, and Ibis hears about it', () => {
  const tasks = [
    sheetTask(1, { solutions: ["l'oncle"] }),
    sheetTask(2, { solutions: ['Bonjour, Paul.'], strict: ['punctuation'] }),
    sheetTask(3, { solutions: ['Hund'], subject: 'de' }),
    sheetTask(4),
  ];
  const sheet = Worksheet.restore(KID, { ...record({ tasks }), status: 'returned' });
  const items = sheet.read({
    items: [
      { n: 1, read: "l' oncle" },
      { n: 2, read: 'Bonjour Paul' },
      { n: 3, read: 'hund' },
      { n: 4, read: 'mot4' },
    ],
  });
  assert.deepEqual(
    items.map((i) => [i.correct, i.tag, i.note]),
    [
      [true, 'Form: Leerschlag', 'Achte noch auf die Leerschläge.'],
      [false, 'Satzzeichen', undefined],
      [false, 'Gross/klein', undefined],
      [true, undefined, undefined],
    ],
  );
  const session = sheet.session(items, '2026-12-10T10:00:00.000Z', undefined);
  assert.deepEqual(session.tasks[0], {
    topic: 'Familie',
    level: 1,
    correct: true,
    attempts: 1,
    tag: 'Form: Leerschlag',
    taskId: 't-1',
    n: 1,
  });
  sheet.recordCheck(items, 's.json');
  const [event] = sheet.takeEvents();
  assert.deepEqual((event as { formNotes?: unknown }).formNotes, [{ n: 1, note: 'Achte noch auf die Leerschläge.' }]);
  assert.match(eventText(event) ?? '', /Task 1 counted as right with a small form slip/);
});

test('a figure read as a JSON object counts like the same JSON as text', () => {
  const representation = {
    template: cleanTemplate({
      name: 'T',
      size: [40, 20],
      alt: 'Bild',
      draw: [{ type: 'line', from: [0, 10], to: [40, 10] }],
      answers: [{ type: 'input', id: 'a', at: [20, 5], kind: 'number', answer: '2 * 3' }],
    }),
    values: {},
  };
  const figure = sheetTask(1, { kind: 'representation', solutions: ['a = 6'], representation });
  const sheet = Worksheet.restore(KID, {
    ...record({ tasks: [figure, ...[2, 3, 4].map((i) => sheetTask(i))] }),
    status: 'returned',
  });
  const [first] = sheet.read({ code: 'A2B', items: [{ n: 1, read: { a: '6' } }] });
  assert.deepEqual([first.read, first.correct], ['{"a":"6"}', true]);
});

const MATHS = { id: 'ma', name: 'Mathe' };
const checkedMaths = () => {
  const sheet = Worksheet.restore(KID, wrongMathSheet());
  const items = sheet.read(MATH_READ);
  sheet.recordCheck(items, 'session.json');
  sheet.takeEvents();
  return sheet;
};

test('the way a task was worked out is kept and cut, and never changes the verdict', () => {
  const sheet = Worksheet.restore(KID, wrongMathSheet());
  const [first, second] = sheet.read({
    items: [
      { n: 1, read: '35', work: ' 42 − 17 = 25 ' },
      { n: 2, read: '25', work: 'x'.repeat(400) },
    ],
  });
  assert.deepEqual([first.correct, first.work], [false, '42 − 17 = 25']);
  assert.deepEqual([second.correct, second.work?.length], [true, 300]);
});

test('only wrong tasks with an answer are diagnosed; the label becomes the tag and Ibis is told', () => {
  const sheet = checkedMaths();
  const found = sheet.diagnose(
    {
      items: [
        { n: 1, label: 'regrouping', step: '40 − 10 statt 30 − 10' },
        { n: 2, label: 'facts', step: 'richtig gelöst' },
        { n: 3, label: 'facts', step: 'leer' },
        { n: 4, label: 'magic', step: 'x' },
        { n: 9, label: 'facts', step: 'gibt es nicht' },
        null,
      ],
    },
    MATHS,
  );
  assert.deepEqual(
    found.map((f) => f.n),
    [1],
  );
  const { check, diagnosed } = sheet.state;
  assert.equal(diagnosed, true);
  assert.deepEqual([check![0].tag, check![0].correct], ['Übertrag', false]);
  assert.deepEqual(
    check!.map((i) => !!i.diagnosis),
    [true, false, false, false],
  );
  const [event] = sheet.takeEvents();
  assert.deepEqual(event, {
    type: 'WorksheetDiagnosed',
    sheetId: 'ws-m',
    code: 'M2B',
    found: [{ n: 1, label: 'regrouping' }],
  });
});

test('a sheet is diagnosed once, also when the answer had nothing usable', () => {
  const sheet = checkedMaths();
  assert.deepEqual(sheet.diagnose('nonsense', MATHS), []);
  assert.equal(sheet.state.diagnosed, true);
  assert.deepEqual(sheet.takeEvents(), []);
  assert.deepEqual(sheet.diagnose({ items: [{ n: 1, label: 'units', step: 'x' }] }, MATHS), []);
});

test('Ibis gets at most five mistakes in one short sentence', () => {
  const found = Array.from({ length: 5 }, (_, i) => ({ n: i + 16, label: 'unequalParts' as const }));
  const text = eventText({
    type: 'WorksheetDiagnosed',
    sheetId: 'ws-123e4567-e89b-12d3-a456-426614174000',
    code: 'M2B',
    found,
  } as WorksheetDiagnosed)!;
  assert.ok(text.length <= 300, String(text.length));
  assert.match(text, /task 16 unequalParts/);
});

test('the check title names the sheet, the count and only unclear items that exist', () => {
  assert.equal(checkTitle('A2B', { right: 3, total: 4, unsure: [] }), 'Blatt A2B: 3 von 4 richtig');
  assert.equal(checkTitle('A2B', { right: 3, total: 4, unsure: [5] }), 'Blatt A2B: 3 von 4 richtig, 1 unklar');
});

const checked = (over: Partial<WorksheetRecord> = {}) => {
  const sheet = Worksheet.restore(KID, { ...record(), status: 'returned', scans: ['ws-1-scan.jpg'], ...over });
  const items = sheet.read({
    items: [
      { n: 1, read: 'mot1' },
      { n: 2, read: 'x' },
    ],
  });
  sheet.recordCheck(items, 'session.json');
  sheet.takeEvents();
  return sheet;
};

test('a task number Claude found on no photo is missing, not just unsure', () => {
  const sheet = Worksheet.restore(KID, { ...record(), status: 'returned' });
  const items = sheet.read({
    items: [
      { n: 1, read: 'mot1' },
      { n: 2, read: '?', unsure: true },
    ],
  });
  assert.deepEqual(
    items.map((i) => [i.n, i.correct, i.missing]),
    [
      [1, true, undefined],
      [2, null, undefined],
      [3, null, true],
      [4, null, true],
    ],
  );
});

test('a sheet is marked printed once and cannot be removed while Ibis reads it', () => {
  const sheet = Worksheet.create(KID, record());
  sheet.markPrinted('2026-12-08T10:00:00.000Z');
  sheet.markPrinted('2026-12-09T10:00:00.000Z');
  assert.equal(sheet.state.printedAt, '2026-12-08T10:00:00.000Z');
  sheet.ensureRemovable();
  sheet.giveBack(['ws-1-scan.jpg']);
  assert.throws(() => sheet.ensureRemovable(), KidError);
});

test('added pages are read only for missing tasks and keep what was judged before', () => {
  const sheet = checked();
  assert.deepEqual(sheet.missingTasks, [3, 4]);
  sheet.addPages(['ws-1-scan-2.jpg']);
  assert.throws(() => sheet.ensureRemovable(), KidError);
  const { items, tasks } = sheet.readAdded({
    items: [
      { n: 1, read: 'anders' },
      { n: 3, read: 'mot3' },
    ],
  });
  assert.deepEqual(
    items.map((i) => [i.n, i.correct]),
    [[3, true]],
  );
  assert.deepEqual(
    tasks.map((t) => t.n),
    [3],
  );
  const s = sheet.state;
  assert.deepEqual(
    [s.check![0].read, s.adding, s.scans, sheet.missingTasks],
    ['mot1', undefined, ['ws-1-scan.jpg', 'ws-1-scan-2.jpg'], [4]],
  );
  const [event] = sheet.takeEvents();
  assert.deepEqual([event.type, (event as { added?: true }).added], ['WorksheetChecked', true]);
  assert.ok(eventText(event));
});

test('added pages need missing tasks, and a failed read drops only the added photos', () => {
  const sheet = checked();
  assert.throws(() => sheet.readAdded({ items: [] }), /No added photos/);
  sheet.addPages(['ws-1-scan-2.jpg']);
  assert.throws(() => sheet.readAdded({ items: [{ n: 1, read: 'mot1' }] }), KidError);
  assert.deepEqual(sheet.checkFailed('unscharf'), { dropped: ['ws-1-scan-2.jpg'] });
  assert.deepEqual(
    [sheet.state.status, sheet.state.adding, sheet.state.scans],
    ['checked', undefined, ['ws-1-scan.jpg']],
  );
  const full = Worksheet.restore(KID, { ...record(), status: 'returned' });
  full.recordCheck(full.read({ items: [1, 2, 3, 4].map((n) => ({ n, read: 'mot' + n })) }), 's.json');
  assert.throws(() => full.addPages(['x.jpg']), /fehlt keine Aufgabe/);
});

test('the kid types what is on the sheet and the sheet judges it', () => {
  const sheet = checked();
  assert.equal(sheet.correctReading(3, ' mot3 ').correct, true);
  assert.equal(sheet.correctReading(4, 'faux').correct, false);
  assert.deepEqual(
    sheet.state.check!.slice(2).map((i) => [i.read, i.correct, i.missing]),
    [
      ['mot3', true, undefined],
      ['faux', false, undefined],
    ],
  );
  assert.throws(() => sheet.correctReading(1, 'mot1'), /schon geprüft/);
  const events = sheet.takeEvents();
  assert.deepEqual(
    events.map((e) => e.type),
    ['WorksheetReadingCorrected', 'WorksheetReadingCorrected'],
  );
  assert.ok(eventText(events[0]));
});

test('a wrong task on an added photo is diagnosed too, and a finished diagnosis stays', () => {
  const sheet = Worksheet.restore(KID, { ...wrongMathSheet(), status: 'returned' });
  const first = {
    items: [
      { n: 1, read: '35' },
      { n: 2, read: '25' },
      { n: 3, read: '27' },
    ],
  };
  sheet.recordCheck(sheet.read(first), 's.json');
  const diagnosis = { label: 'regrouping', step: '40 − 10' };
  sheet.diagnose({ items: [{ n: 1, ...diagnosis }] }, MATHS);
  assert.deepEqual(mathMistakes(sheet.state, MATHS), []);
  sheet.addPages(['ws-m-scan-2.jpg']);
  sheet.readAdded({ items: [{ n: 4, read: '55' }] });
  assert.equal(sheet.state.diagnosed, undefined);
  assert.deepEqual(
    mathMistakes(sheet.state, MATHS).map(({ item }) => item.n),
    [4],
  );
  assert.deepEqual(sheet.state.check![0].diagnosis, diagnosis);
});
