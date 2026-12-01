// shots.js — staged screenshot scenes, described as data. One SCENES table holds
// every scene's state; stageShot applies a scene's rows with loops, so the four
// screenshots are real renders of the game built from the same player code.

import { newGarden, log } from './garden.js';
import { cropById } from './config.js';
import { daysNeeded } from './crops.js';

function setPlot(g, bed, index, cropId, progress, moist, wilted) {
  const plot = g.beds[bed][index];
  plot.crop = cropId;
  plot.progress = progress;
  plot.moist = moist;
  plot.dryDays = wilted ? 2 : 0;
  plot.wilted = !!wilted;
}

function fillStages(g, bed, crops, season) {
  crops.forEach((cropId, i) => {
    const need = daysNeeded(cropById(cropId), season);
    const stages = [0, 1, Math.ceil(need / 2), need - 1, need];
    setPlot(g, bed, i, cropId, stages[i % stages.length], i % 2 === 0, false);
  });
}

function fillReady(g, bed, crops, season) {
  crops.forEach((cropId, i) => {
    setPlot(g, bed, i, cropId, daysNeeded(cropById(cropId), season), i % 2 === 0, false);
  });
}

function fillPlots(g, bed, plots) {
  plots.forEach((p, i) => setPlot(g, bed, i, p[0], p[1], p[2], p[3]));
}

const SCENES = {
  garden: {
    day: 12, weather: 'sunny', coins: 214, earned: 186,
    seeds: { radish: 4, lettuce: 2, carrot: 5, tomato: 3, corn: 2, pumpkin: 1 },
    harvest: { radish: 6, lettuce: 4, carrot: 3, tomato: 1 },
    beds: [
      { kind: 'stages', bed: 0, season: 'Spring', crops: ['radish', 'lettuce', 'carrot', 'tomato', 'radish', 'lettuce', 'carrot', 'tomato'] },
      { kind: 'stages', bed: 1, season: 'Spring', crops: ['carrot', 'tomato', 'corn', 'pumpkin', 'radish', 'lettuce', 'carrot', 'tomato'] },
      { kind: 'plots', bed: 2, plots: [
        ['pumpkin', 4, true, false], ['corn', 4, false, false],
        ['tomato', 4, true, false], ['radish', 2, false, false],
        ['lettuce', 1, true, false], ['carrot', 0, false, true],
        ['pumpkin', 2, true, false], ['corn', 3, false, false],
      ] },
    ],
    selectedCrop: 'tomato', tool: 'water',
    log: [
      'Harvested Fire Tomato for 24 coins!',
      'Watered the Star Pumpkin bed.',
      'Day 12 — Spring: 5 crops grew, 3 ready to harvest',
      'The Moon Lettuce is ready — grab the basket!',
      'Welcome to Dewdrop Garden! Plant a seed, water it, harvest it.',
    ],
    mouse: { x: 560, y: 330, inCanvas: true },
    hoverPlot: { bed: 1, index: 3 },
  },
  planting: {
    day: 3, weather: 'sunny', coins: 38, earned: 0,
    seeds: { radish: 5, lettuce: 4, carrot: 3, tomato: 2, corn: 1, pumpkin: 1 },
    harvest: {},
    beds: [
      { kind: 'plots', bed: 0, plots: [
        ['radish', 0, true, false], ['radish', 0, false, false],
        ['lettuce', 0, true, false], ['carrot', 1, true, false],
        ['carrot', 1, false, false],
      ] },
      { kind: 'plots', bed: 1, plots: [
        ['lettuce', 0, true, false], ['radish', 0, false, false],
      ] },
    ],
    selectedCrop: 'tomato', tool: 'plant',
    log: [
      'Planted Sun Carrot. Water it every day!',
      'Planted Dew Radish. Water it every day!',
      'Day 3 — Spring: 3 crops grew',
      'Welcome to Dewdrop Garden! Plant a seed, water it, harvest it.',
    ],
    mouse: { x: 700, y: 200, inCanvas: true },
    hoverPlot: { bed: 0, index: 5 },
  },
  harvest: {
    day: 18, weather: 'sunny', coins: 342, earned: 318,
    seeds: { radish: 6, lettuce: 5, carrot: 4, tomato: 3, corn: 2, pumpkin: 2 },
    harvest: { radish: 9, lettuce: 7, carrot: 6, tomato: 4, corn: 2, pumpkin: 1 },
    beds: [
      { kind: 'stages', bed: 0, season: 'Spring', crops: ['radish', 'lettuce', 'carrot', 'tomato', 'radish', 'lettuce', 'carrot', 'tomato'] },
      { kind: 'stages', bed: 1, season: 'Spring', crops: ['tomato', 'corn', 'pumpkin', 'radish', 'lettuce', 'carrot', 'tomato', 'corn'] },
      { kind: 'ready', bed: 2, season: 'Spring', crops: ['pumpkin', 'corn', 'tomato', 'radish', 'lettuce', 'carrot', 'tomato', 'corn'] },
    ],
    selectedCrop: 'radish', tool: 'harvest',
    log: [
      'Harvested Star Pumpkin for 40 coins!',
      'Harvested Golden Corn for 30 coins!',
      'Day 18 — Spring: 6 crops grew, 8 ready to harvest',
      'Rain today — free watering!',
      'Welcome to Dewdrop Garden! Plant a seed, water it, harvest it.',
    ],
    mouse: { x: 620, y: 470, inCanvas: true },
    hoverPlot: { bed: 2, index: 2 },
  },
  market: {
    day: 21, weather: 'sunny', coins: 486, earned: 472,
    seeds: { radish: 3, lettuce: 3, carrot: 4, tomato: 4, corn: 3, pumpkin: 2 },
    harvest: { radish: 12, lettuce: 9, carrot: 8, tomato: 6, corn: 3, pumpkin: 2 },
    beds: [
      { kind: 'stages', bed: 0, season: 'Spring', crops: ['tomato', 'corn', 'pumpkin', 'radish', 'lettuce', 'carrot', 'tomato', 'corn'] },
      { kind: 'stages', bed: 1, season: 'Spring', crops: ['radish', 'lettuce', 'carrot', 'tomato', 'corn', 'pumpkin', 'radish', 'lettuce'] },
      { kind: 'stages', bed: 2, season: 'Spring', crops: ['corn', 'pumpkin', 'tomato', 'carrot', 'radish', 'lettuce', 'corn', 'pumpkin'] },
    ],
    selectedCrop: 'pumpkin', tool: 'water',
    log: [
      '★ MARKET DAY — everything sells DOUBLE!',
      'Harvested Fire Tomato for 48 coins!',
      'Day 21 — Spring: 7 crops grew, 5 ready to harvest',
      'Almost at the 500-coin goal — 28 coins to go!',
      'Welcome to Dewdrop Garden! Plant a seed, water it, harvest it.',
    ],
    mouse: { x: 480, y: 200, inCanvas: true },
    hoverPlot: { bed: 0, index: 1 },
  },
};

const SCALARS = ['day', 'weather', 'coins', 'earned', 'selectedCrop', 'tool'];

const BED_FILLERS = {
  stages: (g, bed) => fillStages(g, bed.bed, bed.crops, bed.season),
  ready: (g, bed) => fillReady(g, bed.bed, bed.crops, bed.season),
  plots: (g, bed) => fillPlots(g, bed.bed, bed.plots),
};

export function stageShot(name) {
  const scene = SCENES[name] || SCENES.market;
  const g = newGarden();
  g.log = [];
  for (const key of SCALARS) g[key] = scene[key];
  g.seeds = { ...scene.seeds };
  g.harvest = { ...scene.harvest };
  for (const bed of scene.beds) BED_FILLERS[bed.kind](g, bed);
  scene.log.forEach((text) => log(g, text));
  return { garden: g, mouse: { ...scene.mouse }, hoverPlot: { ...scene.hoverPlot } };
}
