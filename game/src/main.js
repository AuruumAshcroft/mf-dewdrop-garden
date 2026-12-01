// main.js — boot, fixed-step loop and screen state machine for Dewdrop Garden.
// ?shot=<garden|planting|harvest|market> stages a deterministic scene for screenshots.

import { VIEW_W, VIEW_H } from './config.js';
import { newGarden, plantSeed, waterPlot, harvestPlot, buySeed, endDay, restartGarden, popup } from './garden.js';
import { plotRect } from './layout.js';
import { bindInput } from './input.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import {
  ensureAudio, plantSound, waterSound, harvestSound, coinSound,
  clickSound, errorSound, daySound, toggleMute, isMuted,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

const ui = {
  screen: 'title', // 'title' | 'play' | 'day' | 'season'
  mouse: { x: -100, y: -100, inCanvas: false },
  hoverPlot: null,
  showHelp: false,
  daySummary: null,
  muted: false,
  t: 0,
};

let g = newGarden();
let shotMode = false;

if (shotName) {
  const staged = stageShot(shotName);
  g = staged.garden;
  ui.mouse = staged.mouse;
  ui.hoverPlot = staged.hoverPlot;
  ui.screen = 'play';
  ui.t = 1.2; // frozen time: butterflies, sparkles and droplets hold still
  shotMode = true;
  document.title = `Dewdrop Garden — ${shotName}`;
}

function announce(text) {
  const status = document.getElementById('status');
  if (status) status.textContent = text;
}

function closeHelpIfOpen() {
  if (ui.showHelp) {
    ui.showHelp = false;
    return true;
  }
  return false;
}

function actOnPlot(bed, index) {
  if (ui.screen !== 'play' || closeHelpIfOpen()) return;
  const r = plotRect(bed, index);
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  if (g.tool === 'plant') {
    const res = plantSeed(g, bed, index);
    if (res.ok) {
      plantSound();
      popup(g, cx, r.y + 10, 'planted!', '#3f9e4d');
      announce(res.msg);
    } else {
      errorSound();
      announce(res.msg);
    }
    return;
  }
  if (g.tool === 'water') {
    const res = waterPlot(g, bed, index);
    if (res.ok) {
      waterSound();
      popup(g, cx, r.y + 10, res.revived ? 'revived!' : 'splish!', '#3fa7d6');
      announce(res.msg);
    } else {
      errorSound();
      announce(res.msg);
    }
    return;
  }
  const res = harvestPlot(g, bed, index);
  if (res.ok) {
    harvestSound();
    setTimeout(() => coinSound(), 150);
    popup(g, cx, r.y + 10, `+${res.price} coins!`, '#b8860b');
    announce(res.msg);
  } else {
    errorSound();
    announce(res.msg);
  }
}

bindInput(canvas, {
  screen: () => ui.screen,
  onHover: (plot, mouse) => {
    ui.hoverPlot = plot;
    ui.mouse = mouse;
  },
  onPlot: actOnPlot,
  onTool: (tool) => {
    if (ui.screen !== 'play' || closeHelpIfOpen()) return;
    if (g.tool !== tool) {
      g.tool = tool;
      clickSound();
      announce(`Tool: ${tool}.`);
    }
  },
  onSeedSelect: (id) => {
    if (ui.screen !== 'play' || closeHelpIfOpen()) return;
    g.selectedCrop = id;
    g.tool = 'plant';
    clickSound();
  },
  onBuySeed: (id) => {
    if (ui.screen !== 'play' || closeHelpIfOpen()) return;
    const res = buySeed(g, id);
    if (res.ok) {
      coinSound();
      g.selectedCrop = id;
    } else {
      errorSound();
    }
    announce(res.msg);
  },
  onEndDay: () => {
    if (ui.screen !== 'play' || closeHelpIfOpen()) return;
    const summary = endDay(g);
    ui.daySummary = summary;
    daySound();
    if (g.seasonDone) {
      ui.screen = 'season';
      announce('Season complete!');
    } else {
      ui.screen = 'day';
      announce(`Day ${g.day} begins.`);
    }
  },
  onContinue: () => {
    ui.screen = 'play';
    clickSound();
  },
  onPlay: () => {
    ensureAudio();
    ui.screen = 'play';
    daySound();
    announce('Welcome to Dewdrop Garden!');
  },
  onRestart: () => {
    g = restartGarden();
    ui.screen = 'play';
    ui.daySummary = null;
    clickSound();
    announce('A fresh Spring begins.');
  },
  onMute: () => {
    ui.muted = toggleMute();
  },
  onHelp: () => {
    ui.showHelp = !ui.showHelp;
    clickSound();
  },
});

if (shotMode) {
  // One frozen frame: deterministic, so the same URL always renders the same shot.
  render(ctx, g, ui, ui.t);
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ui.t += dt;
    for (const p of g.popups) p.life -= dt * 0.8;
    g.popups = g.popups.filter((p) => p.life > 0);
    render(ctx, g, ui, ui.t);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
