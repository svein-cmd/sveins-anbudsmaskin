// Drag the dividers to change the width of the columns and the height of the board.
// The sizes are saved in this browser, because a good size depends on the screen.

const Resize = (() => {
  const WIDTHS_KEY = 'am.columnWidths';
  const HEIGHT_KEY = 'am.boardHeight';
  const MIN_WIDTH = 160;
  const MIN_HEIGHT = 220;
  const MAX_HEIGHT = 2000;
  const KEY_STEP = 24; // pixels per press on an arrow key

  const board = document.getElementById('board');
  const columns = () => [...board.querySelectorAll('.column')];
  const currentWidths = () => columns().map((column) => column.getBoundingClientRect().width);

  function load(key, isValid) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return isValid(value) ? value : null;
    } catch (err) {
      return null;
    }
  }

  // The widths are shares of the board, so they also fit when the window gets smaller. null: the standard.
  function applyWidths(widths) {
    if (widths) board.style.setProperty('--columns', widths.map((width) => `minmax(0, ${width}fr)`).join(' 12px '));
    else board.style.removeProperty('--columns');
  }

  function applyHeight(height) {
    if (height) board.style.setProperty('--board-height', `${height}px`);
    else board.style.removeProperty('--board-height');
  }

  // Move the divider after column number "index". The two columns beside it share the change.
  function moveDivider(index, startWidths, distance) {
    const pair = startWidths[index] + startWidths[index + 1];
    const min = Math.min(MIN_WIDTH, pair / 2);
    const widths = [...startWidths];
    widths[index] = Math.min(Math.max(startWidths[index] + distance, min), pair - min);
    widths[index + 1] = pair - widths[index];
    applyWidths(widths.map(Math.round));
  }

  function moveBottom(startHeight, distance) {
    applyHeight(Math.round(Math.min(Math.max(startHeight + distance, MIN_HEIGHT), MAX_HEIGHT)));
  }

  const saveWidths = () => localStorage.setItem(WIDTHS_KEY, JSON.stringify(currentWidths().map(Math.round)));
  const saveHeight = () => localStorage.setItem(HEIGHT_KEY, JSON.stringify(Math.round(board.offsetHeight)));

  // axis: 'x' or 'y'. start() gives the size before the change, move(start, distance) changes it.
  function makeDraggable(divider, { axis, start, move, save, reset }) {
    const position = (event) => (axis === 'x' ? event.pageX : event.pageY);
    const bodyClass = `is-resizing-${axis}`;

    divider.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const from = position(event);
      const size = start();
      let hasMoved = false;
      divider.setPointerCapture(event.pointerId);
      document.body.classList.add(bodyClass);
      const onMove = (next) => {
        hasMoved = hasMoved || next.pageX !== event.pageX || next.pageY !== event.pageY;
        if (hasMoved) move(size, position(next) - from);
      };
      divider.addEventListener('pointermove', onMove);
      divider.addEventListener('lostpointercapture', () => {
        divider.removeEventListener('pointermove', onMove);
        document.body.classList.remove(bodyClass);
        if (hasMoved) save();
      }, { once: true });
    });

    divider.addEventListener('keydown', (event) => {
      const direction = { x: { ArrowLeft: -1, ArrowRight: 1 }, y: { ArrowUp: -1, ArrowDown: 1 } }[axis][event.key];
      if (!direction) return;
      event.preventDefault();
      move(start(), direction * KEY_STEP);
      save();
    });

    divider.addEventListener('dblclick', reset);
  }

  function createDivider(index) {
    const divider = document.createElement('div');
    divider.className = 'resizer';
    divider.tabIndex = 0;
    divider.title = 'Dra for å endre bredden. Dobbeltklikk for å nullstille.';
    divider.setAttribute('role', 'separator');
    divider.setAttribute('aria-orientation', 'vertical');
    divider.setAttribute('aria-label', 'Endre bredden på kolonnene');
    makeDraggable(divider, {
      axis: 'x',
      start: currentWidths,
      move: (widths, distance) => moveDivider(index, widths, distance),
      save: saveWidths,
      reset: () => {
        localStorage.removeItem(WIDTHS_KEY);
        applyWidths(null);
      },
    });
    return divider;
  }

  // Call this after the columns are made
  function init() {
    const isSize = (value) => Number.isFinite(value) && value > 0;
    const count = columns().length;
    columns().slice(0, -1).forEach((column, index) => column.after(createDivider(index)));
    makeDraggable(document.getElementById('board-bottom'), {
      axis: 'y',
      start: () => board.offsetHeight,
      move: moveBottom,
      save: saveHeight,
      reset: () => {
        localStorage.removeItem(HEIGHT_KEY);
        applyHeight(null);
      },
    });
    applyWidths(load(WIDTHS_KEY, (value) => Array.isArray(value) && value.length === count && value.every(isSize)));
    applyHeight(load(HEIGHT_KEY, (value) => isSize(value) && value >= MIN_HEIGHT && value <= MAX_HEIGHT));
  }

  return { init };
})();
