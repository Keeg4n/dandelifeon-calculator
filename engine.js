/* Dandelifeon rules as in Botania r1.8-249 for Minecraft 1.7.10. No DOM here, so tests can use it. */
(function (root) {
  'use strict';

  const RANGE = 12;
  const SIZE = 2 * RANGE + 1;
  const MANA_PER_GENERATION = 150;
  const MAX_MANA = 50000;
  const MAX_GENERATIONS = 60;
  const TICKS_PER_STEP = 10;
  const TICKS_PER_HOUR = 72000;
  const STEP_LIMIT = 400;
  const NONE = -1;

  const NEIGHBOURS = [[-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1]];

  const index = (x, z) => (z + RANGE) * SIZE + x + RANGE;
  const inField = (x, z) => Math.abs(x) <= RANGE && Math.abs(z) <= RANGE;
  const isEaten = (x, z) => Math.abs(x) <= 1 && Math.abs(z) <= 1;

  function emptyField() {
    return new Int16Array(SIZE * SIZE).fill(NONE);
  }

  function look(field, x, z) {
    let count = 0;
    let oldest = NONE;
    for (const [dx, dz] of NEIGHBOURS) {
      if (!inField(x + dx, z + dz)) continue;
      const age = field[index(x + dx, z + dz)];
      if (age < 0) continue;
      count++;
      oldest = Math.max(oldest, age);
    }
    return { count, oldest };
  }

  /** Age of the cell after one step of the Game of Life. */
  function nextAge(field, x, z) {
    const age = field[index(x, z)];
    const { count, oldest } = look(field, x, z);
    if (count < 2 || count > 3) return NONE;
    if (age === NONE) return count === 3 ? oldest + 1 : NONE;
    return age + 1;
  }

  /**
   * One step. walls: Uint8Array, 1 where a solid block stands: a cell cannot be born there.
   * The flower eats cells that appear in the 3x3 round it; that clears the whole field.
   */
  function step(field, walls) {
    const next = emptyField();
    const eaten = [];
    const blocked = [];
    for (let z = -RANGE; z <= RANGE; z++) {
      for (let x = -RANGE; x <= RANGE; x++) {
        const age = nextAge(field, x, z);
        if (age === NONE) continue;
        const i = index(x, z);
        if (isEaten(x, z)) {
          if (age > 1) eaten.push({ x, z, age });
          continue;
        }
        const born = field[i] === NONE;
        if (born && walls[i]) blocked.push(i);
        else if (born || age <= MAX_GENERATIONS) next[i] = age;
      }
    }
    if (eaten.length === 0) return { field: next, mana: 0, eaten, blocked };
    const mana = eaten.reduce((sum, cell) => sum + cell.age * MANA_PER_GENERATION, 0);
    return { field: emptyField(), mana: Math.min(MAX_MANA, mana), rawMana: mana, eaten, blocked };
  }

  function count(field) {
    let n = 0;
    for (const age of field) if (age !== NONE) n++;
    return n;
  }

  /** Runs a pattern to its end. result: 'mana', 'dead' or 'endless'. */
  function run(start, walls) {
    let field = start;
    const box = { x0: RANGE, x1: -RANGE, z0: RANGE, z1: -RANGE };
    const frames = [start];
    const usefulWalls = new Set();
    const end = (result, steps, last) => ({
      result, steps, frames, box, usefulWalls,
      mana: last ? last.mana : 0, rawMana: last ? last.rawMana : 0, eaten: last ? last.eaten : [],
    });
    for (let steps = 0; steps <= STEP_LIMIT; steps++) {
      grow(box, field);
      if (count(field) === 0) return end('dead', steps);
      const after = step(field, walls);
      after.blocked.forEach((i) => usefulWalls.add(i));
      field = after.field;
      frames.push(field);
      if (after.mana > 0) return end('mana', steps + 1, after);
    }
    return end('endless', STEP_LIMIT);
  }

  function grow(box, field) {
    for (let z = -RANGE; z <= RANGE; z++) {
      for (let x = -RANGE; x <= RANGE; x++) {
        if (field[index(x, z)] === NONE) continue;
        box.x0 = Math.min(box.x0, x);
        box.x1 = Math.max(box.x1, x);
        box.z0 = Math.min(box.z0, z);
        box.z1 = Math.max(box.z1, z);
      }
    }
  }

  /** Seconds to lay the start cells: a rannuncarpus places one every 10 ticks. */
  const placing = (startCells, placers) => Math.ceil(startCells / placers) * (TICKS_PER_STEP / 20);

  /** seedSpeed: 1 on common ground, 2 on overgrowth seed soil. refill: seconds between the harvest and the next start. */
  function perHour(outcome, startCells, refill, seedSpeed) {
    const cycleTicks = (outcome.steps * TICKS_PER_STEP) / seedSpeed + refill * 20;
    const cycles = TICKS_PER_HOUR / cycleTicks;
    return { cycleSeconds: cycleTicks / 20, cycles, mana: outcome.mana * cycles, cells: startCells * cycles };
  }

  const api = { RANGE, SIZE, NONE, MAX_MANA, index, inField, isEaten, emptyField, step, run, count, placing, perHour };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Dandelifeon = api;
})(typeof self !== 'undefined' ? self : this);
