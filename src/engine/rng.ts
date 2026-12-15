/**
 * Small seeded PRNG (mulberry32). Its whole state is one 32-bit integer,
 * so the game can save it and resume the exact same random sequence.
 */
export interface Rng {
  state: number;
}

export function createRng(seed: number): Rng {
  return { state: seed >>> 0 };
}

/** Uniform float in [0, 1). */
export function random(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Standard normal sample (Box-Muller). */
export function normal(rng: Rng): number {
  let u = 0;
  while (u === 0) u = random(rng);
  const v = random(rng);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function uniform(rng: Rng, min: number, max: number): number {
  return min + (max - min) * random(rng);
}

export function randInt(rng: Rng, min: number, maxInclusive: number): number {
  return Math.floor(uniform(rng, min, maxInclusive + 1));
}

export function chance(rng: Rng, p: number): boolean {
  return random(rng) < p;
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(random(rng) * items.length)];
}

/** Pick by weight. Items with weight 0 are never chosen. */
export function pickWeighted<T>(rng: Rng, items: readonly T[], weight: (item: T) => number): T | undefined {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  if (total <= 0) return undefined;
  let r = random(rng) * total;
  for (const item of items) {
    r -= weight(item);
    if (r < 0) return item;
  }
  return items[items.length - 1];
}
