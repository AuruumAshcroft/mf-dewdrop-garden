// render.js — draws every frame of Dewdrop Garden on a single canvas: the
// sky and grass, three beds of crops in five growth stages, the tool held in
// the hand, the seed shop and harvest basket, and the season calendar.
// Everything is painted with canvas paths; no image or web-font loading.
//
// Reading guide: the exported `render` frame driver sits at the top, then
// the small canvas helpers it leans on, then the scene painters (sky,
// grass, popups, cursor), then the four screen areas, then the overlays,
// then one painter per plant shape plus the three hand tools.

import { CROPS, PALETTE, VIEW_W, VIEW_H, SEASON_LENGTH, GOAL_COINS, cropById } from './config.js';
import { stageOf, isReady, sellPrice, STAGE_NAMES, seasonOf, dayInSeason, specialKind } from './crops.js';
import { countReady, countPlanted, seasonName, dayInSeasonOf } from './garden.js';
import { LEFT_PANEL, RIGHT_PANEL, GARDEN, BOTTOM_BAR, END_DAY_BTN, MUTE_BTN, HELP_BTN, CALENDAR, SEED_LIST, SEED_BUY_BTN, HARVEST_LIST, TOOL_LIST, bedRect, plotRect, inside } from './layout.js';

// ---------------------------------------------------------------------------
// Frame driver — one frame, painted back to front
// ---------------------------------------------------------------------------

// One frame: backdrop, the four screen areas, popups, the held tool, then
// whichever overlay (title, day recap, season end, help) is currently open.
export function render(c, g, ui, t) {
  drawSky(c, t); drawGrass(c);
  drawTopBar(c, g, ui); drawLeftPanel(c, g); drawGarden(c, g, ui, t); drawRightPanel(c, g, t); drawBottomBar(c, g);
  drawPopups(c, g); drawCursor(c, g, ui, t);
  if (ui.screen === 'title') drawTitle(c);
  if (ui.screen === 'day') drawDayModal(c, g, ui);
  if (ui.screen === 'season') drawSeasonModal(c, g);
  if (ui.showHelp) drawHelp(c);
}

// ---------------------------------------------------------------------------
// Small canvas helpers
// ---------------------------------------------------------------------------

export function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function drawText(c, s, x, y, size, color, weight, align) {
  const heft = weight || 600;
  c.fillStyle = color; c.font = `${heft} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  c.textAlign = align || 'left'; c.textBaseline = 'alphabetic'; c.fillText(s, x, y);
}

// Split a string into lines that fit maxWidth, breaking only between words.
function wrapText(c, s, maxWidth) {
  const rows = [];
  let current = '';
  for (const word of s.split(' ')) {
    const candidate = current ? current + ' ' + word : word;
    if (c.measureText(candidate).width > maxWidth && current) { rows.push(current); current = word; }
    else current = candidate;
  }
  if (current) rows.push(current);
  return rows;
}

function drawPanel(c, r) {
  c.fillStyle = PALETTE.panel; roundRect(c, r.x, r.y, r.w, r.h, 12); c.fill();
  c.strokeStyle = PALETTE.panelEdge; c.lineWidth = 2; c.stroke();
}

function drawLeaf(c, x, y, len, angle, color) {
  c.save(); c.translate(x, y); c.rotate(angle); c.fillStyle = color;
  c.beginPath(); c.ellipse(0, -len / 2, len * 0.32, len / 2, 0, 0, Math.PI * 2); c.fill(); c.restore();
}

function drawButton(c, r, label, enabled, accent) {
  c.fillStyle = enabled ? (accent || '#e4572e') : '#9aa08e';
  roundRect(c, r.x, r.y, r.w, r.h, 9); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.15)'; c.lineWidth = 1; c.stroke();
  drawText(c, label, r.x + r.w / 2, r.y + r.h / 2 + 6, 17, '#fff', 700, 'center');
}

// ---------------------------------------------------------------------------
// Backdrop: sky, grass, floating popups and the tool cursor
// ---------------------------------------------------------------------------

// Sky wash, a sun with a pale halo, and three clouds sliding slowly along
// (held still when the clock is frozen, as in screenshots).
function drawSky(c, t) {
  const grad = c.createLinearGradient(0, 0, 0, 300);
  grad.addColorStop(0, PALETTE.skyTop); grad.addColorStop(1, PALETTE.skyBottom);
  c.fillStyle = grad; c.fillRect(0, 0, VIEW_W, VIEW_H);
  c.fillStyle = '#ffd94d'; c.beginPath(); c.arc(1180, 96, 30, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,217,77,0.35)'; c.beginPath(); c.arc(1180, 96, 44, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 3; i += 1) {
    const cx = ((280 + i * 320 + t * 6) % 1400) - 100, cy = 70 + i * 26;
    c.beginPath(); c.ellipse(cx, cy, 46, 16, 0, 0, Math.PI * 2); c.ellipse(cx + 30, cy + 4, 34, 13, 0, 0, Math.PI * 2); c.fill();
  }
}

// Grass field dotted with a fixed scatter of darker tufts.
function drawGrass(c) {
  c.fillStyle = PALETTE.grass; c.fillRect(0, 56, VIEW_W, VIEW_H - 56);
  c.fillStyle = PALETTE.grassDark;
  for (let i = 0; i < 60; i += 1) c.fillRect((i * 97) % VIEW_W, 420 + ((i * 53) % 320), 14, 3);
}

// Coin popups drifting up and fading as their remaining life runs down.
function drawPopups(c, g) {
  for (const p of g.popups) {
    c.globalAlpha = Math.max(0, p.life);
    drawText(c, p.text, p.x, p.y - (1 - p.life) * 34, 18, p.color, 800, 'center');
    c.globalAlpha = 1;
  }
}

// The held tool drawn at the pointer. The can also drips animated drops
// over the plot underneath the pointer.
function drawCursor(c, g, ui, t) {
  if (ui.mouse.inCanvas === false || ui.screen !== 'play' || ui.showHelp) return;
  const x = ui.mouse.x, y = ui.mouse.y;
  if (g.tool === 'water') {
    drawCan(c, x, y - 6, 0.85, -0.35, '#3fa7d6');
    if (ui.hoverPlot) {
      const r = plotRect(ui.hoverPlot.bed, ui.hoverPlot.index);
      c.fillStyle = 'rgba(63,167,214,0.85)';
      for (let i = 0; i < 4; i += 1) {
        const dx = -14 + i * 9 + Math.sin(t * 6 + i * 2) * 2, dy = r.y + 18 + ((t * 90 + i * 22) % 40);
        c.beginPath(); c.arc(r.x + r.w / 2 + dx, dy, 3, 0, Math.PI * 2); c.fill();
      }
    }
  } else if (g.tool === 'plant') drawSpade(c, x, y - 4, 1);
  else drawBasket(c, x, y - 4, 1);
}

// ---------------------------------------------------------------------------
// Top bar: title, coins, season day, weather, and the header buttons
// ---------------------------------------------------------------------------

function drawTopBar(c, g, ui) {
  c.fillStyle = 'rgba(47,58,36,0.92)'; c.fillRect(0, 0, VIEW_W, 56);
  drawText(c, '🌱 DEWDROP GARDEN', 16, 36, 24, '#fff8e7', 800);
  drawText(c, `🪙 ${g.coins} coins`, 320, 35, 19, '#ffd94d', 700);
  drawText(c, `Earned: ${g.earned} / ${GOAL_COINS}`, 448, 35, 13, '#cfe8b0', 600);
  const sn = seasonOf(g.day);
  drawText(c, `Day ${g.day} · ${sn.name}`, 700, 35, 19, '#ffffff', 700, 'center');
  const rainy = g.weather === 'rain';
  drawText(c, rainy ? '🌧 Rain — free watering!' : '☀️ Sunny', 838, 35, 15, rainy ? '#9fd4ff' : '#ffe9a3', 600);
  drawButton(c, HELP_BTN, '?', true, '#5c6b4a');
  drawButton(c, MUTE_BTN, ui.muted ? '🔇' : '🔊', true, '#5c6b4a');
  drawButton(c, END_DAY_BTN, '🌙 End Day ⏎', true, '#e4572e');
}

// ---------------------------------------------------------------------------
// Left panel: calendar, seed shop, harvest basket
// ---------------------------------------------------------------------------

function drawLeftPanel(c, g) {
  drawPanel(c, LEFT_PANEL); drawCalendar(c, g); drawSeedShop(c, g); drawHarvestList(c, g);
}

// The 28-day season calendar: today stands out in gold, rain / market /
// festival days carry their icons, and the season bonus legend sits below.
function drawCalendar(c, g) {
  drawText(c, 'SEASON CALENDAR', 20, 88, 14, PALETTE.inkSoft, 800);
  const sn = seasonOf(g.day);
  drawText(c, sn.name.toUpperCase(), 158, 88, 14, '#e4572e', 800);
  const marks = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  for (let k = 0; k < 7; k += 1) drawText(c, marks[k], CALENDAR.x + k * (CALENDAR.cellW + CALENDAR.gap) + CALENDAR.cellW / 2, 108, 11, PALETTE.inkSoft, 700, 'center');
  const today = dayInSeason(g.day);
  for (let d = 1; d <= SEASON_LENGTH; d += 1) {
    const col = (d - 1) % 7, row = Math.floor((d - 1) / 7);
    const x = CALENDAR.x + col * (CALENDAR.cellW + CALENDAR.gap), y = CALENDAR.y + 18 + row * (CALENDAR.cellH + CALENDAR.gap);
    const kind = specialKind(g.day - today + d);
    const fill = d === today ? '#f2b705' : kind === 'rain' ? '#cfe8ff' : kind === 'market' ? '#ffe9a3' : kind === 'festival' ? '#ffd3e0' : '#eef3df';
    c.fillStyle = fill; roundRect(c, x, y, CALENDAR.cellW, CALENDAR.cellH, 5); c.fill();
    if (d === today) { c.strokeStyle = '#b8860b'; c.lineWidth = 2; c.stroke(); }
    drawText(c, String(d), x + CALENDAR.cellW / 2, y + 17, 12, d === today ? '#5a3d00' : PALETTE.ink, 700, 'center');
    if (kind === 'rain') drawText(c, '💧', x + CALENDAR.cellW / 2, y + 26, 9, '#3fa7d6', 700, 'center');
    if (kind === 'market') drawText(c, '★', x + CALENDAR.cellW / 2, y + 26, 10, '#b8860b', 700, 'center');
    if (kind === 'festival') drawText(c, '✿', x + CALENDAR.cellW / 2, y + 26, 10, '#c73e52', 700, 'center');
  }
  drawText(c, '★ ' + sn.bonus, 20, 242, 12, PALETTE.inkSoft, 600);
  drawText(c, '💧 rain days water free · ★ market ×2', 20, 260, 12, PALETTE.inkSoft, 600);
  drawText(c, '✿ Day 14 festival: pumpkins +50%', 20, 278, 12, PALETTE.inkSoft, 600);
}

// One shop row per crop: a grown plant icon wearing a seed-count badge, name
// and hotkey, grow time and sell price, with a buy button on the right.
function drawSeedShop(c, g) {
  const sn = seasonOf(g.day), today = dayInSeason(g.day);
  drawText(c, 'SEED SHOP — click to select', 20, 302, 12, PALETTE.inkSoft, 800);
  for (let k = 0; k < CROPS.length; k += 1) {
    const cr = CROPS[k], y = SEED_LIST.y + k * SEED_LIST.rowH, isSel = g.selectedCrop === cr.id;
    c.fillStyle = isSel ? '#fff3c4' : '#f4eeda';
    roundRect(c, SEED_LIST.x, y, SEED_LIST.w, SEED_LIST.rowH - 6, 8); c.fill();
    if (isSel) { c.strokeStyle = '#f2b705'; c.lineWidth = 2; c.stroke(); }
    drawPlant(c, cr, 3, SEED_LIST.x + 22, y + 32, 0, false);
    const have = g.seeds[cr.id] || 0;
    c.fillStyle = '#f2b705'; c.beginPath(); c.arc(SEED_LIST.x + 36, y + 10, 10, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#b8860b'; c.lineWidth = 1.5; c.stroke();
    drawText(c, String(have), SEED_LIST.x + 36, y + 14, 11, '#5a3d00', 800, 'center');
    drawText(c, `${cr.key} · ${cr.name}`, SEED_LIST.x + 42, y + 16, 13, PALETTE.ink, 700);
    const tag = cr.seasons.includes(sn.name) ? ' ★season' : '';
    drawText(c, `${cr.daysToGrow}d · sell ${sellPrice(cr, sn.name, today)}c${tag}`, SEED_LIST.x + 42, y + 32, 11, PALETTE.inkSoft, 600);
    drawButton(c, { x: SEED_LIST.x + SEED_LIST.w - SEED_BUY_BTN.w - 6, y: y + 6, w: SEED_BUY_BTN.w, h: SEED_BUY_BTN.h }, `+${cr.seedCost}c`, g.coins >= cr.seedCost, '#3f9e4d');
  }
}

// What the basket holds: one coloured dot and count per crop, plus the total.
function drawHarvestList(c, g) {
  drawText(c, 'HARVEST BASKET', 20, 586, 12, PALETTE.inkSoft, 800);
  let total = 0;
  for (let k = 0; k < CROPS.length; k += 1) {
    const cr = CROPS[k], n = g.harvest[cr.id] || 0, y = HARVEST_LIST.y + k * HARVEST_LIST.rowH;
    total += n;
    c.fillStyle = n > 0 ? cr.fruit : '#c9c2ae'; c.beginPath(); c.arc(HARVEST_LIST.x + 8, y + 7, 6, 0, Math.PI * 2); c.fill();
    drawText(c, cr.name, HARVEST_LIST.x + 20, y + 11, 12, n > 0 ? PALETTE.ink : '#9aa08e', 600);
    drawText(c, `×${n}`, HARVEST_LIST.x + 150, y + 11, 12, PALETTE.ink, 700);
  }
  drawText(c, `Total harvested: ${total}`, 20, 730, 12, PALETTE.inkSoft, 700);
}

// ---------------------------------------------------------------------------
// Garden: header, beds of plots, and the decoration strip
// ---------------------------------------------------------------------------

function drawGarden(c, g, ui, t) {
  drawGardenTitle(c, g);
  for (let b = 0; b < 3; b += 1) drawBed(c, g, ui, t, b);
  drawDecor(c, t);
}

function drawGardenTitle(c, g) {
  drawText(c, 'YOUR GARDEN', GARDEN.x, 92, 20, '#ffffff', 800);
  const ready = countReady(g), planted = countPlanted(g);
  drawText(c, `${planted} planted · ${ready} ready to harvest`, GARDEN.x + 170, 90, 14, '#ffffff', 600);
  if (ready > 0) {
    c.fillStyle = '#f2b705'; roundRect(c, GARDEN.x + 430, 70, 210, 26, 13); c.fill();
    drawText(c, `✦ ${ready} crop${ready === 1 ? '' : 's'} READY! ✦`, GARDEN.x + 535, 88, 13, '#5a3d00', 800, 'center');
  }
}

// The throbbing golden halo and circling sparkles around a ready crop.
function drawGlow(c, pr, t) {
  const cx = pr.x + pr.w / 2;
  c.fillStyle = 'rgba(242,183,5,0.35)'; c.beginPath(); c.arc(cx, pr.y + 42, 34 + Math.sin(t * 4) * 3, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#fff3b0';
  for (let s = 0; s < 3; s += 1) {
    const a = t * 2 + s * 2.1;
    c.beginPath(); c.arc(cx + Math.cos(a) * 26, pr.y + 40 + Math.sin(a) * 22, 2.5, 0, Math.PI * 2); c.fill();
  }
}

// The stage pill over the plant and the row of growth dots under it: one dot
// per watered day needed, gold once that day of growth is earned.
function drawPlotLabels(c, crop, plot, pr, stage, readyNow) {
  const label = plot.wilted ? '💧 thirsty!' : readyNow ? 'READY!' : STAGE_NAMES[stage];
  const labelColor = plot.wilted || readyNow ? '#ffd94d' : '#ffffff';
  c.font = '800 11px system-ui, -apple-system, "Segoe UI", sans-serif';
  const labelW = c.measureText(label).width + 12;
  c.fillStyle = 'rgba(30,30,20,0.55)'; roundRect(c, pr.x + pr.w / 2 - labelW / 2, pr.y + 6, labelW, 18, 9); c.fill();
  drawText(c, label, pr.x + pr.w / 2, pr.y + 19, 11, labelColor, 800, 'center');
  const need = crop.daysToGrow;
  for (let d = 0; d < need; d += 1) {
    c.beginPath(); c.arc(pr.x + pr.w / 2 - (need - 1) * 5 + d * 10, pr.y + pr.h - 8, 3, 0, Math.PI * 2);
    c.fillStyle = d < plot.progress ? '#ffd94d' : 'rgba(255,255,255,0.45)'; c.fill();
  }
}

// One plot: the soil mound (dark and damp when wet, pale when dry), a hover
// outline in the tool's colour, and the plant — or "empty" when bare.
function drawPlot(c, g, ui, t, b, i) {
  const pr = plotRect(b, i), plot = g.beds[b][i];
  c.fillStyle = plot.moist ? PALETTE.soilMoist : PALETTE.soilDry;
  roundRect(c, pr.x, pr.y, pr.w, pr.h, 10); c.fill();
  c.strokeStyle = PALETTE.soilFurrow; c.lineWidth = 2;
  c.beginPath(); c.moveTo(pr.x + 10, pr.y + pr.h - 14); c.lineTo(pr.x + pr.w - 10, pr.y + pr.h - 14); c.stroke();
  if (plot.moist) {
    c.fillStyle = 'rgba(63,167,214,0.5)';
    for (const [dx, dy] of [[-20, 12], [8, 8], [22, 16]]) {
      c.beginPath(); c.ellipse(pr.x + pr.w / 2 + dx, pr.y + dy, 5, 3, 0, 0, Math.PI * 2); c.fill();
    }
  }
  const hovered = ui.hoverPlot && ui.hoverPlot.bed === b && ui.hoverPlot.index === i && ui.screen === 'play';
  if (hovered) {
    c.strokeStyle = g.tool === 'water' ? '#3fa7d6' : '#f2b705'; c.lineWidth = 3;
    roundRect(c, pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4, 12); c.stroke();
  }
  if (plot.crop) {
    const crop = cropById(plot.crop), season = seasonName(g), stage = stageOf(plot, season), readyNow = isReady(plot, season);
    if (readyNow) drawGlow(c, pr, t);
    drawPlant(c, crop, stage, pr.x + pr.w / 2, pr.y + pr.h - 22, t, plot.wilted);
    drawPlotLabels(c, crop, plot, pr, stage, readyNow);
  } else {
    drawText(c, 'empty', pr.x + pr.w / 2, pr.y + pr.h / 2 + 4, 12, 'rgba(255,255,255,0.55)', 600, 'center');
  }
}

// A wooden bed frame holding eight plots.
function drawBed(c, g, ui, t, b) {
  const r = bedRect(b);
  c.fillStyle = PALETTE.bedWood; roundRect(c, r.x - 6, r.y - 6, r.w + 12, r.h + 12, 10); c.fill();
  c.fillStyle = PALETTE.bedWoodDark; c.fillRect(r.x - 6, r.y - 6, r.w + 12, 5);
  for (let i = 0; i < 8; i += 1) drawPlot(c, g, ui, t, b, i);
}

// Decoration strip: pond, scarecrow, flowers, butterfly
function drawDecor(c, t) {
  c.fillStyle = '#6fc3e8'; c.beginPath(); c.ellipse(360, 640, 90, 34, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#4aa8d2'; c.beginPath(); c.ellipse(360, 646, 70, 24, 0, 0, Math.PI * 2); c.fill();
  drawText(c, '💧 the pond', 360, 646, 13, '#ffffff', 700, 'center');
  c.strokeStyle = '#6f4525'; c.lineWidth = 5;
  c.beginPath(); c.moveTo(930, 600); c.lineTo(930, 690); c.moveTo(895, 625); c.lineTo(965, 625); c.stroke();
  c.fillStyle = '#f2b705'; c.beginPath(); c.moveTo(930, 592); c.lineTo(958, 606); c.lineTo(930, 620); c.lineTo(902, 606); c.closePath(); c.fill();
  c.fillStyle = '#e4572e'; roundRect(c, 908, 622, 44, 40, 6); c.fill();
  drawText(c, 'scarecrow Sam', 930, 712, 12, '#ffffff', 700, 'center');
  const petals = ['#ff7eb6', '#ffd94d', '#c99df2'];
  for (let i = 0; i < 8; i += 1) {
    const fx = 560 + i * 38;
    c.strokeStyle = '#3f9e4d'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(fx, 690); c.lineTo(fx, 668); c.stroke();
    c.fillStyle = petals[i % 3]; c.beginPath(); c.arc(fx, 662, 7, 0, Math.PI * 2); c.fill();
  }
  const bx = 700 + Math.sin(t * 0.7) * 40, by = 600 + Math.cos(t * 1.1) * 12;
  c.fillStyle = '#ff9ecf'; c.beginPath();
  for (const [ox, tilt] of [[-6, -0.4], [6, 0.4]]) c.ellipse(bx + ox, by, 8, 5, tilt, 0, Math.PI * 2);
  c.fill();
}

// ---------------------------------------------------------------------------
// Right panel: tools, chosen seed, season goal, garden log
// ---------------------------------------------------------------------------

function drawRightPanel(c, g, t) {
  drawPanel(c, RIGHT_PANEL); drawTools(c, g); drawSeedCard(c, g, t); drawGoal(c, g); drawLog(c, g);
}

// The three tools with their hotkey hints; the one in hand is outlined.
function drawTools(c, g) {
  drawText(c, 'TOOLS — in your hand', 1042, 88, 14, PALETTE.inkSoft, 800);
  const list = [
    { id: 'plant', name: 'Trowel · Plant', hint: 'Q — click an empty plot', color: '#8a5a33' },
    { id: 'water', name: 'Watering Can', hint: 'W — click a plot to water', color: '#3fa7d6' },
    { id: 'harvest', name: 'Harvest Basket', hint: 'E — click a READY crop', color: '#e4572e' },
  ];
  for (let k = 0; k < list.length; k += 1) {
    const tl = list[k], y = TOOL_LIST.y + k * TOOL_LIST.rowH, isOn = g.tool === tl.id;
    c.fillStyle = isOn ? '#dff3ff' : '#f4eeda';
    roundRect(c, TOOL_LIST.x, y, TOOL_LIST.w, TOOL_LIST.rowH - 6, 8); c.fill();
    if (isOn) { c.strokeStyle = tl.color; c.lineWidth = 3; c.stroke(); }
    if (tl.id === 'plant') drawSpade(c, TOOL_LIST.x + 28, y + 30, 1);
    if (tl.id === 'water') drawCan(c, TOOL_LIST.x + 28, y + 28, 0.8, -0.3);
    if (tl.id === 'harvest') drawBasket(c, TOOL_LIST.x + 28, y + 28, 0.9);
    drawText(c, isOn ? tl.name + ' ✓' : tl.name, TOOL_LIST.x + 58, y + 22, 14, PALETTE.ink, 700);
    drawText(c, tl.hint, TOOL_LIST.x + 58, y + 40, 11, PALETTE.inkSoft, 600);
  }
}

// The chosen seed card: a grown plant, the name, a two-line blurb, and the
// seed count, cost, sell price and grow time.
function drawSeedCard(c, g, t) {
  const crop = cropById(g.selectedCrop);
  drawText(c, 'SELECTED SEED', 1042, 316, 12, PALETTE.inkSoft, 800);
  c.fillStyle = '#f4eeda'; roundRect(c, 1038, 324, 226, 108, 10); c.fill();
  drawPlant(c, crop, 4, 1078, 408, t, false);
  drawText(c, crop.name, 1108, 352, 15, PALETTE.ink, 800);
  c.font = '600 11px system-ui, -apple-system, "Segoe UI", sans-serif';
  const rows = wrapText(c, crop.blurb, 148).slice(0, 2);
  for (let k = 0; k < rows.length; k += 1) drawText(c, rows[k], 1108, 370 + k * 14, 11, PALETTE.inkSoft, 600);
  const have = g.seeds[crop.id] || 0;
  drawText(c, `Seeds ×${have} · cost ${crop.seedCost}c`, 1108, 404, 11, PALETTE.ink, 600);
  const price = sellPrice(crop, seasonName(g), dayInSeasonOf(g));
  drawText(c, `Sells ${price}c · ${crop.daysToGrow} watered days`, 1108, 420, 11, PALETTE.ink, 600);
}

// The season goal shown as a progress bar filled by coins earned.
function drawGoal(c, g) {
  drawText(c, 'SEASON GOAL', 1042, 462, 12, PALETTE.inkSoft, 800);
  drawText(c, `Earn ${GOAL_COINS} coins by Day ${SEASON_LENGTH}`, 1042, 482, 12, PALETTE.ink, 600);
  c.fillStyle = '#e5dcc0'; roundRect(c, 1038, 490, 226, 16, 8); c.fill();
  const filled = Math.max(8, 226 * Math.min(1, g.earned / GOAL_COINS));
  c.fillStyle = '#f2b705'; roundRect(c, 1038, 490, filled, 16, 8); c.fill();
  drawText(c, `${g.earned} / ${GOAL_COINS}`, 1151, 530, 12, PALETTE.ink, 700, 'center');
}

// Garden log, wrapped to fit the panel, newest first
function drawLog(c, g) {
  drawText(c, 'GARDEN LOG', 1042, 560, 12, PALETTE.inkSoft, 800);
  c.font = '600 11.5px system-ui, -apple-system, "Segoe UI", sans-serif';
  let y = 580;
  const newest = g.log[0];
  for (const line of g.log) {
    if (y > 740) break;
    const parts = wrapText(c, '• ' + line, 222).slice(0, 2);
    for (const part of parts) {
      if (y > 740) break;
      drawText(c, part, 1042, y, 11.5, line === newest ? PALETTE.ink : PALETTE.inkSoft, line === newest ? 700 : 600);
      y += 15;
    }
    y += 3;
  }
}

// ---------------------------------------------------------------------------
// Bottom bar: hotkey reminder left, the held tool's hint right
// ---------------------------------------------------------------------------

function drawBottomBar(c, g) {
  c.fillStyle = 'rgba(47,58,36,0.92)'; c.fillRect(0, BOTTOM_BAR.y, BOTTOM_BAR.w, BOTTOM_BAR.h);
  const hint = g.tool === 'plant' ? 'Click an empty plot to plant the selected seed.' : g.tool === 'water' ? 'Click a plot to water it — watered crops grow overnight.' : 'Click a glowing READY crop to harvest it for coins.';
  drawText(c, '1–6 seeds · Q plant · W water · E harvest · Space end day · M mute · H help', 16, 782, 13, '#cfe8b0', 600);
  drawText(c, hint, 1272, 782, 13, '#ffd94d', 700, 'right');
}

// ---------------------------------------------------------------------------
// Overlays: title screen, day recap, season end, and help — each dims the
// garden behind a centred card
// ---------------------------------------------------------------------------

function dim(c) { c.fillStyle = 'rgba(20,30,15,0.55)'; c.fillRect(0, 0, VIEW_W, VIEW_H); }

function drawModal(c, x, y, w, h) {
  c.fillStyle = PALETTE.panel; roundRect(c, x, y, w, h, 16); c.fill();
  c.strokeStyle = PALETTE.panelEdge; c.lineWidth = 3; c.stroke();
}

function drawTitle(c) {
  dim(c); drawModal(c, 290, 110, 700, 560);
  drawText(c, '🌱', 640, 200, 64, '#3f9e4d', 700, 'center');
  drawText(c, 'DEWDROP GARDEN', 640, 250, 44, PALETTE.ink, 800, 'center');
  drawText(c, 'A little garden, a whole season. Plant, water, harvest —', 640, 292, 17, PALETTE.inkSoft, 600, 'center');
  drawText(c, 'and earn 500 coins before Day 28 ends.', 640, 316, 17, PALETTE.inkSoft, 600, 'center');
  drawText(c, '🌦 Rain waters for free · ★ Market Day 21 pays double', 640, 356, 15, PALETTE.ink, 600, 'center');
  drawText(c, '✿ Festival Day 14: pumpkins +50% · Spring loves radish & lettuce', 640, 380, 15, PALETTE.ink, 600, 'center');
  drawText(c, 'HOW TO PLAY', 640, 424, 14, '#e4572e', 800, 'center');
  drawText(c, '1–6 pick a seed · Q plant · W water · E harvest', 640, 450, 15, PALETTE.ink, 600, 'center');
  drawText(c, 'Click a plot with the tool in hand · Space ends the day', 640, 474, 15, PALETTE.ink, 600, 'center');
  drawText(c, 'Watered crops grow overnight. Thirsty crops wilt — water them!', 640, 498, 15, PALETTE.ink, 600, 'center');
  drawButton(c, { x: 490, y: 560, w: 300, h: 64 }, '▶  START GARDENING', true, '#3f9e4d');
  drawText(c, 'or press Enter', 640, 652, 12, PALETTE.inkSoft, 600, 'center');
}

function drawDayModal(c, g, ui) {
  dim(c); drawModal(c, 390, 170, 500, 400);
  drawText(c, `🌙 Day ${g.day - 1} ends — Day ${g.day} begins`, 640, 220, 22, PALETTE.ink, 800, 'center');
  const s = ui.daySummary || { grew: 0, wilted: 0, ready: 0, weather: g.weather, special: null };
  drawText(c, `🌱 ${s.grew} crop${s.grew === 1 ? '' : 's'} grew overnight`, 640, 268, 16, PALETTE.ink, 600, 'center');
  drawText(c, `✦ ${s.ready} crop${s.ready === 1 ? '' : 's'} ready to harvest`, 640, 296, 16, PALETTE.ink, 600, 'center');
  if (s.wilted > 0) drawText(c, `🥀 ${s.wilted} wilted from thirst — water them!`, 640, 324, 16, '#b81f16', 700, 'center');
  drawText(c, s.weather === 'rain' ? '🌧 Rain today — every bed is watered free!' : '☀️ Sunny today — keep those cans full.', 640, 352, 16, PALETTE.ink, 600, 'center');
  if (s.special === 'market') drawText(c, '★ MARKET DAY — everything sells DOUBLE!', 640, 380, 16, '#b8860b', 800, 'center');
  if (s.special === 'festival') drawText(c, '✿ SPRING FESTIVAL — pumpkins pay +50%!', 640, 380, 16, '#c73e52', 800, 'center');
  drawText(c, `Coins: ${g.coins} · Earned: ${g.earned} / ${GOAL_COINS}`, 640, 420, 16, PALETTE.ink, 700, 'center');
  drawButton(c, { x: 540, y: 520, w: 200, h: 48 }, 'Continue ☀️', true, '#3f9e4d');
}

function drawSeasonModal(c, g) {
  dim(c); drawModal(c, 340, 120, 600, 500);
  drawText(c, '🎉 SEASON COMPLETE!', 640, 180, 34, PALETTE.ink, 800, 'center');
  drawText(c, `You earned ${g.earned} coins in ${SEASON_LENGTH} days.`, 640, 224, 18, PALETTE.inkSoft, 600, 'center');
  drawText(c, '★'.repeat(g.stars) + '☆'.repeat(3 - g.stars), 640, 290, 54, '#f2b705', 800, 'center');
  const verdict = g.stars === 3 ? 'A legendary harvest! The whole village talks about your garden.' : g.stars === 2 ? 'A splendid season — baskets overflowing!' : g.stars === 1 ? 'Goal reached! Dewdrop Garden thrives.' : 'The garden survives — next season, plant earlier and water daily!';
  drawText(c, verdict, 640, 330, 16, PALETTE.ink, 600, 'center');
  let total = 0;
  for (const k of Object.keys(g.harvest)) total += g.harvest[k];
  drawText(c, `Harvested ${total} crops · ${countPlanted(g)} still growing`, 640, 366, 15, PALETTE.inkSoft, 600, 'center');
  drawText(c, 'Next season is Summer — tomatoes and corn pay best.', 640, 392, 15, PALETTE.ink, 600, 'center');
  drawText(c, 'Start a fresh Spring and beat your score.', 640, 416, 15, PALETTE.inkSoft, 600, 'center');
  drawButton(c, { x: 520, y: 560, w: 240, h: 52 }, '↻  Play Again', true, '#3f9e4d');
  drawText(c, 'or press R for a fresh Spring', 640, 640, 12, PALETTE.inkSoft, 600, 'center');
}

function drawHelp(c) {
  dim(c); drawModal(c, 340, 140, 600, 460);
  drawText(c, 'HOW TO PLAY', 640, 190, 26, PALETTE.ink, 800, 'center');
  const rows = [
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
  for (let k = 0; k < rows.length; k += 1) drawText(c, rows[k], 640, 232 + k * 32, 15, PALETTE.ink, 600, 'center');
  drawText(c, 'Click anywhere to close', 640, 576, 13, PALETTE.inkSoft, 600, 'center');
}

// ---------------------------------------------------------------------------
// Plants — one painter per crop shape, all centred at (0, 0) on the soil.
// Stage 0 seed dots, 1 sprout, 2 growing, 3 grown, 4 ready with bright fruit.
// ---------------------------------------------------------------------------

// One plant, painted for its crop and stage at (x, y) on the soil. A ready
// plant sways gently; a wilted one comes out in dry, browned colours with
// its leaves hanging.
export function drawPlant(c, crop, stage, px, py, t, wilted) {
  const leaf = wilted ? '#8a7a3a' : crop.leaf, fruit = wilted ? '#7a5a3a' : crop.fruit;
  const bob = stage === 4 ? Math.sin(t * 3 + px) * 1.5 : 0, droop = wilted ? 0.9 : 0;
  c.save(); c.translate(px, py + bob);
  if (stage === 0) drawSeedDots(c, wilted);
  else if (stage === 1) drawSprout(c, leaf);
  else if (crop.id === 'corn') drawCorn(c, stage, leaf, fruit, droop);
  else if (crop.id === 'pumpkin') drawPumpkin(c, crop, stage, leaf, fruit, droop);
  else if (crop.id === 'lettuce') drawLettuce(c, stage, leaf, fruit, wilted, droop);
  else drawBush(c, crop, stage, leaf, fruit, droop);
  c.restore();
}

// Three seed dots in a row, the first thing a fresh plot shows.
function drawSeedDots(c, wilted) {
  c.fillStyle = wilted ? '#6b5a3a' : '#5a3d22';
  for (const [dx, dy] of [[-8, 0], [0, -3], [8, 1]]) { c.beginPath(); c.arc(dx, dy, 3, 0, Math.PI * 2); c.fill(); }
}

// Two leaves on a short stem: the sprout shared by every crop at stage 1.
function drawSprout(c, leaf) {
  drawLeaf(c, 0, 0, 16, -0.5, leaf); drawLeaf(c, 0, 0, 16, 0.5, leaf);
  c.strokeStyle = leaf; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -8); c.stroke();
}

// Corn: a tall stalk with paired leaves and, once ready, a yellow cob.
function drawCorn(c, stage, leaf, fruit, droop) {
  const top = stage === 2 ? -26 : -44;
  c.strokeStyle = leaf; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, top); c.stroke();
  drawLeaf(c, 0, -14, 22, -0.9 - droop, leaf); drawLeaf(c, 0, -20, 22, 0.9 + droop, leaf);
  if (stage >= 3) { drawLeaf(c, 0, -32, 20, -0.7 - droop, leaf); drawLeaf(c, 0, -36, 20, 0.7 + droop, leaf); }
  if (stage === 4) {
    c.fillStyle = fruit; roundRect(c, -6, -34, 12, 22, 6); c.fill();
    c.fillStyle = '#fff3b0';
    for (let k = 0; k < 3; k += 1) c.fillRect(-4, -30 + k * 6, 8, 2);
  }
}

// Pumpkin: wide leaves low over the soil, one round fruit from stage 3.
function drawPumpkin(c, crop, stage, leaf, fruit, droop) {
  drawLeaf(c, -6, -4, 26, -1.1 - droop, leaf); drawLeaf(c, 6, -4, 26, 1.1 + droop, leaf); drawLeaf(c, 0, -12, 24, 0, leaf);
  if (stage >= 3) {
    const shade = stage === 4 ? fruit : '#7fae4e', radius = stage === 4 ? 13 : 8;
    c.fillStyle = shade; c.beginPath(); c.arc(0, -2, radius, 0, Math.PI * 2); c.fill();
    c.strokeStyle = fruit === '#7fae4e' ? '#5d8a35' : crop.fruitDark; c.lineWidth = 2;
    for (const dx of [-5, 0, 5]) { c.beginPath(); c.moveTo(dx, -12); c.quadraticCurveTo(dx + 2, -2, dx, 8); c.stroke(); }
  }
}

// Lettuce: a fan of leaves, with a pale heart once ready.
function drawLettuce(c, stage, leaf, fruit, wilted, droop) {
  const fan = [[-10, -0.9, 22], [10, 0.9, 22], [-4, -0.35, 26], [4, 0.35, 26], [0, 0, 28]];
  for (const [dx, a, len] of fan) {
    const tilt = wilted ? a + droop * Math.sign(a || 1) : a;
    drawLeaf(c, dx * 0.4, -2, len, tilt, leaf);
  }
  if (stage === 4) { c.fillStyle = fruit; c.beginPath(); c.arc(0, -12, 7, 0, Math.PI * 2); c.fill(); }
}

// Radish, carrot, tomato: stem and leaves, fruit at the base or on the bush.
function drawBush(c, crop, stage, leaf, fruit, droop) {
  const top = stage === 2 ? -16 : -26;
  c.strokeStyle = leaf; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, top); c.stroke();
  drawLeaf(c, 0, -12, 20, -0.8 - droop, leaf); drawLeaf(c, 0, -16, 20, 0.8 + droop, leaf);
  if (stage >= 3) drawLeaf(c, 0, -24, 18, -0.2, leaf);
  if (stage < 3) return;
  if (crop.id === 'radish') {
    const radius = stage === 4 ? 11 : 7;
    c.fillStyle = fruit; c.beginPath(); c.arc(0, -2, radius, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(-3, -6, 3, 0, Math.PI * 2); c.fill();
    return;
  }
  if (crop.id === 'carrot') {
    const tip = stage === 4 ? 16 : 10;
    c.fillStyle = fruit; c.beginPath(); c.moveTo(-6, -2); c.lineTo(6, -2); c.lineTo(0, tip); c.closePath(); c.fill();
    return;
  }
  // tomato: red fruits hanging on the bush
  const spots = [[-9, -14], [9, -10], [0, -22]], count = stage === 4 ? 3 : 1, size = stage === 4 ? 7 : 5;
  for (let k = 0; k < count; k += 1) {
    const [sx, sy] = spots[k];
    c.fillStyle = fruit; c.beginPath(); c.arc(sx, sy, size, 0, Math.PI * 2); c.fill();
    c.fillStyle = crop.fruitDark; c.beginPath(); c.arc(sx, sy - 2, 2, 0, Math.PI * 2); c.fill();
  }
}

// ---------------------------------------------------------------------------
// The three hand tools, painted at the cursor and in the tool list
// ---------------------------------------------------------------------------

function drawCan(c, x, y, scale, tilt, color) {
  const body = color || '#3fa7d6';
  c.save(); c.translate(x, y); c.rotate(tilt); c.scale(scale, scale);
  c.fillStyle = body; roundRect(c, -22, -14, 44, 30, 8); c.fill();
  c.fillStyle = '#2b7ea6'; roundRect(c, -22, -14, 44, 8, 8); c.fill();
  c.strokeStyle = '#2b7ea6'; c.lineWidth = 5; c.beginPath(); c.arc(24, 2, 12, -Math.PI / 2, Math.PI / 2); c.stroke();
  c.strokeStyle = body; c.lineWidth = 7; c.beginPath(); c.moveTo(-22, -6); c.lineTo(-44, -20); c.stroke();
  c.fillStyle = '#2b7ea6'; c.beginPath(); c.arc(-46, -21, 6, 0, Math.PI * 2); c.fill();
  c.restore();
}

function drawSpade(c, x, y, scale) {
  c.save(); c.translate(x, y); c.scale(scale, scale); c.rotate(0.5);
  c.fillStyle = '#8a5a33'; roundRect(c, -4, -22, 8, 20, 4); c.fill();
  c.fillStyle = '#c9ced6'; c.beginPath(); c.moveTo(-8, 0); c.lineTo(8, 0); c.lineTo(0, 26); c.closePath(); c.fill();
  c.restore();
}

function drawBasket(c, x, y, scale) {
  c.save(); c.translate(x, y); c.scale(scale, scale);
  c.fillStyle = '#b07a3e'; c.beginPath(); c.moveTo(-20, -6); c.lineTo(20, -6); c.lineTo(15, 14); c.lineTo(-15, 14); c.closePath(); c.fill();
  c.strokeStyle = '#8a5a33'; c.lineWidth = 3; c.beginPath(); c.arc(0, -6, 14, Math.PI, 0); c.stroke();
  c.fillStyle = '#e23b2e'; c.beginPath(); c.arc(-8, -10, 6, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f08a24'; c.beginPath(); c.arc(6, -12, 6, 0, Math.PI * 2); c.fill();
  c.restore();
}
