const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePlayer, parseSegment } = require('../public/parser.js');

test('captain, number and substitutes with |', () => {
  const p = parsePlayer('(C) Gerrard 8 | Reserve 28 | 2nd Reserve 30');
  assert.equal(p.name, 'Gerrard');
  assert.equal(p.number, '8');
  assert.equal(p.captain, true);
  assert.deepEqual(p.subs.map(s => [s.name, s.number]), [['Reserve', '28'], ['2nd Reserve', '30']]);
});

test('substitutes with /', () => {
  const p = parsePlayer('Gerrard / Allen');
  assert.equal(p.name, 'Gerrard');
  assert.equal(p.subs[0].name, 'Allen');
});

test('rating, with dot or comma', () => {
  assert.equal(parseSegment('Gerrard [8.5]').rating, '8.5');
  assert.equal(parseSegment('Gerrard [7,5]').rating, '7.5');
  assert.equal(parseSegment('Gerrard [7,5]').name, 'Gerrard');
});

test('number only, leading number, captain at the end', () => {
  assert.deepEqual([parseSegment('8').name, parseSegment('8').number], ['', '8']);
  assert.deepEqual([parseSegment('8 Gerrard').name, parseSegment('8 Gerrard').number], ['Gerrard', '8']);
  assert.equal(parseSegment('Gerrard (C)').captain, true);
});

test('substitution minute means the player came on', () => {
  const p = parsePlayer("Gerrard | Allen 28 65' | Smicer (90+2')");
  assert.deepEqual(p.subs.map(s => [s.name, s.number, s.minute, s.entered]),
    [['Allen', '28', '65', true], ['Smicer', null, '90+2', true]]);
});

test('without a minute a substitute is a reserve; a lone apostrophe means he came on', () => {
  const p = parsePlayer("Gerrard | Reserve 28 | Allen 30 ' | O'Shea 2");
  assert.deepEqual(p.subs.map(s => [s.name, s.number, s.minute, s.entered]),
    [['Reserve', '28', null, false], ['Allen', '30', null, true], ["O'Shea", '2', null, false]]);
  assert.equal(parseSegment("Allen'").entered, false); // apostrophe glued to a name is part of it
  assert.equal(parseSegment("' Allen").entered, true);
});

test('empty text and empty substitutes', () => {
  const p = parsePlayer('');
  assert.equal(p.name, '');
  assert.deepEqual(parsePlayer('Gerrard |  | ').subs, []);
});
