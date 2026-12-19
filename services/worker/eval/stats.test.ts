import { describe, expect, it } from "vitest";
import {
  bootstrapMean,
  confusionMatrix,
  jaccard,
  meanPairwiseJaccard,
  pairedDifference,
  passAtK,
  passHatK,
  seededRandom,
  shuffle,
  weightedKappa,
  wilson,
} from "./stats.js";

describe("wilson", () => {
  it("matches hand-computed intervals for 5 runs", () => {
    const at = (k: number) => {
      const i = wilson(k, 5);
      return [Number(i.low.toFixed(4)), Number(i.high.toFixed(4))];
    };
    expect(at(0)).toEqual([0, 0.4345]);
    expect(at(3)).toEqual([0.2307, 0.8824]);
    expect(at(5)).toEqual([0.5655, 1]);
  });

  it("narrows with more runs", () => {
    const five = wilson(4, 5);
    const fifty = wilson(40, 50);
    expect(fifty.high - fifty.low).toBeLessThan(five.high - five.low);
  });
});

describe("pass@k and pass^k", () => {
  it("are the unbiased estimators", () => {
    expect(passAtK(5, 1, 1)).toBeCloseTo(0.2);
    expect(passAtK(5, 2, 2)).toBeCloseTo(0.7);
    expect(passAtK(5, 1, 5)).toBe(1);
    expect(passHatK(5, 4, 2)).toBeCloseTo(0.6);
    expect(passHatK(5, 4, 5)).toBe(0);
    expect(passHatK(5, 5, 5)).toBe(1);
  });

  it("rejects k above the number of runs", () => {
    expect(() => passAtK(3, 1, 4)).toThrow();
  });
});

describe("bootstrap", () => {
  it("is reproducible with a seed and collapses on constant data", () => {
    const values = [0, 0.2, 1, 1, 0.6, 0.8];
    expect(bootstrapMean(values, { seed: 7 })).toEqual(bootstrapMean(values, { seed: 7 }));
    const flat = bootstrapMean([0.4, 0.4, 0.4]);
    expect(flat.low).toBeCloseTo(0.4);
    expect(flat.high).toBeCloseTo(0.4);
  });

  it("brackets the mean", () => {
    const i = bootstrapMean([0, 0.2, 1, 1, 0.6, 0.8]);
    expect(i.low).toBeLessThan(0.6);
    expect(i.high).toBeGreaterThan(0.6);
  });

  it("calls a consistent improvement significant and noise not", () => {
    expect(pairedDifference([0, 0.2, 0.4], [0.2, 0.4, 0.6]).significant).toBe(true);
    const noise = pairedDifference([0.6, 0.8, 0.4, 1, 0.6], [0.8, 0.6, 0.4, 0.8, 0.8]);
    expect(noise.diff).toBeCloseTo(0);
    expect(noise.significant).toBe(false);
  });
});

describe("agreement", () => {
  it("jaccard of operation signatures", () => {
    expect(jaccard(new Set(["a", "b"]), new Set(["b", "c"]))).toBeCloseTo(1 / 3);
    expect(jaccard(new Set(), new Set())).toBe(1);
    expect(meanPairwiseJaccard([new Set(["a"]), new Set(["a"]), new Set(["b"])])).toBeCloseTo(1 / 3);
  });

  it("quadratic weighted kappa", () => {
    expect(weightedKappa([[0, 0], [1, 1], [2, 2]], 3)).toBe(1);
    // Hand-computed: observed weighted disagreement 0.0625, expected 0.3125.
    expect(weightedKappa([[0, 0], [0, 1], [1, 1], [2, 2]], 3)).toBeCloseTo(0.8);
    expect(weightedKappa([[2, 2], [2, 2]], 3)).toBeNull();
    expect(weightedKappa([[0, 2], [2, 0]], 3)).toBeLessThan(0);
  });

  it("confusion matrix counts rater pairs", () => {
    expect(confusionMatrix([[0, 1], [0, 1], [2, 2]], 3)).toEqual([
      [0, 2, 0],
      [0, 0, 0],
      [0, 0, 1],
    ]);
  });
});

describe("seeded sampling", () => {
  it("shuffles the same way for the same seed", () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(shuffle(items, seededRandom(3))).toEqual(shuffle(items, seededRandom(3)));
    expect(shuffle(items, seededRandom(3))).not.toEqual(shuffle(items, seededRandom(4)));
    expect([...shuffle(items, seededRandom(3))].sort()).toEqual(items);
  });
});
