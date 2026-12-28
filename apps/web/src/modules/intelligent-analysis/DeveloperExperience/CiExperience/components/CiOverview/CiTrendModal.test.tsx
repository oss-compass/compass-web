import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import CiTrendModal from './CiTrendModal';

jest.mock('antd', () => ({
  Modal: ({ children }: React.PropsWithChildren) => children,
  Typography: { Title: 'h5' },
}));

Object.defineProperty(window, 'ResizeObserver', {
  configurable: true,
  value: jest.fn(() => ({ observe: jest.fn(), disconnect: jest.fn() })),
});

it.each([
  ['综合体验评分', '分', 94.9],
  ['覆盖仓库数', '仓', 12],
] as const)('shows weekly details on hover for %s', (title, unit, value) => {
  render(
    <CiTrendModal
      open
      weekly
      days={['2026-12-28', '2027-01-04']}
      onClose={jest.fn()}
      trend={{
        title,
        unit,
        values: [value, 90],
        last: 90,
        color: 'green',
        meaning: '',
        delta: { cls: 'flat', txt: '', word: '持平', arrow: '→' },
      }}
    />
  );
  const tooltip = () => screen.getByRole('tooltip');
  const zones = screen.getAllByTestId('trend-hover-zone');
  fireEvent.mouseEnter(zones[0]);
  expect(tooltip()).toHaveTextContent('2026-12-28 ~ 2027-01-03');
  expect(tooltip()).toHaveTextContent(title);
  expect(tooltip()).toHaveTextContent(String(value));
  fireEvent.mouseMove(zones[1]);
  expect(tooltip()).toHaveTextContent('2027-01-04 ~ 2027-01-10');
  fireEvent.mouseLeave(zones[1]);
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});
