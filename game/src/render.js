// render.js — every pixel of Dewdrop Garden, drawn on one canvas: the sky, the
// beds with crops at five recognisable stages, the watering can in hand, the
// seed and harvest inventories, and the season calendar. No images, no fonts
// from the network.
//
// How this file is arranged: the top-level `render` entry point comes first,
// then the scene painters (sky, grass, popups, cursor), then the four screen
// regions with their helpers, then the modals, then one painting function per
// plant type and the three hand tools, and finally the canvas primitives at
// the bottom. A screen area can be found and changed without touching the rest.

import {
  CROPS,
  PALETTE,
  VIEW_W,
  VIEW_H,
  SEASON_LENGTH,
  GOAL_COINS,
} from './config.js';
import { cropById } from './config.js';
import {
  stageOf,
  isReady,
  sellPrice,
  STAGE_NAMES,
  seasonOf,
  dayInSeason,
  specialKind,
} from './crops.js';
import {
  countReady,
  countPlanted,
  seasonName,
  dayInSeasonOf,
} from './garden.js';
import {
  LEFT_PANEL,
  RIGHT_PANEL,
  GARDEN,
  BOTTOM_BAR,
  END_DAY_BTN,
  MUTE_BTN,
  HELP_BTN,
  CALENDAR,
  SEED_LIST,
  SEED_BUY_BTN,
  HARVEST_LIST,
  TOOL_LIST,
  bedRect,
  plotRect,
  inside,
} from './layout.js';

// ---------------------------------------------------------------------------
// Entry point — one frame, painted in layers
// ---------------------------------------------------------------------------

// Paint one frame: background, the four screen regions, popups, the tool
// cursor, then whichever modal (title, day summary, season end, help) is open.
export function render(pen, state, view, now) {
  paintSky(pen, now);
  paintGrass(pen);

  paintTopBar(pen, state, view);
  paintLeftPanel(pen, state, view, now);
  paintGarden(pen, state, view, now);
  paintRightPanel(pen, state, view, now);
  paintBottomBar(pen, state);

  paintPopups(pen, state);
  paintCursor(pen, state, view, now);

  if (view.screen === 'title') paintTitle(pen, state, view, now);
  if (view.screen === 'day') paintDayModal(pen, state, view);
  if (view.screen === 'season') paintSeasonModal(pen, state, view);
  if (view.showHelp) paintHelp(pen, state);
}

// ---------------------------------------------------------------------------
// Top bar: title, coins, season day, weather, and the three header buttons
// ---------------------------------------------------------------------------

function paintTopBar(pen, state, view) {
  pen.fillStyle = 'rgba(47,58,36,0.92)';
  pen.fillRect(0, 0, VIEW_W, 56);
  paintText(pen, '🌱 DEWDROP GARDEN', 16, 36, 24, '#fff8e7', 800);
  paintText(pen, `🪙 ${state.coins} coins`, 320, 35, 19, '#ffd94d', 700);
  paintText(pen, `Earned: ${state.earned} / ${GOAL_COINS}`, 448, 35, 13, '#cfe8b0', 600);
  const season = seasonOf(state.day);
  paintText(pen, `Day ${state.day} · ${season.name}`, 700, 35, 19, '#ffffff', 700, 'center');
  let weatherLabel;
  let weatherColor;
  if (state.weather === 'rain') {
    weatherLabel = '🌧 Rain — free watering!';
    weatherColor = '#9fd4ff';
  } else {
    weatherLabel = '☀️ Sunny';
    weatherColor = '#ffe9a3';
  }
  paintText(pen, weatherLabel, 838, 35, 15, weatherColor, 600);
  paintButton(pen, HELP_BTN, '?', true, '#5c6b4a');
  paintButton(pen, MUTE_BTN, view.muted ? '🔇' : '🔊', true, '#5c6b4a');
  paintButton(pen, END_DAY_BTN, '🌙 End Day ⏎', true, '#e4572e');
}

// ---------------------------------------------------------------------------
// The scene: sky, grass, floating popups and the tool cursor
// ---------------------------------------------------------------------------

// Sky gradient, sun with a soft halo, and three clouds drifting slowly
// (frozen when the time is fixed, e.g. screenshots).
function paintSky(pen, now) {
  const sky = pen.createLinearGradient(0, 0, 0, 300);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(1, PALETTE.skyBottom);
  pen.fillStyle = sky;
  pen.fillRect(0, 0, VIEW_W, VIEW_H);
  // sun
  pen.fillStyle = '#ffd94d';
  pen.beginPath();
  pen.arc(1180, 96, 30, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = 'rgba(255,217,77,0.35)';
  pen.beginPath();
  pen.arc(1180, 96, 44, 0, Math.PI * 2);
  pen.fill();
  // clouds drifting slowly (frozen when the time is fixed, e.g. screenshots)
  pen.fillStyle = 'rgba(255,255,255,0.9)';
  [0, 1, 2].forEach((i) => {
    const cx = ((280 + i * 320 + now * 6) % 1400) - 100;
    const cy = 70 + i * 26;
    pen.beginPath();
    pen.ellipse(cx, cy, 46, 16, 0, 0, Math.PI * 2);
    pen.ellipse(cx + 30, cy + 4, 34, 13, 0, 0, Math.PI * 2);
    pen.fill();
  });
}

// Grass field with a fixed scatter of darker tufts.
function paintGrass(pen) {
  pen.fillStyle = PALETTE.grass;
  pen.fillRect(0, 56, VIEW_W, VIEW_H - 56);
  pen.fillStyle = PALETTE.grassDark;
  Array.from({ length: 60 }, (_, i) => i).forEach((i) => {
    const gx = (i * 97) % VIEW_W;
    const gy = 420 + ((i * 53) % 320);
    pen.fillRect(gx, gy, 14, 3);
  });
}

// Floating coin popups, rising and fading as their life runs out.
function paintPopups(pen, state) {
  state.popups.forEach((p) => {
    pen.globalAlpha = Math.max(0, p.life);
    paintText(pen, p.text, p.x, p.y - (1 - p.life) * 34, 18, p.color, 800, 'center');
    pen.globalAlpha = 1;
  });
}

// Custom cursor: the tool in hand (the watering can, trowel or basket).
// The can also sprinkles animated droplets over the hovered plot.
function paintCursor(pen, state, view, now) {
  if (view.mouse.inCanvas === false) return;
  if (view.screen !== 'play') return;
  if (view.showHelp) return;
  const mx = view.mouse.x;
  const my = view.mouse.y;
  if (state.tool === 'water') {
    paintCan(pen, mx, my - 6, 0.85, -0.35, '#3fa7d6');
    if (view.hoverPlot) {
      const r = plotRect(view.hoverPlot.bed, view.hoverPlot.index);
      pen.fillStyle = 'rgba(63,167,214,0.85)';
      [0, 1, 2, 3].forEach((i) => {
        const dx = -14 + i * 9 + Math.sin(now * 6 + i * 2) * 2;
        const dy = r.y + 18 + ((now * 90 + i * 22) % 40);
        pen.beginPath();
        pen.arc(r.x + r.w / 2 + dx, dy, 3, 0, Math.PI * 2);
        pen.fill();
      });
    }
  } else if (state.tool === 'plant') {
    paintSpade(pen, mx, my - 4, 1);
  } else {
    paintBasket(pen, mx, my - 4, 1);
  }
}

// ---------------------------------------------------------------------------
// Left panel: season calendar, seed shop, harvest basket
// ---------------------------------------------------------------------------

function paintLeftPanel(pen, state, view, now) {
  paintPanel(pen, LEFT_PANEL);
  paintCalendar(pen, state);
  paintSeedShop(pen, state);
  paintBasketList(pen, state);
}

// The 28-day season calendar: today picked out in gold, rain / market /
// festival days carrying their icons, and the season bonus legend below.
function paintCalendar(pen, state) {
  paintText(pen, 'SEASON CALENDAR', 20, 88, 14, PALETTE.inkSoft, 800);
  const season = seasonOf(state.day);
  paintText(pen, season.name.toUpperCase(), 158, 88, 14, '#e4572e', 800);
  const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  weekdays.forEach((mark, d) => {
    const hx = CALENDAR.x + d * (CALENDAR.cellW + CALENDAR.gap) + CALENDAR.cellW / 2;
    paintText(pen, mark, hx, 108, 11, PALETTE.inkSoft, 700, 'center');
  });
  const today = dayInSeason(state.day);
  for (let d = 1; d <= SEASON_LENGTH; d += 1) {
    const col = (d - 1) % 7;
    const row = Math.floor((d - 1) / 7);
    const x = CALENDAR.x + col * (CALENDAR.cellW + CALENDAR.gap);
    const y = CALENDAR.y + 18 + row * (CALENDAR.cellH + CALENDAR.gap);
    const kind = specialKind(state.day - today + d);
    let cell;
    if (d === today) {
      cell = '#f2b705';
    } else if (kind === 'rain') {
      cell = '#cfe8ff';
    } else if (kind === 'market') {
      cell = '#ffe9a3';
    } else if (kind === 'festival') {
      cell = '#ffd3e0';
    } else {
      cell = '#eef3df';
    }
    pen.fillStyle = cell;
    roundRect(pen, x, y, CALENDAR.cellW, CALENDAR.cellH, 5);
    pen.fill();
    if (d === today) {
      pen.strokeStyle = '#b8860b';
      pen.lineWidth = 2;
      pen.stroke();
    }
    const dayColor = d === today ? '#5a3d00' : PALETTE.ink;
    paintText(pen, String(d), x + CALENDAR.cellW / 2, y + 17, 12, dayColor, 700, 'center');
    if (kind === 'rain') paintText(pen, '💧', x + CALENDAR.cellW / 2, y + 26, 9, '#3fa7d6', 700, 'center');
    if (kind === 'market') paintText(pen, '★', x + CALENDAR.cellW / 2, y + 26, 10, '#b8860b', 700, 'center');
    if (kind === 'festival') paintText(pen, '✿', x + CALENDAR.cellW / 2, y + 26, 10, '#c73e52', 700, 'center');
  }
  // season bonus legend
  paintText(pen, '★ ' + season.bonus, 20, 242, 12, PALETTE.inkSoft, 600);
  paintText(pen, '💧 rain days water free · ★ market ×2', 20, 260, 12, PALETTE.inkSoft, 600);
  paintText(pen, '✿ Day 14 festival: pumpkins +50%', 20, 278, 12, PALETTE.inkSoft, 600);
}

// One shop row per crop: a mature plant icon with a seed-count badge, the name
// and hotkey, grow time and sell price, and a buy button on the right.
function paintSeedShop(pen, state) {
  const season = seasonOf(state.day);
  const today = dayInSeason(state.day);
  paintText(pen, 'SEED SHOP — click to select', 20, 302, 12, PALETTE.inkSoft, 800);
  CROPS.forEach((crop, i) => {
    const y = SEED_LIST.y + i * SEED_LIST.rowH;
    const selected = state.selectedCrop === crop.id;
    pen.fillStyle = selected ? '#fff3c4' : '#f4eeda';
    roundRect(pen, SEED_LIST.x, y, SEED_LIST.w, SEED_LIST.rowH - 6, 8);
    pen.fill();
    if (selected) {
      pen.strokeStyle = '#f2b705';
      pen.lineWidth = 2;
      pen.stroke();
    }
    drawPlant(pen, crop, 3, SEED_LIST.x + 22, y + 32, 0, false);
    // seed-count badge on the icon, so long names never collide with the count
    const owned = state.seeds[crop.id] || 0;
    pen.fillStyle = '#f2b705';
    pen.beginPath();
    pen.arc(SEED_LIST.x + 36, y + 10, 10, 0, Math.PI * 2);
    pen.fill();
    pen.strokeStyle = '#b8860b';
    pen.lineWidth = 1.5;
    pen.stroke();
    paintText(pen, String(owned), SEED_LIST.x + 36, y + 14, 11, '#5a3d00', 800, 'center');
    paintText(pen, `${crop.key} · ${crop.name}`, SEED_LIST.x + 42, y + 16, 13, PALETTE.ink, 700);
    let bonus = '';
    if (crop.seasons.includes(season.name)) bonus = ' ★season';
    paintText(pen, `${crop.daysToGrow}d · sell ${sellPrice(crop, season.name, today)}c${bonus}`, SEED_LIST.x + 42, y + 32, 11, PALETTE.inkSoft, 600);
    const buy = {
      x: SEED_LIST.x + SEED_LIST.w - SEED_BUY_BTN.w - 6,
      y: y + 6,
      w: SEED_BUY_BTN.w,
      h: SEED_BUY_BTN.h,
    };
    const afford = state.coins >= crop.seedCost;
    paintButton(pen, buy, `+${crop.seedCost}c`, afford, '#3f9e4d');
  });
}

// What the basket holds: a coloured dot and count per crop, plus the total.
function paintBasketList(pen, state) {
  paintText(pen, 'HARVEST BASKET', 20, 586, 12, PALETTE.inkSoft, 800);
  let total = 0;
  CROPS.forEach((crop, i) => {
    const n = state.harvest[crop.id] || 0;
    total += n;
    const y = HARVEST_LIST.y + i * HARVEST_LIST.rowH;
    pen.fillStyle = n > 0 ? crop.fruit : '#c9c2ae';
    pen.beginPath();
    pen.arc(HARVEST_LIST.x + 8, y + 7, 6, 0, Math.PI * 2);
    pen.fill();
    const nameColor = n > 0 ? PALETTE.ink : '#9aa08e';
    paintText(pen, crop.name, HARVEST_LIST.x + 20, y + 11, 12, nameColor, 600);
    paintText(pen, `×${n}`, HARVEST_LIST.x + 150, y + 11, 12, PALETTE.ink, 700);
  });
  paintText(pen, `Total harvested: ${total}`, 20, 730, 12, PALETTE.inkSoft, 700);
}

// ---------------------------------------------------------------------------
// Garden: header, beds with plots, and the decoration strip
// ---------------------------------------------------------------------------

function paintGarden(pen, state, view, now) {
  paintGardenTitle(pen, state);
  for (let b = 0; b < 3; b += 1) paintBed(pen, state, view, now, b);
  paintDecor(pen, now);
}

function paintGardenTitle(pen, state) {
  paintText(pen, 'YOUR GARDEN', GARDEN.x, 92, 20, '#ffffff', 800);
  const ready = countReady(state);
  const planted = countPlanted(state);
  paintText(pen, `${planted} planted · ${ready} ready to harvest`, GARDEN.x + 170, 90, 14, '#ffffff', 600);
  if (ready > 0) {
    pen.fillStyle = '#f2b705';
    roundRect(pen, GARDEN.x + 430, 70, 210, 26, 13);
    pen.fill();
    let plural = 's';
    if (ready === 1) plural = '';
    paintText(pen, `✦ ${ready} crop${plural} READY! ✦`, GARDEN.x + 535, 88, 13, '#5a3d00', 800, 'center');
  }
}

// The pulsing golden halo and orbiting sparkles around a ready crop.
function paintGlow(pen, pr, now) {
  const cx = pr.x + pr.w / 2;
  pen.fillStyle = 'rgba(242,183,5,0.35)';
  pen.beginPath();
  pen.arc(cx, pr.y + 42, 34 + Math.sin(now * 4) * 3, 0, Math.PI * 2);
  pen.fill();
  // sparkles
  pen.fillStyle = '#fff3b0';
  [0, 1, 2].forEach((s) => {
    const a = now * 2 + s * 2.1;
    pen.beginPath();
    pen.arc(cx + Math.cos(a) * 26, pr.y + 40 + Math.sin(a) * 22, 2.5, 0, Math.PI * 2);
    pen.fill();
  });
}

// The stage pill above the plant and the row of growth dots below it: one dot
// per watered day needed, gold once that day of growth is banked.
function paintPlotLabels(pen, crop, plot, pr, stage, readyNow) {
  // stage label on a dark pill so it stays readable over soil and glow
  let label;
  let labelColor;
  if (plot.wilted) {
    label = '💧 thirsty!';
    labelColor = '#ffd94d';
  } else if (readyNow) {
    label = 'READY!';
    labelColor = '#ffd94d';
  } else {
    label = STAGE_NAMES[stage];
    labelColor = '#ffffff';
  }
  pen.font = '800 11px system-ui, -apple-system, "Segoe UI", sans-serif';
  const labelW = pen.measureText(label).width + 12;
  pen.fillStyle = 'rgba(30,30,20,0.55)';
  roundRect(pen, pr.x + pr.w / 2 - labelW / 2, pr.y + 6, labelW, 18, 9);
  pen.fill();
  paintText(pen, label, pr.x + pr.w / 2, pr.y + 19, 11, labelColor, 800, 'center');
  // growth dots
  const need = crop.daysToGrow;
  for (let d = 0; d < need; d += 1) {
    const dotX = pr.x + pr.w / 2 - (need - 1) * 5 + d * 10;
    pen.beginPath();
    pen.arc(dotX, pr.y + pr.h - 8, 3, 0, Math.PI * 2);
    pen.fillStyle = d < plot.progress ? '#ffd94d' : 'rgba(255,255,255,0.45)';
    pen.fill();
  }
}

// One plot: the soil mound (dark and damp when wet, pale when dry), a hover
// outline in the tool's colour, and the plant — or "empty" when nothing grows.
function paintPlot(pen, state, view, now, b, i) {
  const pr = plotRect(b, i);
  const plot = state.beds[b][i];
  // soil mound
  pen.fillStyle = plot.moist ? PALETTE.soilMoist : PALETTE.soilDry;
  roundRect(pen, pr.x, pr.y, pr.w, pr.h, 10);
  pen.fill();
  pen.strokeStyle = PALETTE.soilFurrow;
  pen.lineWidth = 2;
  pen.beginPath();
  pen.moveTo(pr.x + 10, pr.y + pr.h - 14);
  pen.lineTo(pr.x + pr.w - 10, pr.y + pr.h - 14);
  pen.stroke();
  if (plot.moist) {
    pen.fillStyle = 'rgba(63,167,214,0.5)';
    const drops = [[-20, 12], [8, 8], [22, 16]];
    drops.forEach(([dx, dy]) => {
      pen.beginPath();
      pen.ellipse(pr.x + pr.w / 2 + dx, pr.y + dy, 5, 3, 0, 0, Math.PI * 2);
      pen.fill();
    });
  }
  const hovered = view.hoverPlot && view.hoverPlot.bed === b && view.hoverPlot.index === i && view.screen === 'play';
  if (hovered) {
    pen.strokeStyle = state.tool === 'water' ? '#3fa7d6' : '#f2b705';
    pen.lineWidth = 3;
    roundRect(pen, pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4, 12);
    pen.stroke();
  }
  if (plot.crop) {
    const crop = cropById(plot.crop);
    // One lookup per plot: stage and readiness both depend on the same season.
    const season = seasonName(state);
    const stage = stageOf(plot, season);
    const readyNow = isReady(plot, season);
    if (readyNow) paintGlow(pen, pr, now);
    drawPlant(pen, crop, stage, pr.x + pr.w / 2, pr.y + pr.h - 22, now, plot.wilted);
    paintPlotLabels(pen, crop, plot, pr, stage, readyNow);
  } else {
    paintText(pen, 'empty', pr.x + pr.w / 2, pr.y + pr.h / 2 + 4, 12, 'rgba(255,255,255,0.55)', 600, 'center');
  }
}

// One wooden bed frame holding eight plots.
function paintBed(pen, state, view, now, b) {
  const r = bedRect(b);
  // wooden frame
  pen.fillStyle = PALETTE.bedWood;
  roundRect(pen, r.x - 6, r.y - 6, r.w + 12, r.h + 12, 10);
  pen.fill();
  pen.fillStyle = PALETTE.bedWoodDark;
  pen.fillRect(r.x - 6, r.y - 6, r.w + 12, 5);
  for (let i = 0; i < 8; i += 1) paintPlot(pen, state, view, now, b, i);
}

// Decoration strip: pond, path, scarecrow, flowers, butterfly
function paintDecor(pen, now) {
  pen.fillStyle = '#6fc3e8';
  pen.beginPath();
  pen.ellipse(360, 640, 90, 34, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = '#4aa8d2';
  pen.beginPath();
  pen.ellipse(360, 646, 70, 24, 0, 0, Math.PI * 2);
  pen.fill();
  paintText(pen, '💧 the pond', 360, 646, 13, '#ffffff', 700, 'center');
  // scarecrow
  pen.strokeStyle = '#6f4525';
  pen.lineWidth = 5;
  pen.beginPath();
  pen.moveTo(930, 600);
  pen.lineTo(930, 690);
  pen.moveTo(895, 625);
  pen.lineTo(965, 625);
  pen.stroke();
  pen.fillStyle = '#f2b705';
  pen.beginPath();
  pen.moveTo(930, 592);
  pen.lineTo(958, 606);
  pen.lineTo(930, 620);
  pen.lineTo(902, 606);
  pen.closePath();
  pen.fill();
  pen.fillStyle = '#e4572e';
  roundRect(pen, 908, 622, 44, 40, 6);
  pen.fill();
  paintText(pen, 'scarecrow Sam', 930, 712, 12, '#ffffff', 700, 'center');
  // flowers along the bottom of the garden
  const petals = ['#ff7eb6', '#ffd94d', '#c99df2'];
  for (let i = 0; i < 8; i += 1) {
    const fx = 560 + i * 38;
    pen.strokeStyle = '#3f9e4d';
    pen.lineWidth = 3;
    pen.beginPath();
    pen.moveTo(fx, 690);
    pen.lineTo(fx, 668);
    pen.stroke();
    pen.fillStyle = petals[i % 3];
    pen.beginPath();
    pen.arc(fx, 662, 7, 0, Math.PI * 2);
    pen.fill();
  }
  // butterfly
  const bx = 700 + Math.sin(now * 0.7) * 40;
  const by = 600 + Math.cos(now * 1.1) * 12;
  pen.fillStyle = '#ff9ecf';
  pen.beginPath();
  pen.ellipse(bx - 6, by, 8, 5, -0.4, 0, Math.PI * 2);
  pen.ellipse(bx + 6, by, 8, 5, 0.4, 0, Math.PI * 2);
  pen.fill();
}

// ---------------------------------------------------------------------------
// Right panel: tools, selected seed, season goal, garden log
// ---------------------------------------------------------------------------

function paintRightPanel(pen, state, view, now) {
  paintPanel(pen, RIGHT_PANEL);
  paintTools(pen, state);
  paintSeedCard(pen, state, now);
  paintGoal(pen, state);
  paintLog(pen, state);
}

// The three tools with their hotkey hints; the active one is outlined.
function paintTools(pen, state) {
  paintText(pen, 'TOOLS — in your hand', 1042, 88, 14, PALETTE.inkSoft, 800);
  const tools = [
    { id: 'plant', name: 'Trowel · Plant', hint: 'Q — click an empty plot', color: '#8a5a33' },
    { id: 'water', name: 'Watering Can', hint: 'W — click a plot to water', color: '#3fa7d6' },
    { id: 'harvest', name: 'Harvest Basket', hint: 'E — click a READY crop', color: '#e4572e' },
  ];
  tools.forEach((tool, i) => {
    const y = TOOL_LIST.y + i * TOOL_LIST.rowH;
    const active = state.tool === tool.id;
    pen.fillStyle = active ? '#dff3ff' : '#f4eeda';
    roundRect(pen, TOOL_LIST.x, y, TOOL_LIST.w, TOOL_LIST.rowH - 6, 8);
    pen.fill();
    if (active) {
      pen.strokeStyle = tool.color;
      pen.lineWidth = 3;
      pen.stroke();
    }
    if (tool.id === 'plant') paintSpade(pen, TOOL_LIST.x + 28, y + 30, 1);
    if (tool.id === 'water') paintCan(pen, TOOL_LIST.x + 28, y + 28, 0.8, -0.3);
    if (tool.id === 'harvest') paintBasket(pen, TOOL_LIST.x + 28, y + 28, 0.9);
    let label = tool.name;
    if (active) label += ' ✓';
    paintText(pen, label, TOOL_LIST.x + 58, y + 22, 14, PALETTE.ink, 700);
    paintText(pen, tool.hint, TOOL_LIST.x + 58, y + 40, 11, PALETTE.inkSoft, 600);
  });
}

// The selected seed card: a ready plant, the name, a two-line blurb, and the
// seed count, cost, sell price and grow time.
function paintSeedCard(pen, state, now) {
  const crop = cropById(state.selectedCrop);
  paintText(pen, 'SELECTED SEED', 1042, 316, 12, PALETTE.inkSoft, 800);
  pen.fillStyle = '#f4eeda';
  roundRect(pen, 1038, 324, 226, 108, 10);
  pen.fill();
  drawPlant(pen, crop, 4, 1078, 408, now, false);
  paintText(pen, crop.name, 1108, 352, 15, PALETTE.ink, 800);
  pen.font = '600 11px system-ui, -apple-system, "Segoe UI", sans-serif';
  const blurbLines = splitLines(pen, crop.blurb, 148).slice(0, 2);
  blurbLines.forEach((line, i) => {
    paintText(pen, line, 1108, 370 + i * 14, 11, PALETTE.inkSoft, 600);
  });
  const owned = state.seeds[crop.id] || 0;
  paintText(pen, `Seeds ×${owned} · cost ${crop.seedCost}c`, 1108, 404, 11, PALETTE.ink, 600);
  const price = sellPrice(crop, seasonName(state), dayInSeasonOf(state));
  paintText(pen, `Sells ${price}c · ${crop.daysToGrow} watered days`, 1108, 420, 11, PALETTE.ink, 600);
}

// The season goal as a progress bar filled by coins earned.
function paintGoal(pen, state) {
  paintText(pen, 'SEASON GOAL', 1042, 462, 12, PALETTE.inkSoft, 800);
  paintText(pen, `Earn ${GOAL_COINS} coins by Day ${SEASON_LENGTH}`, 1042, 482, 12, PALETTE.ink, 600);
  pen.fillStyle = '#e5dcc0';
  roundRect(pen, 1038, 490, 226, 16, 8);
  pen.fill();
  const ratio = state.earned / GOAL_COINS;
  const filled = Math.max(8, 226 * Math.min(1, ratio));
  pen.fillStyle = '#f2b705';
  roundRect(pen, 1038, 490, filled, 16, 8);
  pen.fill();
  paintText(pen, `${state.earned} / ${GOAL_COINS}`, 1151, 530, 12, PALETTE.ink, 700, 'center');
}

// Garden log (wrapped to the panel, newest first)
function paintLog(pen, state) {
  paintText(pen, 'GARDEN LOG', 1042, 560, 12, PALETTE.inkSoft, 800);
  pen.font = '600 11.5px system-ui, -apple-system, "Segoe UI", sans-serif';
  let logY = 580;
  const newest = state.log[0];
  state.log.forEach((line) => {
    if (logY > 740) return;
    const wrapped = splitLines(pen, '• ' + line, 222).slice(0, 2);
    wrapped.forEach((part) => {
      if (logY > 740) return;
      const first = line === newest;
      const shade = first ? PALETTE.ink : PALETTE.inkSoft;
      const heft = first ? 700 : 600;
      paintText(pen, part, 1042, logY, 11.5, shade, heft);
      logY += 15;
    });
    logY += 3;
  });
}

// ---------------------------------------------------------------------------
// Bottom bar: hotkey reminder on the left, the active tool's hint on the right
// ---------------------------------------------------------------------------

function paintBottomBar(pen, state) {
  pen.fillStyle = 'rgba(47,58,36,0.92)';
  pen.fillRect(0, BOTTOM_BAR.y, BOTTOM_BAR.w, BOTTOM_BAR.h);
  let toolHint;
  if (state.tool === 'plant') {
    toolHint = 'Click an empty plot to plant the selected seed.';
  } else if (state.tool === 'water') {
    toolHint = 'Click a plot to water it — watered crops grow overnight.';
  } else {
    toolHint = 'Click a glowing READY crop to harvest it for coins.';
  }
  paintText(pen, '1–6 seeds · Q plant · W water · E harvest · Space end day · M mute · H help', 16, 782, 13, '#cfe8b0', 600);
  paintText(pen, toolHint, 1272, 782, 13, '#ffd94d', 700, 'right');
}

// ---------------------------------------------------------------------------
// Modals: title screen, day summary, season end, and help — all dim the
// garden behind a centred panel
// ---------------------------------------------------------------------------

function shade(pen) {
  pen.fillStyle = 'rgba(20,30,15,0.55)';
  pen.fillRect(0, 0, VIEW_W, VIEW_H);
}

function paintModal(pen, x, y, w, h) {
  pen.fillStyle = PALETTE.panel;
  roundRect(pen, x, y, w, h, 16);
  pen.fill();
  pen.strokeStyle = PALETTE.panelEdge;
  pen.lineWidth = 3;
  pen.stroke();
}

function paintTitle(pen, state, view, now) {
  shade(pen);
  paintModal(pen, 290, 110, 700, 560);
  paintText(pen, '🌱', 640, 200, 64, '#3f9e4d', 700, 'center');
  paintText(pen, 'DEWDROP GARDEN', 640, 250, 44, PALETTE.ink, 800, 'center');
  paintText(pen, 'A little garden, a whole season. Plant, water, harvest —', 640, 292, 17, PALETTE.inkSoft, 600, 'center');
  paintText(pen, 'and earn 500 coins before Day 28 ends.', 640, 316, 17, PALETTE.inkSoft, 600, 'center');
  paintText(pen, '🌦 Rain waters for free · ★ Market Day 21 pays double', 640, 356, 15, PALETTE.ink, 600, 'center');
  paintText(pen, '✿ Festival Day 14: pumpkins +50% · Spring loves radish & lettuce', 640, 380, 15, PALETTE.ink, 600, 'center');
  paintText(pen, 'HOW TO PLAY', 640, 424, 14, '#e4572e', 800, 'center');
  paintText(pen, '1–6 pick a seed · Q plant · W water · E harvest', 640, 450, 15, PALETTE.ink, 600, 'center');
  paintText(pen, 'Click a plot with the tool in hand · Space ends the day', 640, 474, 15, PALETTE.ink, 600, 'center');
  paintText(pen, 'Watered crops grow overnight. Thirsty crops wilt — water them!', 640, 498, 15, PALETTE.ink, 600, 'center');
  paintButton(pen, { x: 490, y: 560, w: 300, h: 64 }, '▶  START GARDENING', true, '#3f9e4d');
  paintText(pen, 'or press Enter', 640, 652, 12, PALETTE.inkSoft, 600, 'center');
}

function paintDayModal(pen, state, view) {
  shade(pen);
  paintModal(pen, 390, 170, 500, 400);
  paintText(pen, `🌙 Day ${state.day - 1} ends — Day ${state.day} begins`, 640, 220, 22, PALETTE.ink, 800, 'center');
  const fallback = { grew: 0, wilted: 0, ready: 0, weather: state.weather, special: null };
  const s = view.daySummary || fallback;
  let grewWord = 's';
  if (s.grew === 1) grewWord = '';
  paintText(pen, `🌱 ${s.grew} crop${grewWord} grew overnight`, 640, 268, 16, PALETTE.ink, 600, 'center');
  let readyWord = 's';
  if (s.ready === 1) readyWord = '';
  paintText(pen, `✦ ${s.ready} crop${readyWord} ready to harvest`, 640, 296, 16, PALETTE.ink, 600, 'center');
  if (s.wilted > 0) {
    paintText(pen, `🥀 ${s.wilted} wilted from thirst — water them!`, 640, 324, 16, '#b81f16', 700, 'center');
  }
  let weatherLine;
  if (s.weather === 'rain') {
    weatherLine = '🌧 Rain today — every bed is watered free!';
  } else {
    weatherLine = '☀️ Sunny today — keep those cans full.';
  }
  paintText(pen, weatherLine, 640, 352, 16, PALETTE.ink, 600, 'center');
  if (s.special === 'market') paintText(pen, '★ MARKET DAY — everything sells DOUBLE!', 640, 380, 16, '#b8860b', 800, 'center');
  if (s.special === 'festival') paintText(pen, '✿ SPRING FESTIVAL — pumpkins pay +50%!', 640, 380, 16, '#c73e52', 800, 'center');
  paintText(pen, `Coins: ${state.coins} · Earned: ${state.earned} / ${GOAL_COINS}`, 640, 420, 16, PALETTE.ink, 700, 'center');
  paintButton(pen, { x: 540, y: 520, w: 200, h: 48 }, 'Continue ☀️', true, '#3f9e4d');
}

function paintSeasonModal(pen, state, view) {
  shade(pen);
  paintModal(pen, 340, 120, 600, 500);
  paintText(pen, '🎉 SEASON COMPLETE!', 640, 180, 34, PALETTE.ink, 800, 'center');
  paintText(pen, `You earned ${state.earned} coins in ${SEASON_LENGTH} days.`, 640, 224, 18, PALETTE.inkSoft, 600, 'center');
  const stars = '★'.repeat(state.stars) + '☆'.repeat(3 - state.stars);
  paintText(pen, stars, 640, 290, 54, '#f2b705', 800, 'center');
  let verdict;
  if (state.stars === 3) {
    verdict = 'A legendary harvest! The whole village talks about your garden.';
  } else if (state.stars === 2) {
    verdict = 'A splendid season — baskets overflowing!';
  } else if (state.stars === 1) {
    verdict = 'Goal reached! Dewdrop Garden thrives.';
  } else {
    verdict = 'The garden survives — next season, plant earlier and water daily!';
  }
  paintText(pen, verdict, 640, 330, 16, PALETTE.ink, 600, 'center');
  let total = 0;
  Object.keys(state.harvest).forEach((k) => {
    total += state.harvest[k];
  });
  paintText(pen, `Harvested ${total} crops · ${countPlanted(state)} still growing`, 640, 366, 15, PALETTE.inkSoft, 600, 'center');
  paintText(pen, 'Next season is Summer — tomatoes and corn pay best.', 640, 392, 15, PALETTE.ink, 600, 'center');
  paintText(pen, 'Start a fresh Spring and beat your score.', 640, 416, 15, PALETTE.inkSoft, 600, 'center');
  paintButton(pen, { x: 520, y: 560, w: 240, h: 52 }, '↻  Play Again', true, '#3f9e4d');
  paintText(pen, 'or press R for a fresh Spring', 640, 640, 12, PALETTE.inkSoft, 600, 'center');
}

function paintHelp(pen, state) {
  shade(pen);
  paintModal(pen, 340, 140, 600, 460);
  paintText(pen, 'HOW TO PLAY', 640, 190, 26, PALETTE.ink, 800, 'center');
  const lines = [
    'Pick a seed with keys 1–6 or by clicking the seed shop.',
    'Plant with the trowel (Q) on an empty plot.',
    'Water with the can (W) — watered crops grow overnight.',
    'Harvest glowing READY crops with the basket (E).',
    'Soil dries each night. Two dry days and a crop wilts —',
    'water it to bring it back.',
    'Rain days water everything free. Market Day 21 pays ×2.',
    'Spring loves radish & lettuce: faster growth, +25% coins.',
    'Goal: earn 500 coins by the end of Day 28.',
    'Space ends the day · M mutes · H closes this help.',
  ];
  lines.forEach((line, i) => {
    paintText(pen, line, 640, 232 + i * 32, 15, PALETTE.ink, 600, 'center');
  });
  paintText(pen, 'Click anywhere to close', 640, 576, 13, PALETTE.inkSoft, 600, 'center');
}

// ---------------------------------------------------------------------------
// Plants — one function per crop shape, all centred at (0, 0) on the soil.
// Stage 0 seed dots, 1 sprout, 2 growing, 3 mature, 4 ready with bright fruit.
// ---------------------------------------------------------------------------

// One plant, drawn for its crop and stage, centred at (x, y) on the soil.
// A ready plant bobs gently; a wilted one is drawn in dry, browned colours
// with its leaves drooping.
export function drawPlant(pen, crop, stage, px, py, now, wilted) {
  const leafColor = wilted ? '#8a7a3a' : crop.leaf;
  const fruitColor = wilted ? '#7a5a3a' : crop.fruit;
  let bob = 0;
  if (stage === 4) bob = Math.sin(now * 3 + px) * 1.5;
  const droop = wilted ? 0.9 : 0;
  pen.save();
  pen.translate(px, py + bob);
  if (stage === 0) {
    paintSeedDots(pen, wilted);
  } else if (stage === 1) {
    paintSprout(pen, leafColor);
  } else if (crop.id === 'corn') {
    paintCorn(pen, stage, leafColor, fruitColor, droop);
  } else if (crop.id === 'pumpkin') {
    paintPumpkin(pen, crop, stage, leafColor, fruitColor, droop);
  } else if (crop.id === 'lettuce') {
    paintLettuce(pen, stage, leafColor, fruitColor, wilted, droop);
  } else {
    paintBush(pen, crop, stage, leafColor, fruitColor, droop);
  }
  pen.restore();
}

// Three seed dots in a row, the first thing a planted plot shows.
function paintSeedDots(pen, wilted) {
  pen.fillStyle = wilted ? '#6b5a3a' : '#5a3d22';
  const dots = [[-8, 0], [0, -3], [8, 1]];
  dots.forEach(([dx, dy]) => {
    pen.beginPath();
    pen.arc(dx, dy, 3, 0, Math.PI * 2);
    pen.fill();
  });
}

// Two leaves and a short stem: the sprout every crop shares at stage 1.
function paintSprout(pen, leafColor) {
  paintLeaf(pen, 0, 0, 16, -0.5, leafColor);
  paintLeaf(pen, 0, 0, 16, 0.5, leafColor);
  pen.strokeStyle = leafColor;
  pen.lineWidth = 3;
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.lineTo(0, -8);
  pen.stroke();
}

// Corn: a tall stalk with paired leaves and, when ready, a yellow cob.
function paintCorn(pen, stage, leafColor, fruitColor, droop) {
  let stalkTop;
  if (stage === 2) {
    stalkTop = -26;
  } else {
    stalkTop = -44;
  }
  pen.strokeStyle = leafColor;
  pen.lineWidth = 5;
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.lineTo(0, stalkTop);
  pen.stroke();
  paintLeaf(pen, 0, -14, 22, -0.9 - droop, leafColor);
  paintLeaf(pen, 0, -20, 22, 0.9 + droop, leafColor);
  if (stage >= 3) {
    paintLeaf(pen, 0, -32, 20, -0.7 - droop, leafColor);
    paintLeaf(pen, 0, -36, 20, 0.7 + droop, leafColor);
  }
  if (stage === 4) {
    pen.fillStyle = fruitColor;
    roundRect(pen, -6, -34, 12, 22, 6);
    pen.fill();
    pen.fillStyle = '#fff3b0';
    [0, 1, 2].forEach((i) => {
      pen.fillRect(-4, -30 + i * 6, 8, 2);
    });
  }
}

// Pumpkin: broad leaves low over the soil, one round fruit from stage 3.
function paintPumpkin(pen, crop, stage, leafColor, fruitColor, droop) {
  paintLeaf(pen, -6, -4, 26, -1.1 - droop, leafColor);
  paintLeaf(pen, 6, -4, 26, 1.1 + droop, leafColor);
  paintLeaf(pen, 0, -12, 24, 0, leafColor);
  if (stage >= 3) {
    let fruit;
    let radius;
    if (stage === 4) {
      fruit = fruitColor;
      radius = 13;
    } else {
      fruit = '#7fae4e';
      radius = 8;
    }
    pen.fillStyle = fruit;
    pen.beginPath();
    pen.arc(0, -2, radius, 0, Math.PI * 2);
    pen.fill();
    let ribColor;
    if (fruitColor === '#7fae4e') {
      ribColor = '#5d8a35';
    } else {
      ribColor = crop.fruitDark;
    }
    pen.strokeStyle = ribColor;
    pen.lineWidth = 2;
    [-5, 0, 5].forEach((dx) => {
      pen.beginPath();
      pen.moveTo(dx, -12);
      pen.quadraticCurveTo(dx + 2, -2, dx, 8);
      pen.stroke();
    });
  }
}

// Lettuce: a fan of leaves, with a pale heart when ready.
function paintLettuce(pen, stage, leafColor, fruitColor, wilted, droop) {
  const fan = [
    [-10, -0.9, 22],
    [10, 0.9, 22],
    [-4, -0.35, 26],
    [4, 0.35, 26],
    [0, 0, 28],
  ];
  fan.forEach(([dx, a, len]) => {
    let tilt = a;
    if (wilted) tilt = a + droop * Math.sign(a || 1);
    paintLeaf(pen, dx * 0.4, -2, len, tilt, leafColor);
  });
  if (stage === 4) {
    pen.fillStyle = fruitColor;
    pen.beginPath();
    pen.arc(0, -12, 7, 0, Math.PI * 2);
    pen.fill();
  }
}

// Radish, carrot, tomato: stem + leaves, fruit at the base or on the bush.
function paintBush(pen, crop, stage, leafColor, fruitColor, droop) {
  let stemTop;
  if (stage === 2) {
    stemTop = -16;
  } else {
    stemTop = -26;
  }
  pen.strokeStyle = leafColor;
  pen.lineWidth = 4;
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.lineTo(0, stemTop);
  pen.stroke();
  paintLeaf(pen, 0, -12, 20, -0.8 - droop, leafColor);
  paintLeaf(pen, 0, -16, 20, 0.8 + droop, leafColor);
  if (stage >= 3) paintLeaf(pen, 0, -24, 18, -0.2, leafColor);
  if (stage < 3) return;
  if (crop.id === 'radish') {
    let radius = 7;
    if (stage === 4) radius = 11;
    pen.fillStyle = fruitColor;
    pen.beginPath();
    pen.arc(0, -2, radius, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = 'rgba(255,255,255,0.5)';
    pen.beginPath();
    pen.arc(-3, -6, 3, 0, Math.PI * 2);
    pen.fill();
    return;
  }
  if (crop.id === 'carrot') {
    let tip = 10;
    if (stage === 4) tip = 16;
    pen.fillStyle = fruitColor;
    pen.beginPath();
    pen.moveTo(-6, -2);
    pen.lineTo(6, -2);
    pen.lineTo(0, tip);
    pen.closePath();
    pen.fill();
    return;
  }
  // tomato: red fruits hanging on the bush
  const spots = [[-9, -14], [9, -10], [0, -22]];
  const count = stage === 4 ? 3 : 1;
  const size = stage === 4 ? 7 : 5;
  spots.slice(0, count).forEach(([sx, sy]) => {
    pen.fillStyle = fruitColor;
    pen.beginPath();
    pen.arc(sx, sy, size, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = crop.fruitDark;
    pen.beginPath();
    pen.arc(sx, sy - 2, 2, 0, Math.PI * 2);
    pen.fill();
  });
}

// ---------------------------------------------------------------------------
// The three hand tools, drawn at the cursor and in the tool list
// ---------------------------------------------------------------------------

function paintCan(pen, x, y, scale, tilt, color) {
  const body = color ? color : '#3fa7d6';
  pen.save();
  pen.translate(x, y);
  pen.rotate(tilt);
  pen.scale(scale, scale);
  pen.fillStyle = body;
  roundRect(pen, -22, -14, 44, 30, 8);
  pen.fill();
  pen.fillStyle = '#2b7ea6';
  roundRect(pen, -22, -14, 44, 8, 8);
  pen.fill();
  // handle
  pen.strokeStyle = '#2b7ea6';
  pen.lineWidth = 5;
  pen.beginPath();
  pen.arc(24, 2, 12, -Math.PI / 2, Math.PI / 2);
  pen.stroke();
  // spout
  pen.strokeStyle = body;
  pen.lineWidth = 7;
  pen.beginPath();
  pen.moveTo(-22, -6);
  pen.lineTo(-44, -20);
  pen.stroke();
  // rose head
  pen.fillStyle = '#2b7ea6';
  pen.beginPath();
  pen.arc(-46, -21, 6, 0, Math.PI * 2);
  pen.fill();
  pen.restore();
}

function paintSpade(pen, x, y, scale) {
  pen.save();
  pen.translate(x, y);
  pen.scale(scale, scale);
  pen.rotate(0.5);
  pen.fillStyle = '#8a5a33';
  roundRect(pen, -4, -22, 8, 20, 4);
  pen.fill();
  pen.fillStyle = '#c9ced6';
  pen.beginPath();
  pen.moveTo(-8, 0);
  pen.lineTo(8, 0);
  pen.lineTo(0, 26);
  pen.closePath();
  pen.fill();
  pen.restore();
}

function paintBasket(pen, x, y, scale) {
  pen.save();
  pen.translate(x, y);
  pen.scale(scale, scale);
  pen.fillStyle = '#b07a3e';
  pen.beginPath();
  pen.moveTo(-20, -6);
  pen.lineTo(20, -6);
  pen.lineTo(15, 14);
  pen.lineTo(-15, 14);
  pen.closePath();
  pen.fill();
  pen.strokeStyle = '#8a5a33';
  pen.lineWidth = 3;
  pen.beginPath();
  pen.arc(0, -6, 14, Math.PI, 0);
  pen.stroke();
  pen.fillStyle = '#e23b2e';
  pen.beginPath();
  pen.arc(-8, -10, 6, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = '#f08a24';
  pen.beginPath();
  pen.arc(6, -12, 6, 0, Math.PI * 2);
  pen.fill();
  pen.restore();
}

function paintButton(pen, r, label, enabled, accent) {
  let fill = '#9aa08e';
  if (enabled) fill = accent ? accent : '#e4572e';
  pen.fillStyle = fill;
  roundRect(pen, r.x, r.y, r.w, r.h, 9);
  pen.fill();
  pen.strokeStyle = 'rgba(0,0,0,0.15)';
  pen.lineWidth = 1;
  pen.stroke();
  paintText(pen, label, r.x + r.w / 2, r.y + r.h / 2 + 6, 17, '#fff', 700, 'center');
}

// ---------------------------------------------------------------------------
// Canvas primitives
// ---------------------------------------------------------------------------

export function roundRect(pen, x, y, w, h, r) {
  pen.beginPath();
  pen.moveTo(x + r, y);
  pen.arcTo(x + w, y, x + w, y + h, r);
  pen.arcTo(x + w, y + h, x, y + h, r);
  pen.arcTo(x, y + h, x, y, r);
  pen.arcTo(x, y, x + w, y, r);
  pen.closePath();
}

function paintText(pen, str, px, py, size, color, weight, align) {
  const heft = weight ? weight : 600;
  const face = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  pen.fillStyle = color;
  pen.font = `${heft} ${size}px ${face}`;
  pen.textAlign = align ? align : 'left';
  pen.textBaseline = 'alphabetic';
  pen.fillText(str, px, py);
}

function splitLines(pen, str, maxWidth) {
  const parts = str.split(' ');
  const rows = [];
  let current = '';
  parts.forEach((word) => {
    const candidate = current ? current + ' ' + word : word;
    if (pen.measureText(candidate).width > maxWidth && current) {
      rows.push(current);
      current = word;
    } else {
      current = candidate;
    }
  });
  if (current) rows.push(current);
  return rows;
}

function paintPanel(pen, r) {
  pen.fillStyle = PALETTE.panel;
  roundRect(pen, r.x, r.y, r.w, r.h, 12);
  pen.fill();
  pen.strokeStyle = PALETTE.panelEdge;
  pen.lineWidth = 2;
  pen.stroke();
}

function paintLeaf(pen, x, y, len, angle, color) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  pen.fillStyle = color;
  pen.beginPath();
  pen.ellipse(0, -len / 2, len * 0.32, len / 2, 0, 0, Math.PI * 2);
  pen.fill();
  pen.restore();
}
