// shots.js — deterministic staged scenes for the screenshots. Each scene builds a
// fixed garden from the same code the player uses, so the screenshots are real
// renders of the game: beds at several growth stages, the watering can in hand,
// the seed and harvest inventories, and the season calendar on screen.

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

// Fill a bed with a repeating crop pattern at mixed stages: the first beds show
// the whole life of a plant in one glance.
function mixedBed(g, bed, crops, season) {
  for (let i = 0; i < crops.length; i++) {
    const cropId = crops[i];
    const crop = cropById(cropId);
    const need = daysNeeded(crop, season);
    const stages = [0, 1, Math.ceil(need / 2), need - 1, need];
    setPlot(g, bed, i, cropId, stages[i % stages.length], i % 2 === 0, false);
  }
}

export function stageShot(name) {
  const g = newGarden();
  g.log = [];
  switch (name) {
  case 'garden': {
    // COVER — Day 12 of Spring: a full garden at every stage, the watering can
    // in hand over a thirsty plot, baskets already filling.
    g.day = 12;
    g.weather = 'sunny';
    g.coins = 214;
    g.earned = 186;
    g.seeds = { radish: 4, lettuce: 2, carrot: 5, tomato: 3, corn: 2, pumpkin: 1 };
    g.harvest = { radish: 6, lettuce: 4, carrot: 3, tomato: 1 };
    mixedBed(g, 0, ['radish', 'lettuce', 'carrot', 'tomato', 'radish', 'lettuce', 'carrot', 'tomato'], 'Spring');
    mixedBed(g, 1, ['carrot', 'tomato', 'corn', 'pumpkin', 'radish', 'lettuce', 'carrot', 'tomato'], 'Spring');
    setPlot(g, 2, 0, 'pumpkin', 4, true, false);
    setPlot(g, 2, 1, 'corn', 4, false, false);
    setPlot(g, 2, 2, 'tomato', 4, true, false);
    setPlot(g, 2, 3, 'radish', 2, false, false);
    setPlot(g, 2, 4, 'lettuce', 1, true, false);
    setPlot(g, 2, 5, 'carrot', 0, false, true);
    setPlot(g, 2, 6, 'pumpkin', 2, true, false);
    setPlot(g, 2, 7, 'corn', 3, false, false);
    g.selectedCrop = 'tomato';
    g.tool = 'water';
    log(g, 'Harvested Fire Tomato for 24 coins!');
    log(g, 'Watered the Star Pumpkin bed.');
    log(g, 'Day 12 — Spring: 5 crops grew, 3 ready to harvest');
    log(g, 'The Moon Lettuce is ready — grab the basket!');
    log(g, 'Welcome to Dewdrop Garden! Plant a seed, water it, harvest it.');
    return { garden: g, mouse: { x: 560, y: 330, inCanvas: true }, hoverPlot: { bed: 1, index: 3 } };
  }
  case 'planting': {
    // Day 3: the garden just begun — sprouts, empty soil, trowel in hand.
    g.day = 3;
    g.weather = 'sunny';
    g.coins = 38;
    g.earned = 0;
    g.seeds = { radish: 5, lettuce: 4, carrot: 3, tomato: 2, corn: 1, pumpkin: 1 };
    g.harvest = {};
    setPlot(g, 0, 0, 'radish', 0, true, false);
    setPlot(g, 0, 1, 'radish', 0, false, false);
    setPlot(g, 0, 2, 'lettuce', 0, true, false);
    setPlot(g, 0, 3, 'carrot', 1, true, false);
    setPlot(g, 0, 4, 'carrot', 1, false, false);
    setPlot(g, 1, 0, 'lettuce', 0, true, false);
    setPlot(g, 1, 1, 'radish', 0, false, false);
    g.selectedCrop = 'tomato';
    g.tool = 'plant';
    log(g, 'Planted Sun Carrot. Water it every day!');
    log(g, 'Planted Dew Radish. Water it every day!');
    log(g, 'Day 3 — Spring: 3 crops grew');
    log(g, 'Welcome to Dewdrop Garden! Plant a seed, water it, harvest it.');
    return { garden: g, mouse: { x: 700, y: 200, inCanvas: true }, hoverPlot: { bed: 0, index: 5 } };
  }
  case 'harvest': {
    // Day 18: harvest morning — beds glowing READY, basket in hand, full baskets.
    g.day = 18;
    g.weather = 'sunny';
    g.coins = 342;
    g.earned = 318;
    g.seeds = { radish: 6, lettuce: 5, carrot: 4, tomato: 3, corn: 2, pumpkin: 2 };
    g.harvest = { radish: 9, lettuce: 7, carrot: 6, tomato: 4, corn: 2, pumpkin: 1 };
    mixedBed(g, 0, ['radish', 'lettuce', 'carrot', 'tomato', 'radish', 'lettuce', 'carrot', 'tomato'], 'Spring');
    mixedBed(g, 1, ['tomato', 'corn', 'pumpkin', 'radish', 'lettuce', 'carrot', 'tomato', 'corn'], 'Spring');
    ['pumpkin', 'corn', 'tomato', 'radish', 'lettuce', 'carrot', 'tomato', 'corn'].forEach((crop, i) => {
      const need = daysNeeded(cropById(crop), 'Spring');
      setPlot(g, 2, i, crop, need, i % 2 === 0, false);
    });
    g.selectedCrop = 'radish';
    g.tool = 'harvest';
    log(g, 'Harvested Star Pumpkin for 40 coins!');
    log(g, 'Harvested Golden Corn for 30 coins!');
    log(g, 'Day 18 — Spring: 6 crops grew, 8 ready to harvest');
    log(g, 'Rain today — free watering!');
    log(g, 'Welcome to Dewdrop Garden! Plant a seed, water it, harvest it.');
    return { garden: g, mouse: { x: 620, y: 470, inCanvas: true }, hoverPlot: { bed: 2, index: 2 } };
  }
  default: {
  // 'market' — Day 21, Market Day: double prices, a full late-season garden.
  g.day = 21;
  g.weather = 'sunny';
  g.coins = 486;
  g.earned = 472;
  g.seeds = { radish: 3, lettuce: 3, carrot: 4, tomato: 4, corn: 3, pumpkin: 2 };
  g.harvest = { radish: 12, lettuce: 9, carrot: 8, tomato: 6, corn: 3, pumpkin: 2 };
  mixedBed(g, 0, ['tomato', 'corn', 'pumpkin', 'radish', 'lettuce', 'carrot', 'tomato', 'corn'], 'Spring');
  mixedBed(g, 1, ['radish', 'lettuce', 'carrot', 'tomato', 'corn', 'pumpkin', 'radish', 'lettuce'], 'Spring');
  mixedBed(g, 2, ['corn', 'pumpkin', 'tomato', 'carrot', 'radish', 'lettuce', 'corn', 'pumpkin'], 'Spring');
  g.selectedCrop = 'pumpkin';
  g.tool = 'water';
  log(g, '★ MARKET DAY — everything sells DOUBLE!');
  log(g, 'Harvested Fire Tomato for 48 coins!');
  log(g, 'Day 21 — Spring: 7 crops grew, 5 ready to harvest');
  log(g, 'Almost at the 500-coin goal — 28 coins to go!');
  log(g, 'Welcome to Dewdrop Garden! Plant a seed, water it, harvest it.');
  return { garden: g, mouse: { x: 480, y: 200, inCanvas: true }, hoverPlot: { bed: 0, index: 1 } };
  }
  }
}
