import {
  sumPre,
  getRemainingWeight,
  adjustmentArray,
  adjustWeightedItems,
} from './utils';

const sumWeights = (weights: number[]) =>
  weights.reduce((sum, weight) => sum + weight, 0);

const expectWeightSet = (result: number[], expected: number[]) => {
  expect(result).toEqual(expected);
  expect(result.every((weight) => weight >= 0)).toBe(true);
  expect(sumWeights(result)).toBeCloseTo(100, 10);
};

describe('utils', () => {
  it('sumPre', function () {
    expect(sumPre(1, [1, 2, 3, 4])).toEqual(1);
    expect(sumPre(2, [0.2, 0.1])).toEqual(0.3);
  });

  it('getRemainingWeight', function () {
    expect(getRemainingWeight(0, [50, 25, 25])).toEqual(100);
    expect(getRemainingWeight(1, [50, 25, 25])).toEqual(50);
    expect(getRemainingWeight(1, [120, 0, 0])).toEqual(0);
  });

  it('adjustmentArray ', function () {
    expectWeightSet(adjustmentArray([34, 33, 33], 0, 44), [44, 23, 33]);
    expectWeightSet(adjustmentArray([34, 33, 33], 0, 99), [99, 0, 1]);
    expectWeightSet(adjustmentArray([33, 33, 33, 1], 0, 99), [99, 0, 0, 1]);
    expectWeightSet(
      adjustmentArray([22.2, 17.13, 35.67, 25], 0, 22.23),
      [22.23, 17.1, 35.67, 25]
    );
  });

  it('clamps a middle weight to the budget left by preceding weights', function () {
    expectWeightSet(adjustmentArray([50, 25, 25], 1, 60), [50, 50, 0]);
  });

  it('keeps the total at 100 when the last weight increases or decreases', function () {
    expectWeightSet(adjustmentArray([50, 25, 25], 2, 90), [10, 0, 90]);
    expectWeightSet(adjustmentArray([50, 25, 25], 2, 10), [50, 40, 10]);
  });

  it('tops up the final processed weight when the diff exceeds earlier weights', function () {
    expectWeightSet(adjustmentArray([20, 20, 20], 2, 90), [10, 0, 90]);
  });

  it('keeps a single weight at 100', function () {
    expect(adjustmentArray([100], 0, 50)).toEqual([100]);
  });

  it('adjustWeightedItems updates weights without mutating items', function () {
    const items = [
      { ident: 'a', weight: 50 },
      { ident: 'b', weight: 25 },
      { ident: 'c', weight: 25 },
    ];

    const result = adjustWeightedItems(items, 1, 60);

    expect(result).toEqual([
      { ident: 'a', weight: 50 },
      { ident: 'b', weight: 50 },
      { ident: 'c', weight: 0 },
    ]);
    expect(items.map((item) => item.weight)).toEqual([50, 25, 25]);
  });
});
