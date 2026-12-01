// garden.js — the simulation core of Dewdrop Garden: beds and plots, soil that
// dries overnight, the seed pouch and the harvest basket, the shop, the
// calendar, the weather roll and the end-of-day turn. Nothing here touches the
// DOM or the canvas, so the whole rule set can be exercised on its own.
//
// How it is laid out: the two factories (plot, garden) come first, then the
// calendar lookups and the log/popup bookkeeping, then the player verbs
// (plant, water, harvest) with the shop, then the counters, and finally the
// weather roll and the overnight step. Public names, arguments and return
// shapes are exactly what the rest of the game expects; only the private
// arrangement and wording moved.

import {
  BED_COUNT,
  PLOTS_PER_BED,
  SEASON_LENGTH,
  GOAL_COINS,
  START_COINS,
  START_SEEDS,
  SPECIAL_DAYS,
  WEATHER,
  cropById,
} from './config.js';
import {
  daysNeeded,
  isReady,
  sellPrice,
  seasonOf,
  dayInSeason,
  specialKind,
} from './crops.js';
import { mulberry32 } from './random.js';

// ---------------------------------------------------------------------------
// Factories — one empty plot, one bed of plots, one whole garden
// ---------------------------------------------------------------------------

// A bare plot of soil. `justPlanted` ticks down a day at a time, so the
// renderer and the rules can spot a seedling that only just went in.
export function newPlot() {
  return {
    crop: null,
    progress: 0,
    moist: false,
    dryDays: 0,
    wilted: false,
    justPlanted: 0,
  };
}

// A bed is a row of bare plots, assembled by the garden factory below.
function freshBed() {
  return Array.from({ length: PLOTS_PER_BED }, () => newPlot());
}

// A brand-new garden: three beds of bare soil, a starting purse, the seed
// pouch the player opens with, and the watering can already in hand.
export function newGarden() {
  const beds = Array.from({ length: BED_COUNT }, () => freshBed());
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
    tool: 'water',
    muted: false,
  };
}

// Starting over is just a new garden; its own verb so a restart reads as
// intent in the caller, not as the constructor running a second time.
export function restartGarden() {
  return newGarden();
}

// ---------------------------------------------------------------------------
// Calendar lookups
// ---------------------------------------------------------------------------

export function seasonName(garden) {
  return seasonOf(garden.day).name;
}

export function dayInSeasonOf(garden) {
  return dayInSeason(garden.day);
}

// ---------------------------------------------------------------------------
// Bookkeeping: the garden log and the floating coin popups
// ---------------------------------------------------------------------------

// Newest line on top, trimmed to five so the log panel never overflows.
export function log(garden, line) {
  garden.log.unshift(line);
  if (garden.log.length > 5) {
    garden.log.length = 5;
  }
}

export function popup(garden, x, y, line, color) {
  const shade = color ? color : '#2f3a24';
  garden.popups.push({ x, y, text: line, color: shade, life: 1 });
}

// ---------------------------------------------------------------------------
// Plot access and the seed shop
// ---------------------------------------------------------------------------

export function plotAt(garden, bed, index) {
  return garden.beds[bed][index];
}

export function canAfford(garden, crop) {
  return garden.coins >= crop.seedCost;
}

export function buySeed(garden, cropId) {
  const crop = cropById(cropId);
  if (crop === undefined) {
    return { ok: false, msg: 'No such seed.' };
  }
  if (garden.coins < crop.seedCost) {
    return { ok: false, msg: `Not enough coins for ${crop.name} seeds.` };
  }
  garden.coins -= crop.seedCost;
  const owned = garden.seeds[cropId] || 0;
  garden.seeds[cropId] = owned + 1;
  log(garden, `Bought 1 ${crop.name} seed for ${crop.seedCost} coins.`);
  return { ok: true, msg: `Bought ${crop.name} seed.` };
}

// ---------------------------------------------------------------------------
// Player actions — each returns { ok, msg, ... } so the UI can show feedback
// ---------------------------------------------------------------------------

export function plantSeed(garden, bed, index) {
  const plot = plotAt(garden, bed, index);
  const crop = cropById(garden.selectedCrop);
  if (crop === undefined) {
    return { ok: false, msg: 'Pick a seed first.' };
  }
  if (plot.crop !== null) {
    return { ok: false, msg: 'Something already grows here.' };
  }
  const owned = garden.seeds[crop.id] || 0;
  if (owned <= 0) {
    // Helpful: buy one seed on the spot when the purse allows, so planting
    // never hits a dead end.
    if (garden.coins >= crop.seedCost) {
      buySeed(garden, crop.id);
    } else {
      return { ok: false, msg: `Out of ${crop.name} seeds — buy more in the seed shop.` };
    }
  }
  garden.seeds[crop.id] -= 1;
  plot.crop = crop.id;
  plot.progress = 0;
  plot.moist = false;
  plot.dryDays = 0;
  plot.wilted = false;
  plot.justPlanted = 1;
  log(garden, `Planted ${crop.name}. Water it every day!`);
  return { ok: true, msg: `Planted ${crop.name}.`, crop };
}

export function waterPlot(garden, bed, index) {
  const plot = plotAt(garden, bed, index);
  if (plot.crop === null) {
    return { ok: false, msg: 'Nothing planted here yet.' };
  }
  if (plot.moist) {
    return { ok: false, msg: 'This soil is already wet.' };
  }
  plot.moist = true;
  plot.dryDays = 0;
  if (plot.wilted === false) {
    return { ok: true, msg: 'Watered.' };
  }
  plot.wilted = false;
  log(garden, `${cropById(plot.crop).name} perked up again!`);
  return { ok: true, msg: 'Revived!', revived: true };
}

export function harvestPlot(garden, bed, index) {
  const plot = plotAt(garden, bed, index);
  if (plot.crop === null) {
    return { ok: false, msg: 'Nothing to harvest here.' };
  }
  const season = seasonName(garden);
  if (isReady(plot, season) === false) {
    return { ok: false, msg: `${cropById(plot.crop).name} is not ready yet — keep watering.` };
  }
  const crop = cropById(plot.crop);
  const price = sellPrice(crop, season, dayInSeasonOf(garden));
  garden.coins += price;
  garden.earned += price;
  const tally = garden.harvest[crop.id] || 0;
  garden.harvest[crop.id] = tally + 1;
  const earnedText = `Harvested ${crop.name} for ${price} coins!`;
  log(garden, earnedText);
  garden.beds[bed][index] = newPlot();
  return { ok: true, msg: earnedText, price, crop };
}

// ---------------------------------------------------------------------------
// Counters over all plots
// ---------------------------------------------------------------------------

// Walk every plot once and tally the ones the test accepts. Both public
// counters below are thin wrappers over this one walk.
function tallyPlots(garden, test) {
  let total = 0;
  garden.beds.forEach((bed) => {
    bed.forEach((plot) => {
      if (test(plot)) {
        total += 1;
      }
    });
  });
  return total;
}

export function countReady(garden) {
  const season = seasonName(garden);
  return tallyPlots(garden, (plot) => plot.crop !== null && isReady(plot, season));
}

export function countPlanted(garden) {
  return tallyPlots(garden, (plot) => plot.crop !== null);
}

// ---------------------------------------------------------------------------
// Weather and the end of the day
// ---------------------------------------------------------------------------

// Tomorrow's weather rolls from the day number, so a replay is reproducible.
export function rollWeather(day) {
  const rng = mulberry32(day * 7919 + 13);
  if (SPECIAL_DAYS.rain.includes(dayInSeason(day))) {
    return 'rain';
  }
  if (rng() < WEATHER.rainChance) {
    return 'rain';
  }
  return 'sunny';
}

// One word, pluralised the way the log lines do it: "1 crop grew", "2 crops grew".
function pluralize(count, singular) {
  if (count === 1) {
    return singular;
  }
  return singular + 's';
}

// Rate the finished season from the coins earned: 500 for one star, 750 for
// two, 1000 for three — and write the result into the garden log.
function rateSeason(garden) {
  garden.seasonDone = true;
  let stars = 0;
  if (garden.earned >= 1000) {
    stars = 3;
  } else if (garden.earned >= 750) {
    stars = 2;
  } else if (garden.earned >= GOAL_COINS) {
    stars = 1;
  }
  garden.stars = stars;
  if (stars > 0) {
    let word = 'stars';
    if (stars === 1) word = 'star';
    log(garden, `Season complete! You earned ${garden.earned} coins — ${stars} ${word}!`);
  } else {
    log(garden, `Season complete! You earned ${garden.earned} coins — the ${GOAL_COINS}-coin goal waits for next season.`);
  }
}

// One planted plot's overnight step. A wet plot (watered, or rained on) grows
// a day and clears its dry streak; a dry plot adds a dry day and wilts on the
// second in a row. Soil always dries overnight — water carries one day, never two.
function agePlot(plot, season, rained, tally) {
  const wet = plot.moist || rained;
  if (wet) {
    if (plot.wilted === false) {
      plot.progress += 1;
      tally.grew += 1;
    }
    plot.dryDays = 0;
  } else {
    plot.dryDays += 1;
    if (plot.dryDays >= 2 && plot.wilted === false) {
      plot.wilted = true;
      tally.wilted += 1;
    }
  }
  plot.moist = false;
  if (plot.justPlanted > 0) {
    plot.justPlanted -= 1;
  }
  if (isReady(plot, season)) {
    tally.ready += 1;
  }
}

export function endDay(garden) {
  const season = seasonName(garden);
  const tally = { grew: 0, wilted: 0, ready: 0 };
  const rained = garden.weather === 'rain';
  garden.beds.forEach((bed) => {
    bed.forEach((plot) => {
      if (plot.crop === null) {
        return;
      }
      agePlot(plot, season, rained, tally);
    });
  });
  garden.day += 1;
  garden.weather = rollWeather(garden.day);
  const kind = specialKind(garden.day);
  let note = `Day ${garden.day} — ${seasonName(garden)}: ${tally.grew} ${pluralize(tally.grew, 'crop')} grew`;
  if (tally.ready > 0) {
    note += `, ${tally.ready} ready to harvest`;
  }
  if (tally.wilted > 0) {
    note += `, ${tally.wilted} wilted from thirst`;
  }
  if (garden.weather === 'rain') {
    note += '. Rain today — free watering!';
  }
  if (kind === 'market') {
    note += ' Market Day: everything sells DOUBLE!';
  }
  if (kind === 'festival') {
    note += ' Spring Festival: pumpkins pay +50%!';
  }
  log(garden, note);
  // The season ends when day 28 has been played and day 29 begins.
  if (garden.day > SEASON_LENGTH && garden.seasonDone === false) {
    rateSeason(garden);
  }
  return {
    grew: tally.grew,
    wilted: tally.wilted,
    ready: tally.ready,
    weather: garden.weather,
    special: kind,
  };
}
