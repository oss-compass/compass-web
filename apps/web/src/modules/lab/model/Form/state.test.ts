import { formState, actions } from './state';

const createMetric = (ident: string, weight: number) => ({
  defaultThreshold: 1,
  defaultWeight: 1,
  metricId: 1,
  id: 1,
  ident,
  category: 'git',
  threshold: 1,
  weight,
});

describe('Form state', () => {
  beforeEach(() => {
    actions.resetForm();
    formState.metricSet = [
      createMetric('a', 50),
      createMetric('b', 25),
      createMetric('c', 25),
    ];
  });

  it('writes adjusted metric weights with a total of 100', () => {
    actions.adjustMetricWeightHandle(60, 1);

    expect(formState.metricSet.map((item) => item.weight)).toEqual([50, 50, 0]);
  });
});
