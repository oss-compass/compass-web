import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import CiOverview from './index';

jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
jest.mock('next/dynamic', () => () => () => null);
jest.mock('./CiScoreInsights', () => () => null);

it.each([
  [[87], false],
  [[null, 87], false],
  [[87, 87], true],
] as const)('renders the trend for %j', (scores, hasTrend) => {
  const days = scores.map((_, index) => `2026-11-${24 + index}`);
  render(
    <CiOverview
      data={{
        runtime: { name: 'runtime', workflow: 'ci', days, boards: {} },
      }}
      journeys={{
        runtime: {
          projectName: 'runtime',
          workflow: 'ci',
          days,
          boards: Object.fromEntries(
            days.map((day, index) => [
              day,
              {
                scores: {
                  total: scores[index],
                  scoring_version: 'ci-experience-v1',
                },
              },
            ])
          ),
        },
      }}
      onRetryPain={jest.fn()}
    />
  );
  expect(screen.getByText('87')).toBeVisible();
  const trend = screen.queryByRole('button', {
    name: '查看综合体验评分趋势',
  });
  if (hasTrend) {
    expect(trend).toBeVisible();
  } else {
    expect(trend).not.toBeInTheDocument();
  }
});

it('shows the current scoring document in a collapsed QA section at the bottom of the overview', () => {
  const days = ['2026-11-23', '2026-11-24'];
  render(
    <CiOverview
      data={{
        runtime: { name: 'runtime', workflow: 'ci', days, boards: {} },
      }}
      journeys={{
        runtime: {
          projectName: 'runtime',
          workflow: 'ci',
          days,
          boards: {
            [days[0]]: {
              scores: { total: 75, caliber: 'score-v0.9.0-20261123' },
            },
            [days[1]]: {
              scores: { total: 80, scoring_version: 'ci-experience-v1' },
            },
          },
        },
      }}
      onRetryPain={jest.fn()}
    />
  );

  const qa = within(screen.getByRole('region', { name: 'QA' }));
  const question = qa.getByRole('button', {
    name: /综合体验评分如何计算/,
  });
  const headings = screen.getAllByRole('heading', { level: 4 });
  expect(headings[headings.length - 1]).toHaveTextContent('QA');
  expect(question).toHaveAttribute('aria-expanded', 'false');
  expect(
    screen.queryByText('社区工程体验报告得分说明')
  ).not.toBeInTheDocument();

  fireEvent.keyDown(question, { key: 'Enter' });
  expect(question).toHaveAttribute('aria-expanded', 'true');
  expect(qa.getByText('CI 综合体验评分 v1')).toBeVisible();
  expect(qa.getByRole('columnheader', { name: '分数区间' })).toBeVisible();
  expect(qa.getByText(/综合分 = 四舍五入/)).toBeVisible();

  fireEvent.click(question);
  expect(question).toHaveAttribute('aria-expanded', 'false');

  fireEvent.click(screen.getByRole('button', { name: '查看综合体验评分规则' }));
  const dialog = within(
    screen.getByRole('dialog', { name: '综合体验评分规则' })
  );
  expect(dialog.getByText('CI 综合体验评分 v1')).toBeInTheDocument();
  expect(
    dialog.getByRole('columnheader', { name: '指标描述' })
  ).toBeInTheDocument();
  expect(
    dialog.getByRole('columnheader', { name: '计算方式' })
  ).toBeInTheDocument();
  expect(dialog.getAllByRole('rowheader')).toHaveLength(11);
  expect(dialog.getByText(/此前最多 28 个观测日/)).toBeInTheDocument();
  expect(dialog.getByText(/总览按所选评分口径统计/)).toBeInTheDocument();
});
