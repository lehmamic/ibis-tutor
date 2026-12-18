import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KidError } from '../KidError.ts';
import { cleanHomework, homeworkTitle } from './cleanHomework.ts';

const question = (text: string) => cleanHomework({ tasks: [{ question: text }] }).tasks[0].question;

test('only the known fields are kept: no solution, check, explanation or correction', () => {
  const task = {
    n: '3a',
    question: '3.4 + 2.75 =',
    reading: 'inferred',
    readingNote: 'Komma schlecht lesbar',
    work: '3.4 + 2.75 = 5.79',
    file: 'blatt.jpg',
    solutions: ['6.15'],
    check: { way: 'reverse', result: '6.15' },
    explain: '6.15',
    correction: '6.15',
    hint: '6.15',
  };
  const reading = cleanHomework({ tasks: [task], words: [{ question: 'a', answer: '6.15' }] }, ['blatt.jpg']);
  assert.deepEqual(reading, {
    tasks: [
      {
        n: '3a',
        question: '3.4 + 2.75 =',
        reading: 'inferred',
        readingNote: 'Komma schlecht lesbar',
        work: '3.4 + 2.75 = 5.79',
        file: 'blatt.jpg',
      },
    ],
  });
});

test('a result after the last = is cut, also with a unit and on every line', () => {
  assert.equal(question('3.4 + 2.75 = 6.15'), '3.4 + 2.75 =');
  assert.equal(question("1'200 m + 300 m = 1'500 m."), "1'200 m + 300 m =");
  assert.equal(question('3 x 4 = 12'), '3 x 4 =');
  assert.equal(question('a) 3 + 4 = 7\nb) 5 + 6 = 11'), 'a) 3 + 4 =\nb) 5 + 6 =');
});

test('every result in a line is cut, also with a remainder, a long unit or x between quantities', () => {
  assert.equal(question('3 + 4 = 7; 5 + 6 = 11'), '3 + 4 =; 5 + 6 =');
  assert.equal(question('a) 3 + 4 = 7 b) 5 + 6 = 11'), 'a) 3 + 4 = b) 5 + 6 =');
  assert.equal(question('3 + 4 = 7, 5 + _ = 11'), '3 + 4 =, 5 + _ = 11');
  assert.equal(question('7 : 2 = 3 R 1'), '7 : 2 =');
  assert.equal(question('7 : 2 = 3, Rest 1'), '7 : 2 =');
  assert.equal(question('3.40 Franken + 2.75 Franken = 6.15 Franken'), '3.40 Franken + 2.75 Franken =');
  assert.equal(question('3 cm x 4 cm = 12 cm²'), '3 cm x 4 cm =');
  assert.equal(question('A = 3 cm · 4 cm = 12 cm² = 0.12 dm²'), 'A = 3 cm · 4 cm =');
  assert.equal(question('(3 + 4) · 2 = 14'), '(3 + 4) · 2 =');
  assert.equal(question('1/2 + 3/4 = 1 1/4'), '1/2 + 3/4 =');
  assert.equal(question('1 000 m + 500 m = 1 500 m'), '1 000 m + 500 m =');
  assert.equal(question('12.50 Fr. + 3 Fr. = 15.50 Fr.'), '12.50 Fr. + 3 Fr. =');
  assert.equal(question('2 h 30 min + 45 min = 3 h 15 min'), '2 h 30 min + 45 min =');
  assert.equal(question('6 km/h · 2 h = 12 km'), '6 km/h · 2 h =');
  assert.equal(question('3² + 4² = 25'), '3² + 4² =');
  assert.equal(question('24 + 36 = 20 + 40 = 60'), '24 + 36 = 20 + 40 =');
});

test('a result that belongs to the exercise stays', () => {
  for (const given of [
    'Rechteck: Länge = 12 cm, Breite = 5 cm',
    'a = 5 cm',
    '2y = 8',
    '2y + 3 = 11',
    'y + 3 + 4 = 12',
    '1 km = 1000 m',
    '? + 5 = 12',
    '7 · _ = 56',
    '□ : 4 = 8',
    'x + 5 = 12',
    '3x + 2 = 11',
    '24 = 3 · 8',
    '1 m = 100 cm. Wie viele cm sind 3 m?',
  ])
    assert.equal(question(given), given);
});

test('private details are removed from title, exercise and work', () => {
  const reading = cleanHomework({
    tasks: [{ question: 'Name: Mia Muster; Klasse: 5b\nRechne 3 + 4 =', work: 'Name: Mia\n3 + 4 = 8' }],
  });
  assert.equal(reading.tasks[0].question, 'Rechne 3 + 4 =');
  assert.equal(reading.tasks[0].work, '3 + 4 = 8');
  assert.equal(homeworkTitle('Klasse: 5b, Dezimalzahlen'), 'Dezimalzahlen');
});

test('what nobody vouched for is unsure, a missing number is counted, an unknown file is dropped', () => {
  assert.deepEqual(cleanHomework({ tasks: [{ question: '3 + 4 =', file: '../x.jpg' }] }, ['a.jpg']).tasks, [
    { n: '1', question: '3 + 4 =', reading: 'unsure' },
  ]);
});

test('a photo without an exercise asks for a new one', () => {
  for (const answer of [{}, { tasks: [] }, { tasks: [{ question: ' ' }, null, 'x'] }])
    assert.throws(() => cleanHomework(answer), KidError);
});
