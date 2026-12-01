import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import PainIssueTable from './PainIssueTable';
import type { IssuePainTracking } from '../types';
import { IssuePainTrackingStatus } from '../types';

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: jest.fn().mockReturnValue({
      matches: false,
      addListener: jest.fn(),
      removeListener: jest.fn(),
    }),
  });
});

describe('PainIssueTable with overview slim Issue data', () => {
  it('shows report assignees and the state snapshot time in the shared table', async () => {
    render(
      <PainIssueTable
        issues={[
          {
            number: '702',
            score: 60,
            metric_code: '',
            assignees: ['yuantao_', 'alice'],
            issue_state: 'closed',
            issue_state_updated_at: '2026-10-30T06:42:00+00:00',
          },
        ]}
        pagination={false}
      />
    );
    expect(
      screen.getByRole('columnheader', { name: '责任人' })
    ).toBeInTheDocument();
    expect(screen.getByText('yuantao_、alice')).toBeInTheDocument();
    expect(
      screen.getByRole('columnheader', { name: 'Issue 状态' })
    ).toBeInTheDocument();
    expect(screen.getByText('已关闭')).toBeInTheDocument();
    fireEvent.mouseOver(screen.getByLabelText('Issue 状态更新时间说明'));
    expect(await screen.findByText(/状态更新时间/)).toHaveTextContent('2026');
    expect(screen.getByText(/并非实时状态/)).toBeInTheDocument();
  });
  it('renders an archived Issue before the full detail request finishes', () => {
    render(
      <PainIssueTable
        issues={[{ number: '202', score: null, metric_code: '' }]}
        pagination={false}
      />
    );

    expect(screen.getByText('#202')).toBeInTheDocument();
  });
});

describe('PainIssueTable report advice', () => {
  it.each([['建议在标题中添加 [Bug] 前缀。'], [undefined]])(
    'shows the reason and any advice in the tooltip (%s)',
    async (advice) => {
      const reason = 'Issue 标题未声明类型。';
      render(
        <PainIssueTable
          issues={[
            { number: '328', score: 60, metric_code: '', reason, advice },
          ]}
          pagination={false}
        />
      );

      expect(
        screen.getByRole('columnheader', { name: '低分原因/改进建议' })
      ).toBeInTheDocument();
      const cell = screen.getByRole('cell', { name: reason });
      if (advice) expect(cell).not.toHaveTextContent(advice);

      fireEvent.mouseOver(within(cell).getByText(reason));
      const tooltip = await screen.findByRole('tooltip');
      expect(tooltip).toHaveTextContent(reason);
      if (advice) {
        expect(tooltip).toHaveTextContent(advice);
      } else {
        expect(tooltip).not.toHaveTextContent('改进建议');
      }
    }
  );
});

describe('PainIssueTable independent review operations', () => {
  it('keeps selections over the rerun limit and allows the user to deselect down to the limit', () => {
    const issues = Array.from({ length: 2001 }, (_, index) => ({
      number: String(index + 1),
      score: 20,
      metric_code: '',
    }));
    const tracking = {
      status: IssuePainTrackingStatus.TRACKING,
      trackingType: 'fix',
      activeIssues: issues.map((issue) => ({
        ...issue,
        valid: true,
        fixed: true,
      })),
      archivedIssues: [],
    } as unknown as IssuePainTracking;
    const onRerun = jest.fn();
    render(
      <PainIssueTable issues={issues} tracking={tracking} onRerun={onRerun} />
    );

    const header = screen.getByRole('row', { name: /责任人/ });
    fireEvent.click(within(header).getByRole('checkbox'));
    const rerun = screen.getByRole('button', { name: /批量发起复测/ });
    expect(rerun).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(
      /2,001.*单次最多 2,000/
    );
    expect(onRerun).not.toHaveBeenCalled();

    const checkbox = within(
      screen.getByRole('row', { name: /#1\b/ })
    ).getByRole('checkbox');
    expect(checkbox).toBeChecked();
    fireEvent.click(checkbox);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /批量发起复测/ })).toBeEnabled();
  });

  it.each([
    { reviewStatus: 'pending', status: IssuePainTrackingStatus.PENDING },
    { reviewStatus: 'approved', status: IssuePainTrackingStatus.INVALID },
  ])(
    'confirms withdrawal of a $reviewStatus decision',
    async ({ reviewStatus, status }) => {
      const tracking = {
        trackingKey: 'repo#I3#metric',
        status,
        trackingType: 'fix',
        archivedIssues: [],
        activeIssues: [
          {
            number: '609',
            valid: reviewStatus === 'approved' ? false : null,
            fixed: false,
            invalid_review: {
              id: 'review-1',
              status: reviewStatus,
              reason: '误判',
            },
          },
        ],
      } as unknown as IssuePainTracking;
      const onTrackingAction = jest.fn().mockResolvedValue(tracking);
      render(
        <PainIssueTable
          issues={[{ number: '609', score: 20, metric_code: '' }]}
          tracking={tracking}
          onTrackingAction={onTrackingAction}
        />
      );
      fireEvent.click(screen.getByRole('button', { name: '撤销非有效判定' }));
      const dialog = await screen.findByRole('dialog', {
        name: '撤销非有效判定',
      });
      expect(onTrackingAction).not.toHaveBeenCalled();
      fireEvent.change(within(dialog).getByPlaceholderText('请输入提交人'), {
        target: { value: '测试人员' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: '确认撤销' }));
      expect(onTrackingAction).toHaveBeenCalledWith({
        trackingKey: tracking.trackingKey,
        type: 'withdraw_invalid_decision',
        issueNumber: '609',
        reviewId: 'review-1',
        operator: '测试人员',
      });
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: '撤销非有效判定' })
        ).not.toBeInTheDocument()
      );
    }
  );

  it('locks only the pending-review row while a fixed valid Issue can retest', () => {
    const tracking = {
      trackingKey: 'repo#I3#metric',
      status: IssuePainTrackingStatus.PENDING,
      trackingType: 'fix',
      history: [],
      archivedIssues: [],
      activeIssues: [
        {
          number: '609',
          valid: null,
          fixed: false,
          invalid_review: { status: 'pending', reason: '非项目问题' },
        },
        { number: '610', valid: true, fixed: true, retest_status: 'pending' },
      ],
    } as unknown as IssuePainTracking;
    render(
      <PainIssueTable
        issues={[
          { number: '609', score: 20, metric_code: '' },
          { number: '610', score: 60, metric_code: '' },
        ]}
        tracking={tracking}
        operationsOnly
        onTrackingAction={jest.fn()}
        onRerun={jest.fn()}
      />
    );
    const pendingRow = screen.getByRole('row', { name: /#609\b/ });
    expect(
      within(pendingRow).getByText('非有效判定待审核')
    ).toBeInTheDocument();
    expect(within(pendingRow).getByRole('checkbox')).toBeDisabled();
    expect(
      within(pendingRow).queryByRole('button', { name: '判定为非有效问题' })
    ).not.toBeInTheDocument();
    const validRow = screen.getByRole('row', { name: /#610\b/ });
    expect(
      within(validRow).getByRole('button', { name: /发起复测/ })
    ).toBeEnabled();
    expect(within(validRow).getByRole('checkbox')).toBeEnabled();
  });
});

describe('PainIssueTable evidence actors', () => {
  it.each([
    { actor: 'maintainer', expected: 'maintainer' },
    { actor: { login: 'octocat', id: 1 }, expected: 'octocat' },
    { actor: { name: 'Maintainer' }, expected: 'Maintainer' },
    { actor: null, expected: '' },
    { actor: {}, expected: '' },
  ])('renders actor $actor safely', ({ actor, expected }) => {
    render(
      <PainIssueTable
        issues={[
          {
            number: '203',
            score: 40,
            metric_code: '',
            evidence: [
              {
                type: 'comment',
                actor,
                text: 'Evidence text',
                url: '',
                time: '',
              },
            ],
          },
        ]}
        pagination={false}
      />
    );
    expect(screen.getByText('Evidence text')).toBeInTheDocument();
    if (expected) expect(screen.getByText(`${expected}：`)).toBeInTheDocument();
    expect(screen.queryByText(/\[object Object\]/)).not.toBeInTheDocument();
  });
});
