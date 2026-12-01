// input.js — keyboard and mouse for Dewdrop Garden. Clicking a plot does what the
// tool in hand does; keys 1-6 pick seeds, Q/W/E pick tools, Space ends the day.

import { CROPS } from './config.js';
import { END_DAY_BTN, MUTE_BTN, HELP_BTN, SEED_LIST, SEED_BUY_BTN, TOOL_LIST, hitPlot, inside, seedRowAt, toolAt } from './layout.js';
import { ensureAudio } from './audio.js';

const TOOLS = ['plant', 'water', 'harvest'];

export function bindInput(canvas, handlers) {
  const state = { mouse: { x: -100, y: -100, inCanvas: false }, hoverPlot: null };

  function toGame(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 800,
    };
  }

  canvas.addEventListener('pointermove', (e) => {
    const p = toGame(e);
    state.mouse = { x: p.x, y: p.y, inCanvas: true };
    state.hoverPlot = hitPlot(p.x, p.y);
    if (handlers.onHover) handlers.onHover(state.hoverPlot, state.mouse);
  });

  canvas.addEventListener('pointerleave', () => {
    state.mouse.inCanvas = false;
    state.hoverPlot = null;
    if (handlers.onHover) handlers.onHover(null, state.mouse);
  });

  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    const p = toGame(e);
    state.mouse = { x: p.x, y: p.y, inCanvas: true };
    handleClick(p.x, p.y);
  });

  function handleClick(x, y) {
    // Title screen: the big Play button.
    if (handlers.screen() === 'title') {
      if (x >= 490 && x < 790 && y >= 560 && y < 624) handlers.onPlay();
      return;
    }
    // End-of-day summary: Continue button.
    if (handlers.screen() === 'day') {
      if (x >= 540 && x < 740 && y >= 520 && y < 568) handlers.onContinue();
      return;
    }
    // Season-end screen: Play Again button.
    if (handlers.screen() === 'season') {
      if (x >= 520 && x < 760 && y >= 560 && y < 612) handlers.onRestart();
      return;
    }
    if (inside(MUTE_BTN, x, y)) { handlers.onMute(); return; }
    if (inside(HELP_BTN, x, y)) { handlers.onHelp(); return; }
    if (inside(END_DAY_BTN, x, y)) { handlers.onEndDay(); return; }

    const toolRow = toolAt(x, y);
    if (toolRow >= 0) {
      handlers.onTool(TOOLS[toolRow]);
      return;
    }

    const seedRow = seedRowAt(x, y);
    if (seedRow >= 0) {
      const crop = CROPS[seedRow];
      const buyRect = {
        x: SEED_LIST.x + SEED_LIST.w - SEED_BUY_BTN.w - 6,
        y: SEED_LIST.y + seedRow * SEED_LIST.rowH + 6,
        w: SEED_BUY_BTN.w,
        h: SEED_BUY_BTN.h,
      };
      if (inside(buyRect, x, y)) handlers.onBuySeed(crop.id);
      else handlers.onSeedSelect(crop.id);
      return;
    }

    const plot = hitPlot(x, y);
    if (plot) {
      handlers.onPlot(plot.bed, plot.index);
      return;
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    const crop = CROPS.find((c) => c.key === k);
    if (crop) { handlers.onSeedSelect(crop.id); return; }
    if (k === 'q') handlers.onTool('plant');
    else if (k === 'w') handlers.onTool('water');
    else if (k === 'e') handlers.onTool('harvest');
    else if (k === ' ') { e.preventDefault(); handlers.onEndDay(); }
    else if (k === 'm') handlers.onMute();
    else if (k === 'h') handlers.onHelp();
    else if (k === 'enter' && handlers.screen() === 'title') handlers.onPlay();
    else if (k === 'r' && (handlers.screen() === 'season')) handlers.onRestart();
  });

  return state;
}
