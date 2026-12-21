/**
 * Statistics for a non-deterministic model: every case is run N times, so a result is a
 * proportion with uncertainty, not a single ✓/✗.
 */

/** Small, fast, seeded PRNG (mulberry32): the same seed gives the same samples. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates shuffle with the given random source (returns a new array). */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export interface Interval {
  low: number;
  high: number;
}

/**
 * Wilson score interval for k successes out of n (95% by default). Unlike p ± 1.96·SE it stays
 * within [0, 1] and is not zero-width at 0/n or n/n, which matters with 5 runs per case.
 */
export function wilson(k: number, n: number, z = 1.96): Interval {
  if (n === 0) return { low: 0, high: 1 };
  const p = k / n;
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denominator;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denominator;
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

function binomial(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/**
 * pass@k: chance that at least one of k runs drawn from the n observed passes (unbiased
 * estimator 1 − C(n−c, k)/C(n, k)). Optimistic: "the model can do it".
 */
export function passAtK(n: number, c: number, k: number): number {
  if (k > n) throw new Error(`k (${k}) > n (${n})`);
  return 1 - binomial(n - c, k) / binomial(n, k);
}

/**
 * pass^k: chance that all k runs pass (C(c, k)/C(n, k)). Pessimistic: "the family sees the
 * right answer every time" – the number that matters for a background job.
 */
export function passHatK(n: number, c: number, k: number): number {
  if (k > n) throw new Error(`k (${k}) > n (${n})`);
  return binomial(c, k) / binomial(n, k);
}

export function mean(values: readonly number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : Number.NaN;
}

function percentile(sorted: readonly number[], q: number): number {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (i - lo);
}

/**
 * Percentile bootstrap of the mean over cases (95%). Resampling whole cases keeps the runs of
 * one case together: they are not independent observations.
 */
export function bootstrapMean(values: readonly number[], { iterations = 2000, seed = 1 } = {}): Interval {
  if (values.length === 0) return { low: Number.NaN, high: Number.NaN };
  const random = seededRandom(seed);
  const means: number[] = [];
  for (let b = 0; b < iterations; b++) {
    let sum = 0;
    for (let i = 0; i < values.length; i++) sum += values[Math.floor(random() * values.length)]!;
    means.push(sum / values.length);
  }
  means.sort((a, b) => a - b);
  return { low: percentile(means, 0.025), high: percentile(means, 0.975) };
}

/**
 * Paired comparison of two runs of the same cases: mean of (candidate − baseline) per case with
 * a bootstrap interval. Significant when the interval excludes 0.
 */
export function pairedDifference(
  baseline: readonly number[],
  candidate: readonly number[],
  options?: { iterations?: number; seed?: number },
): { diff: number; interval: Interval; significant: boolean } {
  if (baseline.length !== candidate.length) throw new Error("paired samples differ in length");
  const diffs = candidate.map((c, i) => c - baseline[i]!);
  const interval = bootstrapMean(diffs, options);
  return { diff: mean(diffs), interval, significant: interval.low > 0 || interval.high < 0 };
}

export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let both = 0;
  for (const x of a) if (b.has(x)) both++;
  return both / (a.size + b.size - both);
}

/** Mean Jaccard similarity over all pairs of runs: 1 = every run gave the same operations. */
export function meanPairwiseJaccard(sets: readonly ReadonlySet<string>[]): number {
  if (sets.length < 2) return 1;
  const values: number[] = [];
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) values.push(jaccard(sets[i]!, sets[j]!));
  return mean(values);
}

/** counts[a][b]: how often rater A gave a and rater B gave b. */
export function confusionMatrix(pairs: readonly [number, number][], categories: number): number[][] {
  const m = Array.from({ length: categories }, () => new Array<number>(categories).fill(0));
  for (const [a, b] of pairs) m[a]![b]!++;
  return m;
}

/**
 * Cohen's kappa with quadratic weights for ordinal scores 0…categories−1: agreement beyond
 * chance, where 1 vs 2 is a smaller disagreement than 0 vs 2. Null when chance disagreement is
 * zero (both raters used a single, identical score), where kappa is undefined.
 */
export function weightedKappa(pairs: readonly [number, number][], categories: number): number | null {
  const n = pairs.length;
  if (n === 0) return null;
  const observed = confusionMatrix(pairs, categories);
  const rowSums = observed.map((r) => r.reduce((a, b) => a + b, 0));
  const colSums = observed[0]!.map((_, j) => observed.reduce((a, r) => a + r[j]!, 0));
  const max = (categories - 1) ** 2;
  let o = 0;
  let e = 0;
  for (let i = 0; i < categories; i++) {
    for (let j = 0; j < categories; j++) {
      const w = (i - j) ** 2 / max;
      o += (w * observed[i]![j]!) / n;
      e += (w * rowSums[i]! * colSums[j]!) / (n * n);
    }
  }
  return e === 0 ? null : 1 - o / e;
}
