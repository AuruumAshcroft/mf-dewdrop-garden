// crops.js — growth math for one crop: how fast it grows this season, what it
// sells for today, and which of the five visible stages it is in.

import { SEASONS, SPECIAL_DAYS, cropById } from './config.js';

export const STAGE_NAMES = ['Seed', 'Sprout', 'Growing', 'Mature', 'Ready!'];
export const STAGE_COUNT = 5;

// Days a crop needs this season. Its bonus season grows it one day faster
// (never below 1); winter slows everything by a day.
export function daysNeeded(crop, seasonName) {
  let days = crop.daysToGrow;
  if (crop.seasons.includes(seasonName)) days -= 1;
  if (seasonName === 'Winter') days += 1;
  return Math.max(1, days);
}

export function isSeasonBonus(crop, seasonName) {
  return crop.seasons.includes(seasonName);
}

// Coins a harvest pays today: season bonus +25%, market day doubles everything,
// the spring festival lifts pumpkins another +50%.
export function sellPrice(crop, seasonName, dayInSeason) {
  let price = crop.sell;
  if (isSeasonBonus(crop, seasonName)) price = Math.round(price * 1.25);
  if (SPECIAL_DAYS.market.includes(dayInSeason)) price *= 2;
  if (SPECIAL_DAYS.festival.includes(dayInSeason) && crop.id === 'pumpkin') {
    price = Math.round(price * 1.5);
  }
  return price;
}

export function seasonOf(dayNumber) {
  const index = Math.floor((dayNumber - 1) / 28) % SEASONS.length;
  return SEASONS[index];
}

export function dayInSeason(dayNumber) {
  return ((dayNumber - 1) % 28) + 1;
}

export function specialKind(dayNumber) {
  const d = dayInSeason(dayNumber);
  if (SPECIAL_DAYS.rain.includes(d)) return 'rain';
  if (SPECIAL_DAYS.market.includes(d)) return 'market';
  if (SPECIAL_DAYS.festival.includes(d)) return 'festival';
  return null;
}

// Stage 0..4 from watered-day progress; a wilted crop shows its stage drooping.
export function stageOf(plot, seasonName) {
  const crop = cropById(plot.crop);
  if (!crop) return -1;
  const need = daysNeeded(crop, seasonName);
  return Math.min(STAGE_COUNT - 1, Math.floor((plot.progress / need) * STAGE_COUNT));
}

export function isReady(plot, seasonName) {
  const crop = cropById(plot.crop);
  return !!crop && plot.progress >= daysNeeded(crop, seasonName);
}
