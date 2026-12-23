// The measured maps against well-known places: a flipped axis or a shifted longitude fails here.
import { describe, expect, it } from 'vitest';
import { craterLevels, detailWeight } from './detail';
import { earthGrid } from './earthSurface';
import { marsGrid } from './marsSurface';
import { mercuryGrid } from './mercurySurface';
import { MARE_ALBEDO, moonGrid } from './moonSurface';

const COLUMNS = 256;
const ROWS = 128;
function at(grid: Float32Array, lon: number, lat: number): number {
  const column = Math.round((lon + 180) / (360 / COLUMNS));
  const row = Math.round((90 - lat) / (180 / ROWS));
  return grid[row * (COLUMNS + 1) + column] ?? NaN;
}

describe('measured surfaces', () => {
  it('the Moon has dark maria, bright highlands and a deep far-side basin', () => {
    const { albedo, heightKm } = moonGrid(COLUMNS, ROWS);
    for (const [lon, lat] of [
      [-16, 33], // Imbrium
      [18, 27], // Serenitatis
      [31, 8], // Tranquillitatis
      [59, 17], // Crisium
      [-39, -24], // Humorum
    ] as const) {
      expect(at(albedo, lon, lat)).toBeLessThan(MARE_ALBEDO[1]);
    }
    expect(at(albedo, 150, 10)).toBeGreaterThan(MARE_ALBEDO[1]);
    expect(at(heightKm, -169, -53)).toBeLessThan(-4); // South Pole–Aitken
    expect(at(heightKm, -158, 5)).toBeGreaterThan(4); // far-side highlands
  });

  it('Earth has land and sea in the right places', () => {
    const { land, brightness } = earthGrid(COLUMNS, ROWS);
    for (const [lon, lat] of [
      [-98, 39], // Kansas
      [20, 0], // Congo
      [134, -25], // Australia
      [100, 60], // Siberia
      [0, -85], // Antarctica
    ] as const) {
      expect(at(land, lon, lat)).toBeGreaterThan(0.8);
    }
    for (const [lon, lat] of [
      [-35, 30], // Atlantic
      [-150, 0], // Pacific
      [80, -20], // Indian Ocean
    ] as const) {
      expect(at(land, lon, lat)).toBeLessThan(0.2);
    }
    expect(at(brightness, 15, 23)).toBeGreaterThan(at(brightness, 20, 0)); // Sahara, Congo
  });

  it('Mars has its volcanoes, basins and dark regions', () => {
    const { heightKm, reflectance530 } = marsGrid(COLUMNS, ROWS);
    expect(Math.abs(at(heightKm, -133.8, 18.65) - 21.2)).toBeLessThan(2); // Olympus Mons
    expect(at(heightKm, 147.21, 25.02)).toBeGreaterThan(11); // Elysium Mons
    expect(at(heightKm, 70, -42)).toBeLessThan(-4); // Hellas
    expect(at(heightKm, 0, 65)).toBeLessThan(-3); // northern plains
    expect(at(reflectance530, 68, 9)).toBeLessThan(at(reflectance530, 25, 22)); // Syrtis, Arabia
  });

  it('Mercury has bright ground around Debussy', () => {
    const { albedo } = mercuryGrid(COLUMNS, ROWS);
    const mean = albedo.reduce((sum, v) => sum + v, 0) / albedo.length;
    expect(at(albedo, 12.6, -33.9)).toBeGreaterThan(mean);
  });
});

describe('detail by height', () => {
  const levels = craterLevels({
    radiusKm: 1737.4,
    largestKm: 72,
    finestCellKm: 1.2,
    complexKm: 18,
  });
  /** Levels drawn when a pixel of a 1,000-pixel, 40° view covers the ground from `heightKm`. */
  const drawn = (heightKm: number): number => {
    const footprint = (heightKm * 2 * Math.tan(20 * (Math.PI / 180))) / 1000 / 1737.4;
    return levels.filter((l) => detailWeight(l.frequency, footprint) > 0.002).length;
  };

  it('adds levels as the camera descends, and stays bounded', () => {
    expect(levels.length).toBeLessThanOrEqual(6);
    expect(drawn(400_000)).toBe(0);
    expect(drawn(5_000)).toBeGreaterThan(0);
    expect(drawn(5_000)).toBeLessThan(levels.length);
    expect(drawn(200)).toBe(levels.length);
  });
});
