(function () {
  'use strict';

  const D = window.Dandelifeon;
  const $ = (id) => document.getElementById(id);
  const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  const PLAY_DELAY = 140;

  const MIRRORS = {
    none: (x, z) => [[x, z]],
    turn: (x, z) => [[x, z], [-x, -z]],
    leftRight: (x, z) => [[x, z], [-x, z]],
    upDown: (x, z) => [[x, z], [x, -z]],
  };

  const state = { cells: new Set(), walls: new Set(), tool: 'cell', outcome: null, timer: 0 };
  const squares = [];

  // ---- pattern <-> text ----

  const toHex = (set) => {
    let text = '';
    for (let i = 0; i < D.SIZE * D.SIZE; i += 4) {
      let digit = 0;
      for (let bit = 0; bit < 4; bit++) if (set.has(i + bit)) digit |= 1 << bit;
      text += digit.toString(16);
    }
    return text.replace(/0+$/, '');
  };

  const fromHex = (text) => {
    const set = new Set();
    [...(text || '')].forEach((char, place) => {
      const digit = parseInt(char, 16) || 0;
      for (let bit = 0; bit < 4; bit++) {
        const i = place * 4 + bit;
        if (digit & (1 << bit) && i < D.SIZE * D.SIZE) set.add(i);
      }
    });
    return set;
  };

  const fromPairs = (text) => new Set(text.split(' ').filter(Boolean).map((pair) => D.index(...pair.split(',').map(Number))));

  // ---- counting ----

  function simulate(cells, walls) {
    const field = D.emptyField();
    cells.forEach((i) => { field[i] = 0; });
    const wallMap = new Uint8Array(D.SIZE * D.SIZE);
    walls.forEach((i) => { wallMap[i] = 1; });
    return D.run(field, wallMap);
  }

  const readNumber = (id, least) => Math.max(least, Number($(id).value) || 0);

  function verdict(outcome) {
    if (state.cells.size === 0) return 'Поставь первую клетку или возьми готовый узор снизу.';
    if (outcome.result === 'dead') return `Маны нет: все клетки погибли на шаге ${outcome.steps}, до цветка не дошли.`;
    if (outcome.result === 'endless') return 'Маны нет: узор застыл или ходит по кругу и до цветка не доходит.';
    const lost = outcome.rawMana - outcome.mana;
    const tail = lost > 0 ? ` Ещё ${number.format(lost)} маны пропадает: цветок не вмещает больше.` : '';
    return `Цветок съедает клеток: ${outcome.eaten.length}, каждой ${outcome.steps} шагов.${tail}`;
  }

  function recount() {
    const outcome = simulate(state.cells, state.walls);
    state.outcome = outcome;
    const flowers = readNumber('flowers', 1);
    const refill = D.placing(state.cells.size, readNumber('placers', 1)) + readNumber('spare', 0);
    const hour = D.perHour(outcome, state.cells.size, refill, $('soil').checked ? 2 : 1);
    const works = outcome.result === 'mana';
    const box = outcome.box;

    $('verdict').textContent = verdict(outcome);
    $('mana').textContent = number.format(outcome.mana);
    $('hour').textContent = works ? number.format(hour.mana * flowers) : '0';
    $('steps').textContent = works ? outcome.steps : 'нет';
    $('cycle').textContent = works ? `${hour.cycleSeconds.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} с` : 'нет';
    $('start').textContent = state.cells.size;
    $('cells').textContent = works ? number.format(hour.cells * flowers) : '0';
    $('size').textContent = state.cells.size ? `${box.x1 - box.x0 + 1} x ${box.z1 - box.z0 + 1}` : 'ничего';
    $('walls').textContent = outcome.usefulWalls.size;

    const slider = $('frame');
    slider.max = works ? outcome.steps - 1 : Math.min(outcome.frames.length - 1, 120);
    slider.value = 0;
    draw();
    const hash = `c=${toHex(state.cells)}${state.walls.size ? `&w=${toHex(state.walls)}` : ''}`;
    history.replaceState(null, '', state.cells.size || state.walls.size ? `#${hash}` : location.pathname + location.search);
  }

  // ---- drawing ----

  function draw() {
    const shown = Number($('frame').value);
    const field = state.outcome.frames[shown];
    const last = state.outcome.result === 'mana' && shown === state.outcome.steps - 1;
    const food = new Set(last ? state.outcome.eaten.map((cell) => D.index(cell.x, cell.z)) : []);
    squares.forEach((square, i) => {
      const x = (i % D.SIZE) - D.RANGE;
      const z = Math.floor(i / D.SIZE) - D.RANGE;
      let kind = D.isEaten(x, z) ? 'zone' : '';
      if (state.walls.has(i)) kind = 'wall';
      if (field[i] !== D.NONE) kind = 'cell';
      if (food.has(i)) kind = 'food';
      if (x === 0 && z === 0) kind = 'flower';
      if (square.className !== kind) square.className = kind;
    });
    $('frameLabel').textContent = shown === 0 ? 'Старт' : `Шаг ${shown}`;
  }

  function stop() {
    clearInterval(state.timer);
    state.timer = 0;
    $('play').textContent = 'Проиграть';
  }

  function play() {
    if (state.timer) return stop();
    const slider = $('frame');
    if (slider.value === slider.max) slider.value = 0;
    $('play').textContent = 'Пауза';
    state.timer = setInterval(() => {
      slider.value = Number(slider.value) + 1;
      draw();
      if (slider.value === slider.max) stop();
    }, PLAY_DELAY);
  }

  // ---- editing ----

  const setOf = (tool) => (tool === 'cell' ? state.cells : state.walls);

  function paint(i, tool, on) {
    const x = (i % D.SIZE) - D.RANGE;
    const z = Math.floor(i / D.SIZE) - D.RANGE;
    for (const [mx, mz] of MIRRORS[$('symmetry').value](x, z)) {
      if (mx === 0 && mz === 0) continue;
      const place = D.index(mx, mz);
      state.cells.delete(place);
      state.walls.delete(place);
      if (on) setOf(tool).add(place);
    }
    stop();
    recount();
  }

  function listenToField() {
    const field = $('field');
    let stroke = null;
    const squareAt = (event) => squares.indexOf(document.elementFromPoint(event.clientX, event.clientY));
    field.addEventListener('contextmenu', (event) => event.preventDefault());
    field.addEventListener('pointerdown', (event) => {
      const i = squareAt(event);
      if (i < 0) return;
      const tool = event.button === 2 ? 'wall' : state.tool;
      stroke = { tool, on: !setOf(tool).has(i), last: i };
      field.setPointerCapture(event.pointerId);
      paint(i, stroke.tool, stroke.on);
    });
    field.addEventListener('pointermove', (event) => {
      if (!stroke) return;
      const i = squareAt(event);
      if (i < 0 || i === stroke.last) return;
      stroke.last = i;
      paint(i, stroke.tool, stroke.on);
    });
    ['pointerup', 'pointercancel'].forEach((name) => field.addEventListener(name, () => { stroke = null; }));
  }

  function load(cells, walls) {
    state.cells = cells;
    state.walls = walls;
    state.cells.delete(D.index(0, 0));
    state.walls.delete(D.index(0, 0));
    state.cells.forEach((i) => state.walls.delete(i));
    stop();
    recount();
  }

  // ---- ready patterns ----

  function thumbnail(cells, walls) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = D.SIZE;
    const pen = canvas.getContext('2d');
    const colour = (name) => getComputedStyle(document.documentElement).getPropertyValue(name);
    const fill = (set, name) => {
      pen.fillStyle = colour(name);
      set.forEach((i) => pen.fillRect(i % D.SIZE, Math.floor(i / D.SIZE), 1, 1));
    };
    pen.fillStyle = colour('--grass');
    pen.fillRect(0, 0, D.SIZE, D.SIZE);
    fill(walls, '--wall');
    fill(cells, '--cell');
    pen.fillStyle = colour('--flower');
    pen.fillRect(D.RANGE, D.RANGE, 1, 1);
    return canvas;
  }

  function showPatterns() {
    for (const pattern of window.DandelifeonPatterns) {
      const cells = fromPairs(pattern.cells);
      const walls = fromPairs(pattern.walls);
      const outcome = simulate(cells, walls);
      const button = document.createElement('button');
      button.type = 'button';
      const name = document.createElement('strong');
      name.textContent = pattern.name;
      const about = document.createElement('span');
      about.textContent = `${number.format(outcome.mana)} маны за ${outcome.steps} шагов, клеток ${cells.size}, стенок ${walls.size}`;
      button.append(thumbnail(cells, walls), name, about);
      button.addEventListener('click', () => {
        load(new Set(cells), new Set(walls));
        $('field').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
      $('patterns').append(button);
    }
  }

  async function share() {
    try {
      await navigator.clipboard.writeText(location.href);
      $('share').textContent = 'Ссылка скопирована';
    } catch {
      $('share').textContent = 'Не вышло, скопируй адрес из строки браузера';
    }
    setTimeout(() => { $('share').textContent = 'Скопировать ссылку на узор'; }, 2000);
  }

  function loadFromAddress() {
    const query = new URLSearchParams(location.hash.slice(1));
    if (query.has('c') || query.has('w')) return load(fromHex(query.get('c')), fromHex(query.get('w')));
    const first = window.DandelifeonPatterns[0];
    return load(fromPairs(first.cells), fromPairs(first.walls));
  }

  function start() {
    for (let i = 0; i < D.SIZE * D.SIZE; i++) squares.push($('field').appendChild(document.createElement('i')));
    listenToField();
    showPatterns();
    document.querySelectorAll('[data-tool]').forEach((button) => button.addEventListener('click', () => {
      state.tool = button.dataset.tool;
      document.querySelectorAll('[data-tool]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
    }));
    $('trim').addEventListener('click', () => load(state.cells, new Set(state.outcome.usefulWalls)));
    $('clear').addEventListener('click', () => load(new Set(), new Set()));
    $('play').addEventListener('click', play);
    $('share').addEventListener('click', share);
    $('frame').addEventListener('input', () => { stop(); draw(); });
    ['placers', 'spare', 'flowers', 'soil'].forEach((id) => $(id).addEventListener('input', recount));
    window.addEventListener('hashchange', loadFromAddress);
    loadFromAddress();
  }

  start();
})();
