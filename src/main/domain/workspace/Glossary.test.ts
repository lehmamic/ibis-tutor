import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Glossary } from './Glossary.ts';

const NOW = '2026-12-10T08:00:00.000Z';
const begleiter = { term: 'Begleiter', definition: 'Das Wort vor einem Nomen.', evidence: 'Session 3: «le» erklärt' };

test('a term needs evidence, is unique in its subject and may not be a vocabulary word', () => {
  const g = Glossary.restore('kim', []);
  assert.throws(() => g.add('fr', { ...begleiter, evidence: '' }, { id: 'gl-1', now: NOW }, []), /evidence/);
  g.add('fr', begleiter, { id: 'gl-1', now: NOW }, ['la famille', 'die Familie']);
  assert.throws(() => g.add('fr', { ...begleiter, term: 'begleiter' }, { id: 'gl-2', now: NOW }, []), /already/);
  g.add('de', begleiter, { id: 'gl-3', now: NOW }, []);
  assert.throws(
    () => g.add('fr', { ...begleiter, term: 'La famille' }, { id: 'gl-4', now: NOW }, ['la famille']),
    /Voci are not glossary terms/,
  );
  assert.deepEqual(
    g.list('fr').map((t) => t.id),
    ['gl-1'],
  );
});

test('terms differ by accents but not by case', () => {
  const g = Glossary.restore('kim', []);
  const ete = { ...begleiter, term: 'été' };
  g.add('fr', ete, { id: 'gl-1', now: NOW }, []);
  g.add('fr', { ...ete, term: 'ete' }, { id: 'gl-2', now: NOW }, []);
  assert.throws(() => g.add('fr', { ...ete, term: 'Été' }, { id: 'gl-3', now: NOW }, []), /already/);
});

test('a term is updated in parts and removed', () => {
  const g = Glossary.restore('kim', []);
  g.add('fr', { ...begleiter, avoid: ['Artikelwort'] }, { id: 'gl-1', now: NOW }, []);
  const changed = g.update('gl-1', { definition: 'Steht vor dem Nomen: le, la, les.' }, 'later', []);
  assert.deepEqual(
    [changed.term, changed.definition, changed.avoid, changed.updated],
    ['Begleiter', 'Steht vor dem Nomen: le, la, les.', ['Artikelwort'], 'later'],
  );
  assert.throws(() => g.update('gl-9', {}, 'later', []), /Unknown glossary term/);
  g.remove('gl-1');
  assert.deepEqual(g.toFiles().glossary, []);
});
