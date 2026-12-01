// garden.js — the pure simulation: beds, plots, water and soil that carry between
// days, the seed and harvest inventories, the shop, the season calendar, weather
// and the end-of-day. No DOM, no canvas here, so the rules can be tested on their own.

import {
  BED_COUNT, PLOTS_PER_BED, SEASON_LENGTH, GOAL_COINS, START_COINS,
  START_SEEDS, SPECIAL_DAYS, WEATHER, cropById,
} from './config.js';
import { daysNeeded, isReady, sellPrice, seasonOf, dayInSeason, specialKind } from './crops.js';
import { mulberry32 } from './random.js';

export function newPlot() {
  return { crop: null, progress: 0, moist: false, dryDays: 0, wilted: false, justPlanted: 0 };
}

export function newGarden() {
  const beds = [];
  for (let b = 0; b < BED_COUNT; b++) {
    const plots = [];
    for (let p = 0; p < PLOTS_PER_BED; p++) plots.push(newPlot());
    beds.push(plots);
  }
  return {
    day: 1,
    coins: START_COINS,
    earned: 0,
    seeds: { ...START_SEEDS },
    harvest: {},
    beds,
    weather: 'sunny',
    log: ['Welcome to Dewdrop Garden! Plant a seed, water it, harvest it.'],
    popups: [],
    seasonDone: false,
    stars: 0,
    selectedCrop: 'radish',
    tool: 'water', // 'plant' | 'water' | 'harvest' — the can starts in hand
    muted: false,
  };
}

export function seasonName(g) {
  return seasonOf(g.day).name;
}

export function dayInSeasonOf(g) {
  return dayInSeason(g.day);
}

export function log(g, text) {
  g.log.unshift(text);
  if (g.log.length > 5) g.log.length = 5;
}

export function popup(g, x, y, text, color) {
  g.popups.push({ x, y, text, color: color || '#2f3a24', life: 1 });
}

export function plotAt(g, bed, index) {
  return g.beds[bed][index];
}

export function canAfford(g, crop) {
  return g.coins >= crop.seedCost;
}

export function buySeed(g, cropId) {
  const crop = cropById(cropId);
  if (!crop) return { ok: false, msg: 'No such seed.' };
  if (g.coins < crop.seedCost) return { ok: false, msg: `Not enough coins for ${crop.name} seeds.` };
  g.coins -= crop.seedCost;
  g.seeds[cropId] = (g.seeds[cropId] || 0) + 1;
  log(g, `Bought 1 ${crop.name} seed for ${crop.seedCost} coins.`);
  return { ok: true, msg: `Bought ${crop.name} seed.` };
}

export function plantSeed(g, bed, index) {
  const plot = plotAt(g, bed, index);
  const crop = cropById(g.selectedCrop);
  if (!crop) return { ok: false, msg: 'Pick a seed first.' };
  if (plot.crop) return { ok: false, msg: 'Something already grows here.' };
  if ((g.seeds[crop.id] || 0) <= 0) {
    // Helpful: auto-buy one seed if the purse allows, so planting never dead-ends.
    if (g.coins >= crop.seedCost) {
      buySeed(g, crop.id);
    } else {
      return { ok: false, msg: `Out of ${crop.name} seeds — buy more in the seed shop.` };
    }
  }
  g.seeds[crop.id] -= 1;
  plot.crop = crop.id;
  plot.progress = 0;
  plot.moist = false;
  plot.dryDays = 0;
  plot.wilted = false;
  plot.justPlanted = 1;
  log(g, `Planted ${crop.name}. Water it every day!`);
  return { ok: true, msg: `Planted ${crop.name}.`, crop };
}

export function waterPlot(g, bed, index) {
  const plot = plotAt(g, bed, index);
  if (!plot.crop) return { ok: false, msg: 'Nothing planted here yet.' };
  if (plot.moist) return { ok: false, msg: 'This soil is already wet.' };
  plot.moist = true;
  plot.dryDays = 0;
  if (plot.wilted) {
    plot.wilted = false;
    log(g, `${cropById(plot.crop).name} perked up again!`);
    return { ok: true, msg: 'Revived!', revived: true };
  }
  return { ok: true, msg: 'Watered.' };
}

export function harvestPlot(g, bed, index) {
  const plot = plotAt(g, bed, index);
  if (!plot.crop) return { ok: false, msg: 'Nothing to harvest here.' };
  if (!isReady(plot, seasonName(g))) {
    return { ok: false, msg: `${cropById(plot.crop).name} is not ready yet — keep watering.` };
  }
  const crop = cropById(plot.crop);
  const price = sellPrice(crop, seasonName(g), dayInSeasonOf(g));
  g.coins += price;
  g.earned += price;
  g.harvest[crop.id] = (g.harvest[crop.id] || 0) + 1;
  const earnedText = `Harvested ${crop.name} for ${price} coins!`;
  log(g, earnedText);
  g.beds[bed][index] = newPlot();
  return { ok: true, msg: earnedText, price, crop };
}

export function countReady(g) {
  let n = 0;
  for (const bed of g.beds) {
    for (const plot of bed) {
      if (plot.crop && isReady(plot, seasonName(g))) n++;
    }
  }
  return n;
}

export function countPlanted(g) {
  let n = 0;
  for (const bed of g.beds) for (const plot of bed) if (plot.crop) n++;
  return n;
}

// Roll tomorrow's weather from the day number, so a replay is reproducible.
export function rollWeather(day) {
  const rng = mulberry32(day * 7919 + 13);
  if (SPECIAL_DAYS.rain.includes(dayInSeason(day))) return 'rain';
  return rng() < WEATHER.rainChance ? 'rain' : 'sunny';
}

export function endDay(g) {
  const season = seasonName(g);
  let grew = 0;
  let wilted = 0;
  let ready = 0;
  for (const bed of g.beds) {
    for (const plot of bed) {
      if (!plot.crop) continue;
      if (plot.moist || g.weather === 'rain') {
        if (!plot.wilted) {
          plot.progress += 1;
          grew++;
        }
        plot.dryDays = 0;
      } else {
        plot.dryDays += 1;
        if (plot.dryDays >= 2 && !plot.wilted) {
          plot.wilted = true;
          wilted++;
        }
      }
      plot.moist = false; // soil dries overnight; water carries one day, never two
      if (plot.justPlanted > 0) plot.justPlanted -= 1;
      if (isReady(plot, season)) ready++;
    }
  }
  g.day += 1;
  g.weather = rollWeather(g.day);
  const kind = specialKind(g.day);
  let note = `Day ${g.day} — ${seasonName(g)}: ${grew} crop${grew === 1 ? '' : 's'} grew`;
  if (ready > 0) note += `, ${ready} ready to harvest`;
  if (wilted > 0) note += `, ${wilted} wilted from thirst`;
  if (g.weather === 'rain') note += '. Rain today — free watering!';
  if (kind === 'market') note += ' Market Day: everything sells DOUBLE!';
  if (kind === 'festival') note += ' Spring Festival: pumpkins pay +50%!';
  log(g, note);
  // The season ends when day 28 has been played and day 29 begins.
  if (g.day > SEASON_LENGTH) {
    // Season's last day has just ended: score the season.
    if (!g.seasonDone) {
      g.seasonDone = true;
      g.stars = g.earned >= 1000 ? 3 : g.earned >= 750 ? 2 : g.earned >= GOAL_COINS ? 1 : 0;
      log(g, g.stars > 0
        ? `Season complete! You earned ${g.earned} coins — ${g.stars} star${g.stars === 1 ? '' : 's'}!`
        : `Season complete! You earned ${g.earned} coins — the ${GOAL_COINS}-coin goal waits for next season.`);
    }
  }
  return { grew, wilted, ready, weather: g.weather, special: kind };
}

export function restartGarden() {
  return newGarden();
}
