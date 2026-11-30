import React from 'react';
import { render, screen } from '@testing-library/react';
import { SeverityBadge } from './Badges';

it.each([
  ['P0', 'P0_BLOCKER', 'P0 完全阻塞', '#fef2f2', '#fecaca', '#d14343'],
  ['p1', 'P1-严重', 'P1 关键卡点', '#fffbeb', '#fde68a', '#f4840c'],
  ['P2', 'P2_MAJOR', 'P2 显著影响', '#eff6ff', '#bfdbfe', '#4791ff'],
  ['P3', 'P3_MINOR', 'P3 轻微影响', '#f8fafc', '#e2e8f0', '#94a3b8'],
  [
    'P4',
    '非项目本身问题',
    'P4 非项目本身问题',
    '#f8fafc',
    '#e2e8f0',
    '#16a34a',
  ],
])(
  'renders %s and %s using the same severity badge',
  (short, full, label, bg, border, color) => {
    render(
      <>
        <SeverityBadge severity={short} />
        <SeverityBadge severity={full} />
      </>
    );
    const badges = screen.getAllByText(label);
    expect(badges).toHaveLength(2);
    badges.forEach((badge) => {
      expect(badge).toHaveStyle({
        background: bg,
        borderColor: border,
        color,
        borderRadius: '8px',
      });
    });
  }
);
