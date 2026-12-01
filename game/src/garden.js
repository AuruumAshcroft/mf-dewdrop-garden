// garden.js — the rulebook of Dewdrop Garden, kept apart from any drawing
// or input: beds and plots, soil drying overnight, the seed pouch, the
// harvest basket, the shop, the calendar, the weather roll and the
// end-of-day turn. Nothing in here reaches for the DOM or the canvas, so
// the whole rule set can be run and tested on its own.
//
// Map of the file: the two makers (plot, garden) open it, then the season
// and day lookups, then the shop and the player verbs (plant, water,
// harvest), then the counts, then the weather roll with the overnight
// step, and finally the log and popup bookkeeping. Public names, arguments
// and return shapes stay exactly as the rest of the game expects; only the
// private layout and phrasing moved.

import { BED_COUNT, PLOTS_PER_BED, SEASON_LENGTH, GOAL_COINS, START_COINS, START_SEEDS, SPECIAL_DAYS, WEATHER, cropById } from './config.js';
import { daysNeeded, isReady, sellPrice, seasonOf, dayInSeason, specialKind } from './crops.js';
import { mulberry32 } from './random.js';

// ---------------------------------------------------------------------------
// Makers — one empty plot, one bed of plots, one whole garden
// ---------------------------------------------------------------------------

// An empty patch of soil. `justPlanted` counts down one day at a time, so
// the renderer and the rules can tell a seedling that only just went in.
export function newPlot() {
  return { crop: null, progress: 0, moist: false, dryDays: 0, wilted: false, justPlanted: 0 };
}

// A bed is one row of empty plots, put together by the garden maker below.
function makeBed() { return Array.from({ length: PLOTS_PER_BED }, () => newPlot()); }

// A fresh garden: three beds of bare soil, a starting purse, the seed pouch
// the player starts with, and the watering can already in hand.
export function newGarden() {
  const beds = Array.from({ length: BED_COUNT }, () => makeBed());
  return {
    day: 1, coins: START_COINS, earned: 0, seeds: { ...START_SEEDS }, harvest: {}, beds,
    weather: 'sunny',
    log: ['Welcome to Dewdrop Garden! Plant a seed, water it, harvest it.'],
    popups: [], seasonDone: false, stars: 0, selectedCrop: 'radish', tool: 'water', muted: false,
  };
}

// Starting over just builds a new garden; its own verb so a restart reads
// as intent where it is called, not as the maker running twice.
export function restartGarden() { return newGarden(); }

// ---------------------------------------------------------------------------
// Season and day lookups
// ---------------------------------------------------------------------------

export function seasonName(g) { return seasonOf(g.day).name; }

export function dayInSeasonOf(g) { return dayInSeason(g.day); }

// ---------------------------------------------------------------------------
// Reaching a plot, and the seed shop
// ---------------------------------------------------------------------------

export function plotAt(g, bed, index) { return g.beds[bed][index]; }

export function canAfford(g, crop) { return g.coins >= crop.seedCost; }

export function buySeed(g, cropId) {
  const crop = cropById(cropId);
  if (crop === undefined) return { ok: false, msg: 'No such seed.' };
  if (g.coins < crop.seedCost) return { ok: false, msg: `Not enough coins for ${crop.name} seeds.` };
  g.coins -= crop.seedCost;
  g.seeds[cropId] = (g.seeds[cropId] || 0) + 1;
  log(g, `Bought 1 ${crop.name} seed for ${crop.seedCost} coins.`);
  return { ok: true, msg: `Bought ${crop.name} seed.` };
}

// ---------------------------------------------------------------------------
// Player verbs — each answers { ok, msg, ... } so the UI can show feedback
// ---------------------------------------------------------------------------

export function plantSeed(g, bed, index) {
  const p = plotAt(g, bed, index), crop = cropById(g.selectedCrop);
  if (crop === undefined) return { ok: false, msg: 'Pick a seed first.' };
  if (p.crop !== null) return { ok: false, msg: 'Something already grows here.' };
  if ((g.seeds[crop.id] || 0) <= 0) {
    // Kind move: buy one seed on the spot when the purse allows, so planting
    // never hits a dead end.
    if (g.coins >= crop.seedCost) buySeed(g, crop.id);
    else return { ok: false, msg: `Out of ${crop.name} seeds — buy more in the seed shop.` };
  }
  g.seeds[crop.id] -= 1;
  p.crop = crop.id; p.progress = 0; p.moist = false; p.dryDays = 0; p.wilted = false; p.justPlanted = 1;
  log(g, `Planted ${crop.name}. Water it every day!`);
  return { ok: true, msg: `Planted ${crop.name}.`, crop };
}

export function waterPlot(g, bed, index) {
  const p = plotAt(g, bed, index);
  if (p.crop === null) return { ok: false, msg: 'Nothing planted here yet.' };
  if (p.moist) return { ok: false, msg: 'This soil is already wet.' };
  p.moist = true; p.dryDays = 0;
  if (p.wilted === false) return { ok: true, msg: 'Watered.' };
  p.wilted = false;
  log(g, `${cropById(p.crop).name} perked up again!`);
  return { ok: true, msg: 'Revived!', revived: true };
}

export function harvestPlot(g, bed, index) {
  const p = plotAt(g, bed, index);
  if (p.crop === null) return { ok: false, msg: 'Nothing to harvest here.' };
  const season = seasonName(g);
  if (isReady(p, season) === false) return { ok: false, msg: `${cropById(p.crop).name} is not ready yet — keep watering.` };
  const crop = cropById(p.crop), price = sellPrice(crop, season, dayInSeasonOf(g));
  g.coins += price; g.earned += price;
  g.harvest[crop.id] = (g.harvest[crop.id] || 0) + 1;
  const earnedText = `Harvested ${crop.name} for ${price} coins!`;
  log(g, earnedText);
  g.beds[bed][index] = newPlot();
  return { ok: true, msg: earnedText, price, crop };
}

// ---------------------------------------------------------------------------
// Counts across every plot
// ---------------------------------------------------------------------------

// One walk over every plot, counting the ones that pass the test. The two
// public counters below are thin wrappers over this single walk.
function countWhere(g, test) {
  let total = 0;
  for (const bed of g.beds) for (const p of bed) total += test(p) ? 1 : 0;
  return total;
}

export function countReady(g) {
  const season = seasonName(g);
  return countWhere(g, (p) => p.crop !== null && isReady(p, season));
}

export function countPlanted(g) { return countWhere(g, (p) => p.crop !== null); }

// ---------------------------------------------------------------------------
// Weather, and closing the day
// ---------------------------------------------------------------------------

// The next day's weather is rolled from the day number, so a replay comes
// out the same.
export function rollWeather(day) {
  const rng = mulberry32(day * 7919 + 13);
  if (SPECIAL_DAYS.rain.includes(dayInSeason(day))) return 'rain';
  return rng() < WEATHER.rainChance ? 'rain' : 'sunny';
}

// One word, made plural the way the log lines say it: "1 crop grew", "2 crops grew".
function plural(count, singular) { return count === 1 ? singular : singular + 's'; }

// Score the finished season from the coins earned: 500 for one star, 750
// for two, 1000 for three — and write the result into the garden log.
function scoreSeason(g) {
  g.seasonDone = true;
  const stars = g.earned >= 1000 ? 3 : g.earned >= 750 ? 2 : g.earned >= GOAL_COINS ? 1 : 0;
  g.stars = stars;
  log(g, stars > 0
    ? `Season complete! You earned ${g.earned} coins — ${stars} ${stars === 1 ? 'star' : 'stars'}!`
    : `Season complete! You earned ${g.earned} coins — the ${GOAL_COINS}-coin goal waits for next season.`);
}

// One planted plot's overnight step. A wet plot (watered, or rained on)
// grows one day and drops its dry streak; a dry plot adds a dry day and
// wilts on the second in a row. Soil always dries overnight — water lasts
// one day, never two.
function ageOne(p, season, rained, tally) {
  if (p.moist || rained) {
    if (p.wilted === false) { p.progress += 1; tally.grew += 1; }
    p.dryDays = 0;
  } else {
    p.dryDays += 1;
    if (p.dryDays >= 2 && p.wilted === false) { p.wilted = true; tally.wilted += 1; }
  }
  p.moist = false;
  if (p.justPlanted > 0) p.justPlanted -= 1;
  if (isReady(p, season)) tally.ready += 1;
}

export function endDay(g) {
  const season = seasonName(g), tally = { grew: 0, wilted: 0, ready: 0 }, rained = g.weather === 'rain';
  for (const bed of g.beds) for (const p of bed) if (p.crop !== null) ageOne(p, season, rained, tally);
  g.day += 1;
  g.weather = rollWeather(g.day);
  const kind = specialKind(g.day);
  let note = `Day ${g.day} — ${seasonName(g)}: ${tally.grew} ${plural(tally.grew, 'crop')} grew`;
  if (tally.ready > 0) note += `, ${tally.ready} ready to harvest`;
  if (tally.wilted > 0) note += `, ${tally.wilted} wilted from thirst`;
  if (g.weather === 'rain') note += '. Rain today — free watering!';
  if (kind === 'market') note += ' Market Day: everything sells DOUBLE!';
  if (kind === 'festival') note += ' Spring Festival: pumpkins pay +50%!';
  log(g, note);
  // The season ends once day 28 has been played and day 29 begins.
  if (g.day > SEASON_LENGTH && g.seasonDone === false) scoreSeason(g);
  return { grew: tally.grew, wilted: tally.wilted, ready: tally.ready, weather: g.weather, special: kind };
}

// ---------------------------------------------------------------------------
// Bookkeeping: garden log and floating coin popups
// ---------------------------------------------------------------------------

// Newest line first, cut to five so the log panel never runs over.
export function log(g, line) {
  g.log.unshift(line);
  if (g.log.length > 5) g.log.length = 5;
}

export function popup(g, x, y, line, color) {
  g.popups.push({ x, y, text: line, color: color || '#2f3a24', life: 1 });
}
