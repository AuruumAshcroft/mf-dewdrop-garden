// render.js — every pixel of Dewdrop Garden, drawn on one canvas: sky, beds with
// crops at five recognisable stages, the watering can in hand, the seed and harvest
// inventories, and the season calendar. No images, no fonts from the network.
//
// Organisation: canvas primitives first (rounded rectangles, text, panels, leaves),
// then one drawing function per plant type, then the three hand tools, then the
// top-level `render` entry point, which paints the scene in layers — sky and grass,
// the four screen regions, popups, the tool cursor, and finally any modal on top.
// Each region has its own function, and long regions are split into one helper per
// visual block, so a screen area can be found and changed without touching the rest.

import { CROPS, PALETTE, VIEW_W, VIEW_H, SEASON_LENGTH, GOAL_COINS } from './config.js';
import { cropById } from './config.js';
import { stageOf, isReady, sellPrice, STAGE_NAMES, seasonOf, dayInSeason, specialKind } from './crops.js';
import { countReady, countPlanted, seasonName, dayInSeasonOf } from './garden.js';
import {
  LEFT_PANEL, RIGHT_PANEL, GARDEN, BOTTOM_BAR, END_DAY_BTN, MUTE_BTN, HELP_BTN,
  CALENDAR, SEED_LIST, SEED_BUY_BTN, HARVEST_LIST, TOOL_LIST, bedRect, plotRect, inside,
} from './layout.js';

// ---------------------------------------------------------------------------
// Canvas primitives
// ---------------------------------------------------------------------------

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, weight, align) {
  ctx.fillStyle = color;
  ctx.font = `${weight || 600} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function wrapText(ctx, s, maxWidth) {
  const words = s.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function panel(ctx, r) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, r.x, r.y, r.w, r.h, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function leaf(ctx, x, y, len, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, -len / 2, len * 0.32, len / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Plants — one function per crop shape, all centred at (0, 0) on the soil.
// Stage 0 seed dots, 1 sprout, 2 growing, 3 mature, 4 ready with bright fruit.
// ---------------------------------------------------------------------------

// Three seed dots in a row, the first thing a planted plot shows.
function drawSeedDots(ctx, wilted) {
  ctx.fillStyle = wilted ? '#6b5a3a' : '#5a3d22';
  for (const [dx, dy] of [[-8, 0], [0, -3], [8, 1]]) {
    ctx.beginPath();
    ctx.arc(dx, dy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Two leaves and a short stem: the sprout every crop shares at stage 1.
function drawSprout(ctx, leafColor) {
  leaf(ctx, 0, 0, 16, -0.5, leafColor);
  leaf(ctx, 0, 0, 16, 0.5, leafColor);
  ctx.strokeStyle = leafColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -8);
  ctx.stroke();
}

// Corn: a tall stalk with paired leaves and, when ready, a yellow cob.
function drawCornPlant(ctx, stage, leafColor, fruitColor, droop) {
  ctx.strokeStyle = leafColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, stage === 2 ? -26 : -44);
  ctx.stroke();
  leaf(ctx, 0, -14, 22, -0.9 - droop, leafColor);
  leaf(ctx, 0, -20, 22, 0.9 + droop, leafColor);
  if (stage >= 3) {
    leaf(ctx, 0, -32, 20, -0.7 - droop, leafColor);
    leaf(ctx, 0, -36, 20, 0.7 + droop, leafColor);
  }
  if (stage === 4) {
    ctx.fillStyle = fruitColor;
    roundRect(ctx, -6, -34, 12, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#fff3b0';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(-4, -30 + i * 6, 8, 2);
    }
  }
}

// Pumpkin: broad leaves low over the soil, one round fruit from stage 3.
function drawPumpkinPlant(ctx, crop, stage, leafColor, fruitColor, droop) {
  leaf(ctx, -6, -4, 26, -1.1 - droop, leafColor);
  leaf(ctx, 6, -4, 26, 1.1 + droop, leafColor);
  leaf(ctx, 0, -12, 24, 0, leafColor);
  if (stage >= 3) {
    ctx.fillStyle = stage === 4 ? fruitColor : '#7fae4e';
    ctx.beginPath();
    ctx.arc(0, -2, stage === 4 ? 13 : 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = fruitColor === '#7fae4e' ? '#5d8a35' : crop.fruitDark;
    ctx.lineWidth = 2;
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.moveTo(dx, -12);
      ctx.quadraticCurveTo(dx + 2, -2, dx, 8);
      ctx.stroke();
    }
  }
}

// Lettuce: a fan of leaves, with a pale heart when ready.
function drawLettucePlant(ctx, stage, leafColor, fruitColor, wilted, droop) {
  for (const [dx, a, len] of [[-10, -0.9, 22], [10, 0.9, 22], [-4, -0.35, 26], [4, 0.35, 26], [0, 0, 28]]) {
    leaf(ctx, dx * 0.4, -2, len, a + (wilted ? droop * Math.sign(a || 1) : 0), leafColor);
  }
  if (stage === 4) {
    ctx.fillStyle = fruitColor;
    ctx.beginPath();
    ctx.arc(0, -12, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Radish, carrot, tomato: stem + leaves, fruit at the base or on the bush.
function drawBushCrop(ctx, crop, stage, leafColor, fruitColor, droop) {
  ctx.strokeStyle = leafColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, stage === 2 ? -16 : -26);
  ctx.stroke();
  leaf(ctx, 0, -12, 20, -0.8 - droop, leafColor);
  leaf(ctx, 0, -16, 20, 0.8 + droop, leafColor);
  if (stage >= 3) leaf(ctx, 0, -24, 18, -0.2, leafColor);
  if (stage >= 3) {
    if (crop.id === 'radish') {
      ctx.fillStyle = fruitColor;
      ctx.beginPath();
      ctx.arc(0, -2, stage === 4 ? 11 : 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(-3, -6, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (crop.id === 'carrot') {
      ctx.fillStyle = fruitColor;
      ctx.beginPath();
      ctx.moveTo(-6, -2);
      ctx.lineTo(6, -2);
      ctx.lineTo(0, stage === 4 ? 16 : 10);
      ctx.closePath();
      ctx.fill();
    } else {
      // tomato: red fruits hanging on the bush
      const n = stage === 4 ? 3 : 1;
      const spots = [[-9, -14], [9, -10], [0, -22]];
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = fruitColor;
        ctx.beginPath();
        ctx.arc(spots[i][0], spots[i][1], stage === 4 ? 7 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = crop.fruitDark;
        ctx.beginPath();
        ctx.arc(spots[i][0], spots[i][1] - 2, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// One plant, drawn for its crop and stage, centred at (x, y) on the soil.
// A ready plant bobs gently; a wilted one is drawn in dry, browned colours
// with its leaves drooping.
export function drawPlant(ctx, crop, stage, x, y, t, wilted) {
  const leafColor = wilted ? '#8a7a3a' : crop.leaf;
  const fruitColor = wilted ? '#7a5a3a' : crop.fruit;
  const bob = stage === 4 ? Math.sin(t * 3 + x) * 1.5 : 0;
  const droop = wilted ? 0.9 : 0;
  ctx.save();
  ctx.translate(x, y + bob);
  if (stage === 0) {
    drawSeedDots(ctx, wilted);
  } else if (stage === 1) {
    drawSprout(ctx, leafColor);
  } else if (crop.id === 'corn') {
    drawCornPlant(ctx, stage, leafColor, fruitColor, droop);
  } else if (crop.id === 'pumpkin') {
    drawPumpkinPlant(ctx, crop, stage, leafColor, fruitColor, droop);
  } else if (crop.id === 'lettuce') {
    drawLettucePlant(ctx, stage, leafColor, fruitColor, wilted, droop);
  } else {
    drawBushCrop(ctx, crop, stage, leafColor, fruitColor, droop);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// The three hand tools, drawn at the cursor and in the tool list
// ---------------------------------------------------------------------------

function drawWateringCan(ctx, x, y, scale, tilt, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  ctx.fillStyle = color || '#3fa7d6';
  roundRect(ctx, -22, -14, 44, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#2b7ea6';
  roundRect(ctx, -22, -14, 44, 8, 8);
  ctx.fill();
  // handle
  ctx.strokeStyle = '#2b7ea6';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(24, 2, 12, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  // spout
  ctx.strokeStyle = color || '#3fa7d6';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-22, -6);
  ctx.lineTo(-44, -20);
  ctx.stroke();
  // rose head
  ctx.fillStyle = '#2b7ea6';
  ctx.beginPath();
  ctx.arc(-46, -21, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTrowel(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(0.5);
  ctx.fillStyle = '#8a5a33';
  roundRect(ctx, -4, -22, 8, 20, 4);
  ctx.fill();
  ctx.fillStyle = '#c9ced6';
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(8, 0);
  ctx.lineTo(0, 26);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBasket(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#b07a3e';
  ctx.beginPath();
  ctx.moveTo(-20, -6);
  ctx.lineTo(20, -6);
  ctx.lineTo(15, 14);
  ctx.lineTo(-15, 14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -6, 14, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#e23b2e';
  ctx.beginPath();
  ctx.arc(-8, -10, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f08a24';
  ctx.beginPath();
  ctx.arc(6, -12, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawButton(ctx, r, label, enabled, accent) {
  ctx.fillStyle = enabled ? (accent || '#e4572e') : '#9aa08e';
  roundRect(ctx, r.x, r.y, r.w, r.h, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 6, 17, '#fff', 700, 'center');
}

// ---------------------------------------------------------------------------
// The scene: sky, grass, floating popups and the tool cursor
// ---------------------------------------------------------------------------

// Sky gradient, sun with a soft halo, and three clouds drifting slowly
// (frozen when t is fixed, e.g. screenshots).
function drawSky(ctx, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, 300);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // sun
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1180, 96, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,217,77,0.35)';
  ctx.beginPath();
  ctx.arc(1180, 96, 44, 0, Math.PI * 2);
  ctx.fill();
  // clouds drifting slowly (frozen when t is fixed, e.g. screenshots)
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 3; i++) {
    const cx = ((280 + i * 320 + t * 6) % 1400) - 100;
    const cy = 70 + i * 26;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 46, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 30, cy + 4, 34, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Grass field with a fixed scatter of darker tufts.
function drawGrass(ctx) {
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 56, VIEW_W, VIEW_H - 56);
  ctx.fillStyle = PALETTE.grassDark;
  for (let i = 0; i < 60; i++) {
    const gx = (i * 97) % VIEW_W;
    const gy = 420 + ((i * 53) % 320);
    ctx.fillRect(gx, gy, 14, 3);
  }
}

// Floating coin popups, rising and fading as their life runs out.
function drawPopups(ctx, g) {
  for (const p of g.popups) {
    ctx.globalAlpha = Math.max(0, p.life);
    text(ctx, p.text, p.x, p.y - (1 - p.life) * 34, 18, p.color, 800, 'center');
    ctx.globalAlpha = 1;
  }
}

// Custom cursor: the tool in hand (the watering can, trowel or basket).
// The can also sprinkles animated droplets over the hovered plot.
function drawToolCursor(ctx, g, ui, t) {
  if (!ui.mouse.inCanvas || ui.screen !== 'play' || ui.showHelp) return;
  const { x, y } = ui.mouse;
  if (g.tool === 'water') {
    drawWateringCan(ctx, x, y - 6, 0.85, -0.35, '#3fa7d6');
    if (ui.hoverPlot) {
      const r = plotRect(ui.hoverPlot.bed, ui.hoverPlot.index);
      ctx.fillStyle = 'rgba(63,167,214,0.85)';
      for (let i = 0; i < 4; i++) {
        const dx = -14 + i * 9 + Math.sin(t * 6 + i * 2) * 2;
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2 + dx, r.y + 18 + ((t * 90 + i * 22) % 40), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (g.tool === 'plant') {
    drawTrowel(ctx, x, y - 4, 1);
  } else {
    drawBasket(ctx, x, y - 4, 1);
  }
}

// Paint one frame: background, the four screen regions, popups, the tool
// cursor, then whichever modal (title, day summary, season end, help) is open.
export function render(ctx, g, ui, t) {
  drawSky(ctx, t);
  drawGrass(ctx);

  renderTopBar(ctx, g, ui);
  renderLeftPanel(ctx, g, ui, t);
  renderGarden(ctx, g, ui, t);
  renderRightPanel(ctx, g, ui, t);
  renderBottomBar(ctx, g);

  drawPopups(ctx, g);
  drawToolCursor(ctx, g, ui, t);

  if (ui.screen === 'title') renderTitle(ctx, g, ui, t);
  if (ui.screen === 'day') renderDayModal(ctx, g, ui);
  if (ui.screen === 'season') renderSeasonModal(ctx, g, ui);
  if (ui.showHelp) renderHelp(ctx, g);
}

// ---------------------------------------------------------------------------
// Top bar: title, coins, season day, weather, and the three header buttons
// ---------------------------------------------------------------------------

function renderTopBar(ctx, g, ui) {
  ctx.fillStyle = 'rgba(47,58,36,0.92)';
  ctx.fillRect(0, 0, VIEW_W, 56);
  text(ctx, '🌱 DEWDROP GARDEN', 16, 36, 24, '#fff8e7', 800);
  text(ctx, `🪙 ${g.coins} coins`, 320, 35, 19, '#ffd94d', 700);
  text(ctx, `Earned: ${g.earned} / ${GOAL_COINS}`, 448, 35, 13, '#cfe8b0', 600);
  const season = seasonOf(g.day);
  text(ctx, `Day ${g.day} · ${season.name}`, 700, 35, 19, '#ffffff', 700, 'center');
  const weatherIcon = g.weather === 'rain' ? '🌧 Rain — free watering!' : '☀️ Sunny';
  text(ctx, weatherIcon, 838, 35, 15, g.weather === 'rain' ? '#9fd4ff' : '#ffe9a3', 600);
  drawButton(ctx, HELP_BTN, '?', true, '#5c6b4a');
  drawButton(ctx, MUTE_BTN, ui.muted ? '🔇' : '🔊', true, '#5c6b4a');
  drawButton(ctx, END_DAY_BTN, '🌙 End Day ⏎', true, '#e4572e');
}

// ---------------------------------------------------------------------------
// Left panel: season calendar, seed shop, harvest basket
// ---------------------------------------------------------------------------

// The 28-day season calendar: today highlighted, rain / market / festival days
// marked with their icons, plus the season bonus legend underneath.
function drawSeasonCalendar(ctx, g) {
  text(ctx, 'SEASON CALENDAR', 20, 88, 14, PALETTE.inkSoft, 800);
  const season = seasonOf(g.day);
  text(ctx, season.name.toUpperCase(), 158, 88, 14, '#e4572e', 800);
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  for (let d = 0; d < 7; d++) {
    text(ctx, days[d], CALENDAR.x + d * (CALENDAR.cellW + CALENDAR.gap) + CALENDAR.cellW / 2, 108, 11, PALETTE.inkSoft, 700, 'center');
  }
  const today = dayInSeason(g.day);
  for (let d = 1; d <= SEASON_LENGTH; d++) {
    const col = (d - 1) % 7;
    const row = Math.floor((d - 1) / 7);
    const x = CALENDAR.x + col * (CALENDAR.cellW + CALENDAR.gap);
    const y = CALENDAR.y + 18 + row * (CALENDAR.cellH + CALENDAR.gap);
    const kind = specialKind(g.day - today + d);
    ctx.fillStyle = d === today ? '#f2b705' : kind === 'rain' ? '#cfe8ff' : kind === 'market' ? '#ffe9a3' : kind === 'festival' ? '#ffd3e0' : '#eef3df';
    roundRect(ctx, x, y, CALENDAR.cellW, CALENDAR.cellH, 5);
    ctx.fill();
    if (d === today) {
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    text(ctx, String(d), x + CALENDAR.cellW / 2, y + 17, 12, d === today ? '#5a3d00' : PALETTE.ink, 700, 'center');
    if (kind === 'rain') text(ctx, '💧', x + CALENDAR.cellW / 2, y + 26, 9, '#3fa7d6', 700, 'center');
    if (kind === 'market') text(ctx, '★', x + CALENDAR.cellW / 2, y + 26, 10, '#b8860b', 700, 'center');
    if (kind === 'festival') text(ctx, '✿', x + CALENDAR.cellW / 2, y + 26, 10, '#c73e52', 700, 'center');
  }
  // season bonus line
  text(ctx, '★ ' + season.bonus, 20, 242, 12, PALETTE.inkSoft, 600);
  text(ctx, '💧 rain days water free · ★ market ×2', 20, 260, 12, PALETTE.inkSoft, 600);
  text(ctx, '✿ Day 14 festival: pumpkins +50%', 20, 278, 12, PALETTE.inkSoft, 600);
}

// One shop row per crop: a mature plant icon with a seed-count badge, the name
// and hotkey, grow time and sell price, and a buy button on the right.
function drawSeedShop(ctx, g) {
  const season = seasonOf(g.day);
  const today = dayInSeason(g.day);
  text(ctx, 'SEED SHOP — click to select', 20, 302, 12, PALETTE.inkSoft, 800);
  CROPS.forEach((crop, i) => {
    const y = SEED_LIST.y + i * SEED_LIST.rowH;
    const selected = g.selectedCrop === crop.id;
    ctx.fillStyle = selected ? '#fff3c4' : '#f4eeda';
    roundRect(ctx, SEED_LIST.x, y, SEED_LIST.w, SEED_LIST.rowH - 6, 8);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = '#f2b705';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    drawPlant(ctx, crop, 3, SEED_LIST.x + 22, y + 32, 0, false);
    // seed-count badge on the icon, so long names never collide with the count
    const seedCount = g.seeds[crop.id] || 0;
    ctx.fillStyle = '#f2b705';
    ctx.beginPath();
    ctx.arc(SEED_LIST.x + 36, y + 10, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, String(seedCount), SEED_LIST.x + 36, y + 14, 11, '#5a3d00', 800, 'center');
    text(ctx, `${crop.key} · ${crop.name}`, SEED_LIST.x + 42, y + 16, 13, PALETTE.ink, 700);
    const bonus = crop.seasons.includes(season.name) ? ' ★season' : '';
    text(ctx, `${crop.daysToGrow}d · sell ${sellPrice(crop, season.name, today)}c${bonus}`, SEED_LIST.x + 42, y + 32, 11, PALETTE.inkSoft, 600);
    const buy = { x: SEED_LIST.x + SEED_LIST.w - SEED_BUY_BTN.w - 6, y: y + 6, w: SEED_BUY_BTN.w, h: SEED_BUY_BTN.h };
    drawButton(ctx, buy, `+${crop.seedCost}c`, g.coins >= crop.seedCost, '#3f9e4d');
  });
}

// What the basket holds: a coloured dot and count per crop, plus the total.
function drawHarvestBasket(ctx, g) {
  text(ctx, 'HARVEST BASKET', 20, 586, 12, PALETTE.inkSoft, 800);
  let total = 0;
  CROPS.forEach((crop, i) => {
    const n = g.harvest[crop.id] || 0;
    total += n;
    const y = HARVEST_LIST.y + i * HARVEST_LIST.rowH;
    ctx.fillStyle = n > 0 ? crop.fruit : '#c9c2ae';
    ctx.beginPath();
    ctx.arc(HARVEST_LIST.x + 8, y + 7, 6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, crop.name, HARVEST_LIST.x + 20, y + 11, 12, n > 0 ? PALETTE.ink : '#9aa08e', 600);
    text(ctx, `×${n}`, HARVEST_LIST.x + 150, y + 11, 12, PALETTE.ink, 700);
  });
  text(ctx, `Total harvested: ${total}`, 20, 730, 12, PALETTE.inkSoft, 700);
}

function renderLeftPanel(ctx, g, ui, t) {
  panel(ctx, LEFT_PANEL);
  drawSeasonCalendar(ctx, g);
  drawSeedShop(ctx, g);
  drawHarvestBasket(ctx, g);
}

// ---------------------------------------------------------------------------
// Garden: header, beds with plots, and the decoration strip
// ---------------------------------------------------------------------------

function drawGardenHeader(ctx, g) {
  text(ctx, 'YOUR GARDEN', GARDEN.x, 92, 20, '#ffffff', 800);
  const ready = countReady(g);
  const planted = countPlanted(g);
  text(ctx, `${planted} planted · ${ready} ready to harvest`, GARDEN.x + 170, 90, 14, '#ffffff', 600);
  if (ready > 0) {
    ctx.fillStyle = '#f2b705';
    roundRect(ctx, GARDEN.x + 430, 70, 210, 26, 13);
    ctx.fill();
    text(ctx, `✦ ${ready} crop${ready === 1 ? '' : 's'} READY! ✦`, GARDEN.x + 535, 88, 13, '#5a3d00', 800, 'center');
  }
}

// The pulsing golden halo and orbiting sparkles around a ready crop.
function drawReadyGlow(ctx, pr, t) {
  ctx.fillStyle = 'rgba(242,183,5,0.35)';
  ctx.beginPath();
  ctx.arc(pr.x + pr.w / 2, pr.y + 42, 34 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
  ctx.fill();
  // sparkles
  ctx.fillStyle = '#fff3b0';
  for (let s = 0; s < 3; s++) {
    const a = t * 2 + s * 2.1;
    ctx.beginPath();
    ctx.arc(pr.x + pr.w / 2 + Math.cos(a) * 26, pr.y + 40 + Math.sin(a) * 22, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The stage pill above the plant and the row of growth dots below it: one dot
// per watered day needed, gold once that day of growth is banked.
function drawPlotLabels(ctx, crop, plot, pr, stage, readyNow) {
  // stage label on a dark pill so it stays readable over soil and glow
  const label = plot.wilted ? '💧 thirsty!' : readyNow ? 'READY!' : STAGE_NAMES[stage];
  const labelColor = plot.wilted ? '#ffd94d' : readyNow ? '#ffd94d' : '#ffffff';
  ctx.font = '800 11px system-ui, -apple-system, "Segoe UI", sans-serif';
  const labelW = ctx.measureText(label).width + 12;
  ctx.fillStyle = 'rgba(30,30,20,0.55)';
  roundRect(ctx, pr.x + pr.w / 2 - labelW / 2, pr.y + 6, labelW, 18, 9);
  ctx.fill();
  text(ctx, label, pr.x + pr.w / 2, pr.y + 19, 11, labelColor, 800, 'center');
  // growth dots
  const need = crop.daysToGrow;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let d = 0; d < need; d++) {
    ctx.beginPath();
    ctx.arc(pr.x + pr.w / 2 - (need - 1) * 5 + d * 10, pr.y + pr.h - 8, 3, 0, Math.PI * 2);
    ctx.fillStyle = d < plot.progress ? '#ffd94d' : 'rgba(255,255,255,0.45)';
    ctx.fill();
  }
}

// One plot: the soil mound (dark and damp when wet, pale when dry), a hover
// outline in the tool's colour, and the plant — or "empty" when nothing grows.
function drawPlotCell(ctx, g, ui, t, b, i) {
  const pr = plotRect(b, i);
  const plot = g.beds[b][i];
  // soil mound
  ctx.fillStyle = plot.moist ? PALETTE.soilMoist : PALETTE.soilDry;
  roundRect(ctx, pr.x, pr.y, pr.w, pr.h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.soilFurrow;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pr.x + 10, pr.y + pr.h - 14);
  ctx.lineTo(pr.x + pr.w - 10, pr.y + pr.h - 14);
  ctx.stroke();
  if (plot.moist) {
    ctx.fillStyle = 'rgba(63,167,214,0.5)';
    for (const [dx, dy] of [[-20, 12], [8, 8], [22, 16]]) {
      ctx.beginPath();
      ctx.ellipse(pr.x + pr.w / 2 + dx, pr.y + dy, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (ui.hoverPlot && ui.hoverPlot.bed === b && ui.hoverPlot.index === i && ui.screen === 'play') {
    ctx.strokeStyle = g.tool === 'water' ? '#3fa7d6' : '#f2b705';
    ctx.lineWidth = 3;
    roundRect(ctx, pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4, 12);
    ctx.stroke();
  }
  if (plot.crop) {
    const crop = cropById(plot.crop);
    // One lookup per plot: stage and readiness both depend on the same season.
    const season = seasonName(g);
    const stage = stageOf(plot, season);
    const readyNow = isReady(plot, season);
    if (readyNow) drawReadyGlow(ctx, pr, t);
    drawPlant(ctx, crop, stage, pr.x + pr.w / 2, pr.y + pr.h - 22, t, plot.wilted);
    drawPlotLabels(ctx, crop, plot, pr, stage, readyNow);
  } else {
    text(ctx, 'empty', pr.x + pr.w / 2, pr.y + pr.h / 2 + 4, 12, 'rgba(255,255,255,0.55)', 600, 'center');
  }
}

// One wooden bed frame holding eight plots.
function drawBed(ctx, g, ui, t, b) {
  const r = bedRect(b);
  // wooden frame
  ctx.fillStyle = PALETTE.bedWood;
  roundRect(ctx, r.x - 6, r.y - 6, r.w + 12, r.h + 12, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.bedWoodDark;
  ctx.fillRect(r.x - 6, r.y - 6, r.w + 12, 5);
  for (let i = 0; i < 8; i++) drawPlotCell(ctx, g, ui, t, b, i);
}

// Decoration strip: pond, path, scarecrow, flowers, butterfly
function drawGardenDecorations(ctx, t) {
  ctx.fillStyle = '#6fc3e8';
  ctx.beginPath();
  ctx.ellipse(360, 640, 90, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4aa8d2';
  ctx.beginPath();
  ctx.ellipse(360, 646, 70, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, '💧 the pond', 360, 646, 13, '#ffffff', 700, 'center');
  // scarecrow
  ctx.strokeStyle = '#6f4525';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(930, 600);
  ctx.lineTo(930, 690);
  ctx.moveTo(895, 625);
  ctx.lineTo(965, 625);
  ctx.stroke();
  ctx.fillStyle = '#f2b705';
  ctx.beginPath();
  ctx.moveTo(930, 592);
  ctx.lineTo(958, 606);
  ctx.lineTo(930, 620);
  ctx.lineTo(902, 606);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e4572e';
  roundRect(ctx, 908, 622, 44, 40, 6);
  ctx.fill();
  text(ctx, 'scarecrow Sam', 930, 712, 12, '#ffffff', 700, 'center');
  // flowers along the bottom of the garden
  for (let i = 0; i < 8; i++) {
    const fx = 560 + i * 38;
    ctx.strokeStyle = '#3f9e4d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx, 690);
    ctx.lineTo(fx, 668);
    ctx.stroke();
    ctx.fillStyle = ['#ff7eb6', '#ffd94d', '#c99df2'][i % 3];
    ctx.beginPath();
    ctx.arc(fx, 662, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // butterfly
  const bx = 700 + Math.sin(t * 0.7) * 40;
  const by = 600 + Math.cos(t * 1.1) * 12;
  ctx.fillStyle = '#ff9ecf';
  ctx.beginPath();
  ctx.ellipse(bx - 6, by, 8, 5, -0.4, 0, Math.PI * 2);
  ctx.ellipse(bx + 6, by, 8, 5, 0.4, 0, Math.PI * 2);
  ctx.fill();
}

function renderGarden(ctx, g, ui, t) {
  drawGardenHeader(ctx, g);
  for (let b = 0; b < 3; b++) drawBed(ctx, g, ui, t, b);
  drawGardenDecorations(ctx, t);
}

// ---------------------------------------------------------------------------
// Right panel: tools, selected seed, season goal, garden log
// ---------------------------------------------------------------------------

// The three tools with their hotkey hints; the active one is outlined.
function drawToolList(ctx, g) {
  text(ctx, 'TOOLS — in your hand', 1042, 88, 14, PALETTE.inkSoft, 800);
  const tools = [
    { id: 'plant', name: 'Trowel · Plant', hint: 'Q — click an empty plot', color: '#8a5a33' },
    { id: 'water', name: 'Watering Can', hint: 'W — click a plot to water', color: '#3fa7d6' },
    { id: 'harvest', name: 'Harvest Basket', hint: 'E — click a READY crop', color: '#e4572e' },
  ];
  tools.forEach((tool, i) => {
    const y = TOOL_LIST.y + i * TOOL_LIST.rowH;
    const active = g.tool === tool.id;
    ctx.fillStyle = active ? '#dff3ff' : '#f4eeda';
    roundRect(ctx, TOOL_LIST.x, y, TOOL_LIST.w, TOOL_LIST.rowH - 6, 8);
    ctx.fill();
    if (active) {
      ctx.strokeStyle = tool.color;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (tool.id === 'plant') drawTrowel(ctx, TOOL_LIST.x + 28, y + 30, 1);
    if (tool.id === 'water') drawWateringCan(ctx, TOOL_LIST.x + 28, y + 28, 0.8, -0.3);
    if (tool.id === 'harvest') drawBasket(ctx, TOOL_LIST.x + 28, y + 28, 0.9);
    text(ctx, tool.name + (active ? ' ✓' : ''), TOOL_LIST.x + 58, y + 22, 14, PALETTE.ink, 700);
    text(ctx, tool.hint, TOOL_LIST.x + 58, y + 40, 11, PALETTE.inkSoft, 600);
  });
}

// The selected seed card: a ready plant, the name, a two-line blurb, and the
// seed count, cost, sell price and grow time.
function drawSelectedSeedCard(ctx, g, t) {
  const crop = cropById(g.selectedCrop);
  text(ctx, 'SELECTED SEED', 1042, 316, 12, PALETTE.inkSoft, 800);
  ctx.fillStyle = '#f4eeda';
  roundRect(ctx, 1038, 324, 226, 108, 10);
  ctx.fill();
  drawPlant(ctx, crop, 4, 1078, 408, t, false);
  text(ctx, crop.name, 1108, 352, 15, PALETTE.ink, 800);
  ctx.font = '600 11px system-ui, -apple-system, "Segoe UI", sans-serif';
  const blurbLines = wrapText(ctx, crop.blurb, 148).slice(0, 2);
  blurbLines.forEach((line, i) => text(ctx, line, 1108, 370 + i * 14, 11, PALETTE.inkSoft, 600));
  text(ctx, `Seeds ×${g.seeds[crop.id] || 0} · cost ${crop.seedCost}c`, 1108, 404, 11, PALETTE.ink, 600);
  text(ctx, `Sells ${sellPrice(crop, seasonName(g), dayInSeasonOf(g))}c · ${crop.daysToGrow} watered days`, 1108, 420, 11, PALETTE.ink, 600);
}

// The season goal as a progress bar filled by coins earned.
function drawGoalProgress(ctx, g) {
  text(ctx, 'SEASON GOAL', 1042, 462, 12, PALETTE.inkSoft, 800);
  text(ctx, `Earn ${GOAL_COINS} coins by Day ${SEASON_LENGTH}`, 1042, 482, 12, PALETTE.ink, 600);
  ctx.fillStyle = '#e5dcc0';
  roundRect(ctx, 1038, 490, 226, 16, 8);
  ctx.fill();
  ctx.fillStyle = '#f2b705';
  roundRect(ctx, 1038, 490, Math.max(8, 226 * Math.min(1, g.earned / GOAL_COINS)), 16, 8);
  ctx.fill();
  text(ctx, `${g.earned} / ${GOAL_COINS}`, 1151, 530, 12, PALETTE.ink, 700, 'center');
}

// Garden log (wrapped to the panel, newest first)
function drawGardenLog(ctx, g) {
  text(ctx, 'GARDEN LOG', 1042, 560, 12, PALETTE.inkSoft, 800);
  ctx.font = '600 11.5px system-ui, -apple-system, "Segoe UI", sans-serif';
  let logY = 580;
  for (const line of g.log) {
    if (logY > 740) break;
    const lines = wrapText(ctx, '• ' + line, 222);
    for (const part of lines.slice(0, 2)) {
      if (logY > 740) break;
      text(ctx, part, 1042, logY, 11.5, line === g.log[0] ? PALETTE.ink : PALETTE.inkSoft, line === g.log[0] ? 700 : 600);
      logY += 15;
    }
    logY += 3;
  }
}

function renderRightPanel(ctx, g, ui, t) {
  panel(ctx, RIGHT_PANEL);
  drawToolList(ctx, g);
  drawSelectedSeedCard(ctx, g, t);
  drawGoalProgress(ctx, g);
  drawGardenLog(ctx, g);
}

// ---------------------------------------------------------------------------
// Bottom bar: hotkey reminder on the left, the active tool's hint on the right
// ---------------------------------------------------------------------------

function renderBottomBar(ctx, g) {
  ctx.fillStyle = 'rgba(47,58,36,0.92)';
  ctx.fillRect(0, BOTTOM_BAR.y, BOTTOM_BAR.w, BOTTOM_BAR.h);
  const toolHint = g.tool === 'plant' ? 'Click an empty plot to plant the selected seed.'
    : g.tool === 'water' ? 'Click a plot to water it — watered crops grow overnight.'
      : 'Click a glowing READY crop to harvest it for coins.';
  text(ctx, `1–6 seeds · Q plant · W water · E harvest · Space end day · M mute · H help`, 16, 782, 13, '#cfe8b0', 600);
  text(ctx, toolHint, 1272, 782, 13, '#ffd94d', 700, 'right');
}

// ---------------------------------------------------------------------------
// Modals: title screen, day summary, season end, and help — all dim the
// garden behind a centred panel
// ---------------------------------------------------------------------------

function dim(ctx) {
  ctx.fillStyle = 'rgba(20,30,15,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function modalBox(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 3;
  ctx.stroke();
}

function renderTitle(ctx, g, ui, t) {
  dim(ctx);
  modalBox(ctx, 290, 110, 700, 560);
  text(ctx, '🌱', 640, 200, 64, '#3f9e4d', 700, 'center');
  text(ctx, 'DEWDROP GARDEN', 640, 250, 44, PALETTE.ink, 800, 'center');
  text(ctx, 'A little garden, a whole season. Plant, water, harvest —', 640, 292, 17, PALETTE.inkSoft, 600, 'center');
  text(ctx, 'and earn 500 coins before Day 28 ends.', 640, 316, 17, PALETTE.inkSoft, 600, 'center');
  text(ctx, '🌦 Rain waters for free · ★ Market Day 21 pays double', 640, 356, 15, PALETTE.ink, 600, 'center');
  text(ctx, '✿ Festival Day 14: pumpkins +50% · Spring loves radish & lettuce', 640, 380, 15, PALETTE.ink, 600, 'center');
  text(ctx, 'HOW TO PLAY', 640, 424, 14, '#e4572e', 800, 'center');
  text(ctx, '1–6 pick a seed · Q plant · W water · E harvest', 640, 450, 15, PALETTE.ink, 600, 'center');
  text(ctx, 'Click a plot with the tool in hand · Space ends the day', 640, 474, 15, PALETTE.ink, 600, 'center');
  text(ctx, 'Watered crops grow overnight. Thirsty crops wilt — water them!', 640, 498, 15, PALETTE.ink, 600, 'center');
  drawButton(ctx, { x: 490, y: 560, w: 300, h: 64 }, '▶  START GARDENING', true, '#3f9e4d');
  text(ctx, 'or press Enter', 640, 652, 12, PALETTE.inkSoft, 600, 'center');
}

function renderDayModal(ctx, g, ui) {
  dim(ctx);
  modalBox(ctx, 390, 170, 500, 400);
  text(ctx, `🌙 Day ${g.day - 1} ends — Day ${g.day} begins`, 640, 220, 22, PALETTE.ink, 800, 'center');
  const s = ui.daySummary || { grew: 0, wilted: 0, ready: 0, weather: g.weather, special: null };
  text(ctx, `🌱 ${s.grew} crop${s.grew === 1 ? '' : 's'} grew overnight`, 640, 268, 16, PALETTE.ink, 600, 'center');
  text(ctx, `✦ ${s.ready} crop${s.ready === 1 ? '' : 's'} ready to harvest`, 640, 296, 16, PALETTE.ink, 600, 'center');
  if (s.wilted > 0) text(ctx, `🥀 ${s.wilted} wilted from thirst — water them!`, 640, 324, 16, '#b81f16', 700, 'center');
  text(ctx, s.weather === 'rain' ? '🌧 Rain today — every bed is watered free!' : '☀️ Sunny today — keep those cans full.', 640, 352, 16, PALETTE.ink, 600, 'center');
  if (s.special === 'market') text(ctx, '★ MARKET DAY — everything sells DOUBLE!', 640, 380, 16, '#b8860b', 800, 'center');
  if (s.special === 'festival') text(ctx, '✿ SPRING FESTIVAL — pumpkins pay +50%!', 640, 380, 16, '#c73e52', 800, 'center');
  text(ctx, `Coins: ${g.coins} · Earned: ${g.earned} / ${GOAL_COINS}`, 640, 420, 16, PALETTE.ink, 700, 'center');
  drawButton(ctx, { x: 540, y: 520, w: 200, h: 48 }, 'Continue ☀️', true, '#3f9e4d');
}

function renderSeasonModal(ctx, g, ui) {
  dim(ctx);
  modalBox(ctx, 340, 120, 600, 500);
  text(ctx, '🎉 SEASON COMPLETE!', 640, 180, 34, PALETTE.ink, 800, 'center');
  text(ctx, `You earned ${g.earned} coins in ${SEASON_LENGTH} days.`, 640, 224, 18, PALETTE.inkSoft, 600, 'center');
  const stars = '★'.repeat(g.stars) + '☆'.repeat(3 - g.stars);
  text(ctx, stars, 640, 290, 54, '#f2b705', 800, 'center');
  const verdict = g.stars === 3 ? 'A legendary harvest! The whole village talks about your garden.'
    : g.stars === 2 ? 'A splendid season — baskets overflowing!'
      : g.stars === 1 ? 'Goal reached! Dewdrop Garden thrives.'
        : 'The garden survives — next season, plant earlier and water daily!';
  text(ctx, verdict, 640, 330, 16, PALETTE.ink, 600, 'center');
  let total = 0;
  for (const k of Object.keys(g.harvest)) total += g.harvest[k];
  text(ctx, `Harvested ${total} crops · ${countPlanted(g)} still growing`, 640, 366, 15, PALETTE.inkSoft, 600, 'center');
  text(ctx, 'Next season is Summer — tomatoes and corn pay best.', 640, 392, 15, PALETTE.ink, 600, 'center');
  text(ctx, 'Start a fresh Spring and beat your score.', 640, 416, 15, PALETTE.inkSoft, 600, 'center');
  drawButton(ctx, { x: 520, y: 560, w: 240, h: 52 }, '↻  Play Again', true, '#3f9e4d');
  text(ctx, 'or press R for a fresh Spring', 640, 640, 12, PALETTE.inkSoft, 600, 'center');
}

function renderHelp(ctx, g) {
  dim(ctx);
  modalBox(ctx, 340, 140, 600, 460);
  text(ctx, 'HOW TO PLAY', 640, 190, 26, PALETTE.ink, 800, 'center');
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
  lines.forEach((line, i) => text(ctx, line, 640, 232 + i * 32, 15, PALETTE.ink, 600, 'center'));
  text(ctx, 'Click anywhere to close', 640, 576, 13, PALETTE.inkSoft, 600, 'center');
}
