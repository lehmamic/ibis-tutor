import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkAnswer, checkNumber, checkWord, simplify } from './checkAnswer.ts';

const fr = { subject: 'fr' },
  de = { subject: 'de' };

test('checkWord recognises typical mistakes', () => {
  assert.equal(checkWord('le frére', ['le frère'], fr).tag, 'Akzent');
  assert.equal(checkWord('la grand mère', ['la grand-mère'], fr).tag, 'Bindestrich');
  assert.equal(checkWord('frère', ['le frère'], fr).tag, 'Begleiter fehlt');
  assert.equal(checkWord('mon cousine', ['ma cousine'], fr).tag, 'Begleiter verwechselt');
  assert.equal(checkWord('la cousinne', ['la cousine'], fr).tag, 'Rechtschreibung');
  assert.equal(checkWord('le chat', ['la mère'], fr).tag, 'Wort');
  assert.equal(checkWord('la maman', ['la mère', 'la maman'], fr).ok, true);
});

test('an answer that is exactly right, or differs only in the kind of apostrophe or outer spaces, has no note', () => {
  for (const answer of ["l'oncle", 'l’oncle', ' l`oncle ']) {
    const r = checkWord(answer, ["l'oncle"], fr);
    assert.deepEqual([r.ok, r.note, r.tag], [true, undefined, undefined], answer);
  }
});

test('a small form slip counts as right and says what to watch', () => {
  const cases: [string, string, string, string][] = [
    ["l' oncle", "l'oncle", 'Form: Leerschlag', 'Achte noch auf die Leerschläge.'],
    ['la  sœur', 'la sœur', 'Form: Leerschlag', 'Achte noch auf die Leerschläge.'],
    ['Bonjour Paul', 'Bonjour, Paul.', 'Form: Satzzeichen', 'Achte noch auf die Satzzeichen.'],
    ['la soeur', 'la sœur', 'Form: œ', 'Achte noch auf das œ (o und e zusammen).'],
    ['bonjour !', 'Bonjour !', 'Form: Grossbuchstabe', 'Achte noch auf den Grossbuchstaben am Satzanfang.'],
    ['Ça va ?', 'Ça va?', 'Form: Leerschlag', 'Achte noch auf die Leerschläge.'],
    ['Bonjour , Paul.', 'Bonjour, Paul.', 'Form: Leerschlag', 'Achte noch auf die Leerschläge.'],
    ['Bonjour Paul Ça va', 'Bonjour, Paul. Ça va?', 'Form: Satzzeichen', 'Achte noch auf die Satzzeichen.'],
  ];
  for (const [answer, solution, tag, note] of cases) {
    const r = checkWord(answer, [solution], fr);
    assert.deepEqual([r.ok, r.tag, r.note], [true, tag, note], answer);
  }
  const two = checkWord("j' ai une soeur", ["J'ai une sœur."], fr);
  assert.equal(two.ok, true);
  assert.equal(
    two.note,
    'Achte noch auf das œ (o und e zusammen), die Leerschläge, die Satzzeichen und den Grossbuchstaben am Satzanfang.',
  );
});

test('the diff shows the answer next to the right spelling with the differing spot marked', () => {
  assert.deepEqual(checkWord("l' oncle", ["l'oncle"], fr).diff, {
    given: [{ text: "l'" }, { text: ' ', mark: true }, { text: 'oncle' }],
    expected: [{ text: "l'oncle" }],
  });
});

test('a missing apostrophe is a real mistake', () => {
  for (const answer of ['l oncle', 'loncle']) {
    const r = checkWord(answer, ["l'oncle"], fr);
    assert.deepEqual([r.ok, r.tag], [false, 'Apostroph'], answer);
    assert.match(r.hint ?? '', /Apostroph/);
  }
});

test('a missing capital at a sentence start the solution has is a form slip, also after a missing full stop', () => {
  const r = checkWord('Bonjour Paul ça va', ['Bonjour, Paul. Ça va?'], fr);
  assert.equal(r.ok, true);
  assert.equal(r.note, 'Achte noch auf die Satzzeichen und den Grossbuchstaben am Satzanfang.');
});

test('wrong case is a real mistake, in German everywhere and elsewhere inside a sentence', () => {
  for (const [answer, solution, rules] of [
    ['hund', 'Hund', de],
    ['Der hund bellt', 'Der Hund bellt', de],
    ['der Hund', 'Der Hund', de],
    ["J'aime paris", "J'aime Paris", fr],
    ['paris', 'Paris', fr],
    ['bonjour', 'Bonjour', fr],
    ['Der Hund', 'der Hund', de],
    ['La mère', 'la mère', fr],
  ] as const) {
    const r = checkWord(answer, [solution], rules);
    assert.deepEqual([r.ok, r.tag], [false, 'Gross/klein'], answer);
  }
});

test('the case hint names the rule that was really broken', () => {
  const noun = 'Fast! Achte auf Gross- und Kleinschreibung: Nomen schreibt man gross.',
    sentenceStart = 'Fast! Am Satzanfang schreibt man gross.',
    neutral = 'Fast! Achte auf Gross- und Kleinschreibung.';
  for (const [answer, solution, rules, hint] of [
    ['hund', 'Hund', de, noun],
    ['der Hund', 'Der Hund', de, sentenceStart],
    ['ich bin hier', 'Ich bin hier.', de, sentenceStart],
    ['DER HUND', 'der Hund', de, neutral],
    ['Der Hund', 'der Hund', de, neutral],
    ['paris', 'Paris', fr, neutral],
  ] as const)
    assert.equal(checkWord(answer, [solution], rules).hint, hint, answer);
});

test('a task that practises a form counts exactly that slip as a mistake', () => {
  const strict = { ...fr, strict: ['punctuation' as const] };
  const r = checkWord('Bonjour Paul', ['Bonjour, Paul.'], strict);
  assert.deepEqual([r.ok, r.tag], [false, 'Satzzeichen']);
  assert.ok(r.hint);
  const spacing = checkWord("l' oncle", ["l'oncle"], strict);
  assert.deepEqual([spacing.ok, spacing.tag], [true, 'Form: Leerschlag']);
  for (const [answer, solution] of [
    ['Ça va ?', 'Ça va?'],
    ['Bonjour , Paul.', 'Bonjour, Paul.'],
  ]) {
    const r = checkWord(answer, [solution], strict);
    assert.deepEqual([r.ok, r.tag], [true, 'Form: Leerschlag'], answer);
  }
});

test('simplify compares the choices read from a worksheet without case, punctuation or spacing', () => {
  assert.equal(simplify(' Le Chat. '), simplify('le chat'));
  assert.notEqual(simplify('l oncle'), simplify("l'oncle"));
});

test('checkNumber accepts comma and trailing zeros', () => {
  assert.equal(checkNumber('1,40', '1.4').ok, true);
  assert.equal(checkNumber('0.098', '0.1').ok, false);
});

test('the check: a choice is its first solution, a number allows comma and point, a word says what is wrong', () => {
  assert.equal(checkAnswer({ kind: 'choice', solutions: ['b', 'a'] }, 'b').ok, true);
  assert.equal(checkAnswer({ kind: 'choice', solutions: ['b', 'a'] }, 'a').ok, false);
  assert.equal(checkAnswer({ kind: 'number', solutions: ['1.4'] }, '1,40').ok, true);
  assert.equal(checkAnswer({ kind: 'number', solutions: ['1.4'] }, ' 1.4 ').ok, true);
  assert.equal(checkAnswer({ kind: 'number', solutions: ['1.4'] }, '1.5').ok, false);
  const accent = checkAnswer({ kind: 'word', solutions: ['la mère'] }, 'la mere');
  assert.deepEqual([accent.ok, accent.tag], [false, 'Akzent']);
  assert.equal(checkAnswer({ kind: 'word', solutions: ['la mère'] }, 'le mère').tag, 'Begleiter verwechselt');
  assert.equal(checkAnswer({ kind: 'word', subject: 'de', solutions: ['Hund'] }, 'hund').tag, 'Gross/klein');
  const strict = checkAnswer({ kind: 'word', subject: 'fr', strict: ['ligature'], solutions: ['la sœur'] }, 'la soeur');
  assert.deepEqual([strict.ok, strict.tag], [false, 'œ']);
});

test('a missing space after a mark is a spacing slip, not a punctuation slip', () => {
  for (const [answer, solution] of [
    ['Bonjour,Paul.', 'Bonjour, Paul.'],
    ['Ça va?Oui.', 'Ça va? Oui.'],
    ['Bonjour ,Paul.', 'Bonjour, Paul.'],
  ]) {
    const r = checkWord(answer, [solution], fr);
    assert.deepEqual([r.ok, r.tag, r.note], [true, 'Form: Leerschlag', 'Achte noch auf die Leerschläge.'], answer);
  }
  const strictSpacing = checkWord('Bonjour ,Paul.', ['Bonjour, Paul.'], { ...fr, strict: ['spacing'] });
  assert.deepEqual([strictSpacing.ok, strictSpacing.tag], [false, 'Leerschlag']);
  const strictPunctuation = checkWord('Bonjour ,Paul.', ['Bonjour, Paul.'], { ...fr, strict: ['punctuation'] });
  assert.deepEqual([strictPunctuation.ok, strictPunctuation.tag], [true, 'Form: Leerschlag']);
});

test('a point or comma between two digits is part of the number, not a mark', () => {
  assert.equal(checkWord('35 kg', ['3.5 kg']).ok, false);
  assert.equal(checkWord('1000', ['1,000']).ok, false);
  const r = checkWord('3.5 kg.', ['3.5 kg']);
  assert.deepEqual([r.ok, r.tag], [true, 'Form: Satzzeichen']);
});

const RUSSIAN = { tag: 'ru-RU', letters: ['ё', 'й'], form: ['letters' as const], equalLetters: [['е', 'ё']] };

test('equal letters of a profile are a form slip, a real other letter is not', () => {
  const slip = checkWord('ежик', ['ёжик'], { language: RUSSIAN });
  assert.deepEqual([slip.ok, slip.tag], [true, 'Form: Buchstabe']);
  assert.match(slip.note ?? '', /die Buchstaben, die sich ähnlich sind/);
  assert.equal(checkWord('мои', ['мой'], { language: RUSSIAN }).ok, false);
  assert.notEqual(checkWord('мои', ['мой'], { language: RUSSIAN }).tag, 'Akzent');
  assert.equal(checkWord('ежик', ['ёжик'], { language: { tag: 'ru-RU' } }).ok, false);
});

test('a missing accent is a mistake unless the profile calls it a form slip', () => {
  const letters = ['ά', 'ή', 'ό'];
  const mistake = checkWord('το δασος', ['το δάσος'], { language: { tag: 'el-GR', letters } });
  assert.deepEqual([mistake.ok, mistake.tag], [false, 'Akzent']);
  assert.equal(mistake.hint, 'Fast! Nur die Akzente stimmen noch nicht: ά, ή oder ό?');
  const slip = checkWord('το δασος', ['το δάσος'], { language: { tag: 'el-GR', letters, form: ['accent'] } });
  assert.deepEqual([slip.ok, slip.tag], [true, 'Form: Akzent']);
});

test('the articles come from the profile: the first group is the article, the others are named', () => {
  const language = {
    tag: 'el-GR',
    articles: [
      ['ο', 'η', 'το'],
      ['μου', 'σου'],
    ],
  };
  assert.equal(
    checkWord('δάσος', ['το δάσος'], { language }).hint,
    'Das Wort stimmt. Es fehlt noch der Begleiter davor.',
  );
  assert.equal(
    checkWord('δάσος', ['μου δάσος'], { language }).hint,
    'Das Wort stimmt. Es fehlt noch μου oder σου davor.',
  );
  assert.equal(checkWord('η δάσος', ['το δάσος'], { language }).tag, 'Begleiter verwechselt');
});

test('German nouns need their capital by the language of the answer too', () => {
  const language = { tag: 'de-CH', form: ['ligature' as const, 'spacing' as const, 'punctuation' as const] };
  const r = checkWord('der wald', ['der Wald'], { subject: 'fr', language });
  assert.deepEqual([r.ok, r.tag], [false, 'Gross/klein']);
  assert.match(r.hint ?? '', /Nomen/);
});
