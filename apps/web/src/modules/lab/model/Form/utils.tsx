import Big from 'big.js';

export const sumPre = (index: number, values: number[]): number => {
  let sum = new Big(0);
  for (let i = 0; i < index; i++) {
    sum = sum.plus(values[i]);
  }
  return sum.toNumber();
};

export const minus = (a: number, b: number): number => {
  return new Big(a).minus(b).toNumber();
};

// Budget available to a non-final weight after the preceding weights.
export const getRemainingWeight = (
  index: number,
  weights: number[]
): number => {
  return Math.max(0, minus(100, sumPre(index, weights)));
};

export const getItem = (
  arr: number[],
  index: number,
  diff: number
): { result: number; left?: number } => {
  const isLast = index === arr.length - 1;
  const preSum = sumPre(index, arr);
  const remaining = new Big(100).minus(preSum);

  if (isLast) {
    // The final slot must absorb the remaining budget. Returning 0 when a
    // carried diff exceeds its old weight would leave the total below 100.
    return { result: remaining.gt(0) ? remaining.toNumber() : 0 };
  }

  if (remaining.lte(0)) {
    return { result: 0 };
  }

  let value = new Big(arr[index]).minus(diff);
  if (value < 0) {
    return { result: 0, left: Math.abs(value) };
  }

  // Never let a non-final weight take more than the unallocated budget.
  if (value.gt(remaining)) {
    value = remaining;
  }

  return { result: value.toNumber() };
};

export const adjustmentArray = (
  arr: number[],
  index: number,
  value: number
): number[] => {
  const isLast = index === arr.length - 1;
  // Non-final weights can only take the budget left by preceding items.
  // Clamping here keeps the following weights non-negative and the total at 100.
  const maxValue = isLast ? 100 : getRemainingWeight(index, arr);
  const nextValue = Math.min(Math.max(0, value), maxValue);
  let diff = new Big(nextValue).minus(arr[index]).toNumber();

  if (isLast) {
    const newArr = [...arr].reverse();
    newArr[0] = nextValue;

    for (let i = 1; i < arr.length; i++) {
      const { result, left = 0 } = getItem(newArr, i, diff);
      newArr[i] = result;
      diff = left;
    }

    // A single weight has no other item to absorb the remaining budget.
    if (newArr.length === 1) {
      newArr[0] = 100;
    }
    return newArr.reverse();
  } else {
    const newArr = [...arr];
    newArr[index] = nextValue;

    for (let i = index + 1; i < arr.length; i++) {
      const { result, left = 0 } = getItem(newArr, i, diff);
      newArr[i] = result;
      diff = left;
    }
    return newArr;
  }
};

export const adjustWeightedItems = <T extends { weight: number }>(
  items: T[],
  index: number,
  value: number
): T[] => {
  const weights = items.map((item) => item.weight);
  const newWeights = adjustmentArray(weights, index, value);

  return items.map((item, itemIndex) => ({
    ...item,
    weight: newWeights[itemIndex],
  }));
};
