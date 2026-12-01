// config.js — every tuning number, colour and crop definition for Dewdrop Garden.
// One place to balance the game: nothing else hard-codes a price, a grow time or a colour.

export const VIEW_W = 1280;
export const VIEW_H = 800;

export const SEASON_LENGTH = 28; // days per season
export const GOAL_COINS = 500; // coins earned by the end of day 28 for the season goal
export const START_COINS = 45;
export const PLOTS_PER_BED = 8;
export const BED_COUNT = 3;

export const PALETTE = {
  skyTop: '#8ecfee',
  skyBottom: '#dff3e3',
  grass: '#79c25f',
  grassDark: '#63ad4e',
  bedWood: '#8a5a33',
  bedWoodDark: '#6f4525',
  soilDry: '#7a5230',
  soilMoist: '#4e3018',
  soilFurrow: '#5d3d22',
  panel: '#fff8e7',
  panelEdge: '#d9c49a',
  ink: '#2f3a24',
  inkSoft: '#5c6b4a',
  gold: '#f2b705',
  water: '#3fa7d6',
  accent: '#e4572e',
};

// Six original crops. daysToGrow is the number of watered days from seed to ready.
// sell is the base coin price; seasonBonus lists the seasons that pay +25% and grow
// one day faster. Different schedules are the core choice: fast cheap crops now,
// or slow dear crops for the season's reward.
export const CROPS = [
  {
    id: 'radish', name: 'Dew Radish', short: 'Radish', key: '1',
    seedCost: 3, sell: 8, daysToGrow: 2,
    seasons: ['Spring'], leaf: '#3f9e4d', fruit: '#e4576b', fruitDark: '#c73e52',
    blurb: 'Fast and cheap. Spring loves it.',
  },
  {
    id: 'lettuce', name: 'Moon Lettuce', short: 'Lettuce', key: '2',
    seedCost: 4, sell: 10, daysToGrow: 2,
    seasons: ['Spring'], leaf: '#7cc24a', fruit: '#a8d94e', fruitDark: '#8abd3a',
    blurb: 'Crisp leaves, ready in two watered days.',
  },
  {
    id: 'carrot', name: 'Sun Carrot', short: 'Carrot', key: '3',
    seedCost: 5, sell: 14, daysToGrow: 3,
    seasons: ['Spring', 'Summer'], leaf: '#4c9a3f', fruit: '#f08a24', fruitDark: '#d96f0e',
    blurb: 'Sweet roots. Steady in any season.',
  },
  {
    id: 'tomato', name: 'Fire Tomato', short: 'Tomato', key: '4',
    seedCost: 8, sell: 24, daysToGrow: 4,
    seasons: ['Summer'], leaf: '#3d8b40', fruit: '#e23b2e', fruitDark: '#b81f16',
    blurb: 'Summer pays best for these red suns.',
  },
  {
    id: 'corn', name: 'Golden Corn', short: 'Corn', key: '5',
    seedCost: 10, sell: 30, daysToGrow: 4,
    seasons: ['Summer'], leaf: '#5aa844', fruit: '#f7d54d', fruitDark: '#e0b32a',
    blurb: 'Tall stalks, golden ears, summer gold.',
  },
  {
    id: 'pumpkin', name: 'Star Pumpkin', short: 'Pumpkin', key: '6',
    seedCost: 12, sell: 40, daysToGrow: 5,
    seasons: ['Autumn'], leaf: '#4a8f3c', fruit: '#f08c1e', fruitDark: '#cf6d08',
    blurb: 'Slow, heavy, worth a fortune in autumn.',
  },
];

export const SEASONS = [
  { name: 'Spring', bonus: 'Radish & Lettuce: faster, +25%', tint: '#bfe8a8' },
  { name: 'Summer', bonus: 'Tomato & Corn: faster, +25%', tint: '#ffe9a3' },
  { name: 'Autumn', bonus: 'Pumpkin: faster, +25%', tint: '#ffc98a' },
  { name: 'Winter', bonus: 'All crops grow 1 day slower.', tint: '#cfe8ff' },
];

// Fixed special days inside each 28-day season, so the calendar is a planning tool:
// rain waters every bed for free, the market pays double, the festival lifts pumpkins.
export const SPECIAL_DAYS = {
  rain: [7, 18],
  market: [21],
  festival: [14],
};

export const WEATHER = {
  rainChance: 0.22,
};

export const START_SEEDS = { radish: 3, lettuce: 3, carrot: 3, tomato: 2, corn: 1, pumpkin: 1 };

export function cropById(id) {
  return CROPS.find((c) => c.id === id);
}
