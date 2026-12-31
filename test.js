'use strict';
const assert = require('node:assert');
const D = require('./engine.js');

global.window = {};
require('./patterns.js');

function run(cells, walls) {
  const field = D.emptyField();
  const wallMap = new Uint8Array(D.SIZE * D.SIZE);
  const place = (text, put) => text.split(' ').filter(Boolean).forEach((pair) => put(D.index(...pair.split(',').map(Number))));
  place(cells, (i) => { field[i] = 0; });
  place(walls, (i) => { wallMap[i] = 1; });
  return D.run(field, wallMap);
}

assert.strictEqual(run('5,5', '').result, 'dead', 'a lone cell dies');
assert.strictEqual(run('5,5 5,6 6,5 6,6', '').steps, 61, 'a still square dies of age');
assert.strictEqual(run('2,-1 2,0 2,1', '').mana, 0, 'a cell born on the first step gives nothing');

const known = run('-5,8 -4,7 -4,8 -3,6 -3,8 5,-8 4,-7 4,-8 3,-6 3,-8', '');
assert.deepStrictEqual([known.steps, known.rawMana, known.mana], [56, 50400, 50000], 'the pattern measured in the game');

for (const pattern of global.window.DandelifeonPatterns) {
  const outcome = run(pattern.cells, pattern.walls);
  assert.deepStrictEqual([outcome.steps, outcome.mana], [pattern.steps, pattern.mana], pattern.name);
}
console.log('ok');
