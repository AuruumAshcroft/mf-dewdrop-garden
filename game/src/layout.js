// layout.js — every rectangle on the 1280x800 screen, in one place, so input
// hit-testing and rendering can never disagree about where a button or a plot is.

import { BED_COUNT, PLOTS_PER_BED } from './config.js';

export const TOP_BAR = { x: 0, y: 0, w: 1280, h: 56 };
export const LEFT_PANEL = { x: 8, y: 64, w: 242, h: 728 };
export const RIGHT_PANEL = { x: 1030, y: 64, w: 242, h: 728 };
export const GARDEN = { x: 258, y: 64, w: 764, h: 684 };
export const BOTTOM_BAR = { x: 0, y: 756, w: 1280, h: 44 };

export const END_DAY_BTN = { x: 1128, y: 10, w: 140, h: 36 };
export const MUTE_BTN = { x: 1076, y: 10, w: 40, h: 36 };
export const HELP_BTN = { x: 1024, y: 10, w: 40, h: 36 };

// Calendar: header at the panel top, then a 7x4 grid of day cells.
export const CALENDAR = { x: 16, y: 96, cellW: 30, cellH: 26, gap: 2 };

// Seed shop rows inside the left panel.
export const SEED_LIST = { x: 16, y: 312, rowH: 42, w: 226 };
export const SEED_BUY_BTN = { w: 52, h: 26 };

// Harvest basket rows, below the seed list.
export const HARVEST_LIST = { x: 16, y: 600, rowH: 18, w: 226 };

// Tool buttons inside the right panel.
export const TOOL_LIST = { x: 1038, y: 96, rowH: 62, w: 226 };

// Beds: three wooden frames across the garden, eight plots in each.
export const BED = { x: 266, w: 748, h: 128, gapY: 18, firstY: 132 };
export const PLOT = { w: 88, h: 100, gapX: 6 };

export function bedRect(bed) {
  return { x: BED.x, y: BED.firstY + bed * (BED.h + BED.gapY), w: BED.w, h: BED.h };
}

export function plotRect(bed, index) {
  const bedR = bedRect(bed);
  const totalW = PLOTS_PER_BED * PLOT.w + (PLOTS_PER_BED - 1) * PLOT.gapX;
  const x0 = bedR.x + (bedR.w - totalW) / 2;
  const y0 = bedR.y + (bedR.h - PLOT.h) / 2;
  return { x: x0 + index * (PLOT.w + PLOT.gapX), y: y0, w: PLOT.w, h: PLOT.h };
}

export function hitPlot(x, y) {
  for (let b = 0; b < BED_COUNT; b++) {
    for (let i = 0; i < PLOTS_PER_BED; i++) {
      const r = plotRect(b, i);
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return { bed: b, index: i };
    }
  }
  return null;
}

export function inside(r, x, y) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

export function seedRowAt(x, y) {
  if (x < SEED_LIST.x || x >= SEED_LIST.x + SEED_LIST.w) return -1;
  const rel = y - SEED_LIST.y;
  if (rel < 0) return -1;
  const row = Math.floor(rel / SEED_LIST.rowH);
  return row >= 0 && row < 6 ? row : -1;
}

export function toolAt(x, y) {
  if (x < TOOL_LIST.x || x >= TOOL_LIST.x + TOOL_LIST.w) return -1;
  const rel = y - TOOL_LIST.y;
  if (rel < 0) return -1;
  const row = Math.floor(rel / TOOL_LIST.rowH);
  return row >= 0 && row < 3 ? row : -1;
}
