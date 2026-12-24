import { getMetricChangeSummary } from './rerunJobPresentation';

it('复测阶段分差最多显示一位小数，保留正负号和整数', () => {
  expect(
    getMetricChangeSummary({
      metrics: [
        { stage_name: '创建', delta_blended: 10 },
        { stage_name: '推进讨论', delta_blended: 20 },
        { stage_name: '产出与闭环', delta_blended: 13.200000000000003 },
        { stage_id: 'S4', delta_blended: -3.299999999999997 },
      ],
    })
  ).toEqual(['创建 +10', '推进讨论 +20', '产出与闭环 +13.2', 'S4 -3.3']);
});

it('忽略缺失、无效和舍入后为零的分差', () => {
  expect(
    getMetricChangeSummary({
      metrics: [null, undefined, NaN, 0, -0.00000000001, 0.01].map(
        (delta_blended) => ({ delta_blended })
      ),
    })
  ).toEqual([]);
});
