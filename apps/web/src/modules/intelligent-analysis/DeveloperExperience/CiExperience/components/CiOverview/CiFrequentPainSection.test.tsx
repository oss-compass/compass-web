import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import CiFrequentPainSection from './CiFrequentPainSection';
import type { CiTopIssue } from './communityMetrics';

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: jest.fn().mockImplementation(() => ({
      matches: false,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    })),
  });
});

const issue = (
  key: string,
  kb: string,
  status: CiTopIssue['status'] = 'pending'
): CiTopIssue => ({
  key,
  problemKey: key,
  repo: key,
  slug: key,
  workflow: 'ci',
  day: '2026-11-03',
  kb,
  title: `实际问题 ${key}`,
  pri: 'P2',
  status,
  dim: '稳定性',
  journeyStages: ['编译'],
  impact: {},
});

it('limits the ranking to five groups and opens details matching each closure view', async () => {
  const description =
    'AI 泄密扫描触发 agent-hub 403，导致多个仓库的门禁检查失败';
  const issues = [
    {
      ...issue('one', 'infra.agent-hub-403'),
      title: description,
      responsible_party: '基础设施团队',
      responsible_person: '李四',
    },
    {
      ...issue('two', 'infra.agent-hub-403', 'confirmed'),
      responsible_party: '构建团队',
    },
    issue('three', 'infra.agent-hub-403', 'fixed'),
    ...Array.from({ length: 5 }, (_, index) =>
      issue(`extra-${index}`, `其他问题${index}`)
    ),
  ];
  render(
    <CiFrequentPainSection
      issues={issues}
      reportHref={(repo) => `/ci?repo=${repo}`}
    />
  );
  expect(screen.getByRole('heading', { name: 'TOP 问题' })).toBeInTheDocument();
  const card = within(screen.getByRole('region', { name: '高频问题 TOP5' }));
  expect(
    card.getAllByRole('button', { name: /^查看.*的问题数，/ })
  ).toHaveLength(5);
  expect(
    card.getByRole('cell', { name: '基础设施团队、构建团队' })
  ).toBeVisible();
  expect(card.queryByText('infra.agent-hub-403')).not.toBeInTheDocument();
  const problemButton = card.getByRole('button', { name: description });
  expect(problemButton).toHaveClass('truncate');
  fireEvent.focus(problemButton);
  expect(await screen.findByRole('tooltip')).toHaveTextContent(description);
  fireEvent.blur(problemButton);
  fireEvent.click(
    card.getByRole('button', { name: `查看${description}的问题数，3项` })
  );
  let dialog = within(await screen.findByRole('dialog'));
  expect(
    await dialog.findAllByRole('link', { name: '查看报告', exact: true })
  ).toHaveLength(3);
  expect(
    dialog.getByRole('cell', { name: '基础设施团队' })
  ).toBeInTheDocument();
  expect(dialog.getByRole('cell', { name: '构建团队' })).toBeInTheDocument();
  expect(dialog.getByRole('cell', { name: '李四' })).toBeInTheDocument();
  const personFilter = dialog.getByRole('button', { name: '筛选责任人' });
  fireEvent.click(personFilter);
  const menu = within(await screen.findByRole('menu'));
  fireEvent.click(menu.getByText('李四'));
  fireEvent.click(screen.getByRole('button', { name: /确\s*定/ }));
  expect(personFilter).toHaveAttribute('aria-pressed', 'true');
  expect(
    dialog.getAllByRole('link', { name: '查看报告', exact: true })
  ).toHaveLength(1);
  expect(
    dialog.queryByRole('cell', { name: '构建团队' })
  ).not.toBeInTheDocument();
  fireEvent.click(dialog.getByRole('button', { name: 'Close', exact: true }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  );

  fireEvent.click(card.getByRole('radio', { name: '未闭环', exact: true }));
  fireEvent.click(
    card.getByRole('button', { name: `查看${description}的未闭环问题数，2项` })
  );
  dialog = within(screen.getByRole('dialog'));
  expect(
    await dialog.findAllByRole('link', { name: '查看报告', exact: true })
  ).toHaveLength(2);
  expect(dialog.queryByText('已修复')).not.toBeInTheDocument();
  fireEvent.click(dialog.getByRole('button', { name: 'Close', exact: true }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  );

  fireEvent.click(card.getByRole('radio', { name: '已修复', exact: true }));
  fireEvent.click(
    card.getByRole('button', { name: '查看实际问题 three的已修复问题数，1项' })
  );
  dialog = within(screen.getByRole('dialog'));
  expect(
    await dialog.findByRole('link', { name: '查看报告', exact: true })
  ).toHaveAttribute('href', '/ci?repo=three');
  expect(
    dialog.getByRole('button', { name: '实际问题 three' })
  ).toHaveTextContent('实际问题 three');
  expect(dialog.getByText('已修复')).toBeInTheDocument();
});

it('shows an empty result without placeholder problems', () => {
  render(<CiFrequentPainSection issues={[]} reportHref={() => '/ci'} />);
  expect(screen.getByText('暂无匹配问题')).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: /^查看.*的问题数，/ })
  ).not.toBeInTheDocument();
});
