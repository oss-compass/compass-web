import React, { act, useState } from 'react';
import toast from 'react-hot-toast';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import RunReviewTable, { usePainRunReviews } from './RunReviewTable';
import { CiRuleReviewProvider } from '../RuleReviews';
import {
  fetchRunRuleReviews,
  savePainRunReview,
  savePainRunReviews,
  RunReviewError,
  type CiRunRuleReview,
} from '../../ruleReviews';
import type { CiProblem } from '../../types';
import { trackingProblemKey } from './model';

jest.mock('../../ruleReviews', () => ({
  ...jest.requireActual('../../ruleReviews'),
  fetchRunRuleReviews: jest.fn(),
  savePainRunReview: jest.fn(),
  savePainRunReviews: jest.fn(),
}));
jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));
const fetchRows = fetchRunRuleReviews as jest.MockedFunction<
  typeof fetchRunRuleReviews
>;
const save = savePainRunReview as jest.MockedFunction<typeof savePainRunReview>;
const saveBatch = savePainRunReviews as jest.MockedFunction<
  typeof savePainRunReviews
>;
const scope = { org: 'cann', repo: 'repo', workflow: 'wf', day: '2026-11-01' };
const problem: CiProblem = {
  pri: 'P1',
  dim: '稳定性',
  dimkey: 'stability',
  kb: 'compile',
  cls: '代码失败',
  mech: '编译',
  owner: '代码',
  title: '编译失败',
  stages: {},
  root: { status: 'pending' },
  impact: { runs: 2, prs: 1, streak_days: 1, window_total: 2 },
  runs: [1, 2].map((n) => ({
    id: `run${n}`,
    n,
    pr: '1',
    t: '12:00',
    stage: 'Compile',
    job: 'build',
    msg: `error ${n}`,
  })),
};
const rows: CiRunRuleReview[] = problem.runs.map((run, index) => ({
  instance_id: String(index + 1).repeat(64),
  problem_key: trackingProblemKey(problem),
  title: problem.title,
  dim: problem.dim,
  kb: problem.kb,
  run,
  rule_id: 'code/compile/1',
  rule_status: 'matched',
  rule: {
    rule_id: 'code/compile/1',
    version: 'v55',
    pattern: 'compile error',
    desc: '编译判据说明',
  },
  status: 'pending',
  decision: null,
  history: [],
  evidence: { sig: 'compile error' },
  revision: 0,
  evidence_revision: 'a'.repeat(64),
}));

function Harness({ inputProblem = problem }: { inputProblem?: CiProblem }) {
  const [operator, setOperator] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const reviewState = usePainRunReviews(inputProblem);
  return (
    <>
      <label>
        提交人
        <input
          aria-label="提交人"
          value={operator}
          onChange={(event) => setOperator(event.target.value)}
        />
        <span>{error}</span>
      </label>
      <RunReviewTable
        problem={inputProblem}
        reviewState={reviewState}
        scope={scope}
        operator={operator}
        busy={busy}
        onBusy={setBusy}
        onOperatorInvalid={setError}
        rememberOperator={(value) => value.trim()}
      />
    </>
  );
}
function page(inputProblem = problem) {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0, cacheTime: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <CiRuleReviewProvider repo="repo" day={scope.day}>
        <Harness inputProblem={inputProblem} />
      </CiRuleReviewProvider>
    </QueryClientProvider>
  );
}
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
  const getComputedStyle = window.getComputedStyle;
  window.getComputedStyle = (element) => getComputedStyle(element);
});
beforeEach(() => {
  jest.clearAllMocks();
  fetchRows.mockResolvedValue({ items: rows });
  save.mockResolvedValue({
    data: { instance_id: rows[0].instance_id },
    tracking: null,
  });
  saveBatch.mockImplementation(async (payload) => ({
    items: payload.items.map((item) => ({
      instance_id: item.instance_id,
      ok: true,
    })),
    succeeded_count: payload.items.length,
    failed_count: 0,
    tracking: null,
  }));
});

test('keeps selection across pages and submits only the two selected runs', async () => {
  const manyRuns = Array.from({ length: 12 }, (_, index) => ({
    ...problem.runs[0],
    id: `run${index + 1}`,
    n: index + 1,
  }));
  const manyReviews = manyRuns.map((run, index) => ({
    ...rows[0],
    run,
    instance_id: (index + 1).toString(16).padStart(64, '0'),
  }));
  fetchRows.mockResolvedValue({ items: manyReviews });
  page({ ...problem, runs: manyRuns });
  await screen.findAllByText('编译判据说明');
  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: '张三' },
  });
  fireEvent.click(screen.getByRole('checkbox', { name: '选择执行记录 #1' }));
  fireEvent.click(screen.getByTitle('Next Page'));
  fireEvent.click(
    await screen.findByRole('checkbox', { name: '选择执行记录 #11' })
  );
  expect(screen.getByRole('status', { name: '批量选择' })).toHaveTextContent(
    '已选 2 条'
  );
  fireEvent.click(screen.getByRole('button', { name: '批量标记正确' }));
  fireEvent.click(await screen.findByRole('button', { name: '确认提交 2 条' }));
  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith('已保存 2/2 条')
  );
  expect(screen.queryByText('已保存 2/2 条')).not.toBeInTheDocument();
  expect(saveBatch).toHaveBeenCalledTimes(1);
  expect(
    saveBatch.mock.calls[0][0].items.map((item) => item.instance_id)
  ).toEqual([manyReviews[0].instance_id, manyReviews[10].instance_id]);
  expect(saveBatch.mock.calls[0][0].operator).toBe('张三');
});

test('batch non-effective decisions require a reason and preserve failed selections', async () => {
  page();
  await screen.findAllByText('编译判据说明');
  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: '张三' },
  });
  fireEvent.click(screen.getByRole('button', { name: '选择全部待审核（2）' }));
  fireEvent.click(screen.getByRole('button', { name: '批量标记有误' }));
  const confirm = await screen.findByRole('button', { name: '确认提交 2 条' });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText('批量审核原因'), {
    target: { value: '预期环境行为' },
  });
  saveBatch.mockResolvedValueOnce({
    items: [
      { instance_id: rows[0].instance_id, ok: true },
      { instance_id: rows[1].instance_id, ok: false, error: '记录已更新' },
    ],
    succeeded_count: 1,
    failed_count: 1,
    tracking: null,
  });
  fireEvent.click(confirm);
  await screen.findByText('已保存 1/2 条，请查看失败明细');
  expect(screen.getByRole('status', { name: '批量选择' })).toHaveTextContent(
    '已选 1 条'
  );
  expect(
    screen.getByRole('checkbox', { name: '选择执行记录 #2' })
  ).toBeChecked();
  expect(saveBatch).toHaveBeenCalledWith(
    expect.objectContaining({ action: 'incorrect', reason: '预期环境行为' })
  );
  expect(saveBatch).toHaveBeenCalledTimes(1);
});

test('reviews a single run in the pain table using the shared submitter', async () => {
  page();
  await screen.findAllByText('编译判据说明');
  expect(
    screen.getByRole('columnheader', { name: '判据' })
  ).toBeInTheDocument();
  expect(
    screen.getByRole('columnheader', { name: '判据审核' })
  ).toHaveTextContent(/^判据审核$/);
  fireEvent.click(
    screen.getByRole('button', { name: '执行记录 #1：判据正确' })
  );
  expect(save).not.toHaveBeenCalled();
  expect(screen.getByText('请填写提交人')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: '张三' },
  });
  fetchRows.mockResolvedValue({
    items: [{ ...rows[0], status: 'confirmed', revision: 1 }, rows[1]],
  });
  fireEvent.click(
    screen.getByRole('button', { name: '执行记录 #1：判据正确' })
  );
  await waitFor(() =>
    expect(
      screen.getByRole('progressbar', { name: '判据审核完成进度' })
    ).toHaveAttribute('aria-valuenow', '50')
  );
  expect(save).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      ...scope,
      problemKey: trackingProblemKey(problem),
      instance_id: rows[0].instance_id,
      action: 'confirmed',
      operator: '张三',
      revision: 0,
    })
  );
  const otherRun = screen
    .getAllByRole('row')
    .find((row) =>
      within(row).queryByRole('button', { name: '执行记录 #2：判据正确' })
    );
  if (!otherRun) throw new Error('Missing second run');
  expect(within(otherRun).getByText('待确认')).toBeInTheDocument();
  expect(
    screen.queryByRole('link', { name: '进入审核' })
  ).not.toBeInTheDocument();
});

test('keeps records reviewable when optional display fields are null', async () => {
  const run = {
    id: 'run1',
    n: null,
    pr: null,
    t: null,
    stage: null,
    job: null,
    msg: null,
  };
  fetchRows.mockResolvedValue({ items: [{ ...rows[0], run }] });
  page({ ...problem, runs: [run] });
  await screen.findByText('编译判据说明');
  expect(
    screen.getByRole('button', { name: '执行记录 run1：判据正确' })
  ).toBeEnabled();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});

test('keeps old execution records visible when no review data is available', async () => {
  fetchRows.mockResolvedValue({ items: [] });
  page();
  const records = screen.getByRole('region', { name: '执行记录' });
  expect(
    await within(records).findByText(/条执行记录的审核数据缺失/)
  ).toBeVisible();
  expect(within(records).getByText('error 1')).toBeVisible();
  expect(within(records).getByText('0/2')).toBeVisible();
  expect(
    within(records).getByRole('button', { name: '执行记录 #1：判据正确' })
  ).toBeDisabled();
});

test('non-effective decisions require a reason in the confirmation modal and refresh the review list', async () => {
  page();
  await screen.findAllByText('编译判据说明');
  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: '张三' },
  });
  fireEvent.click(
    screen.getByRole('button', { name: '执行记录 #2：判据有误' })
  );
  expect(screen.getByRole('button', { name: '提交审核' })).toBeDisabled();
  expect(
    screen.queryByRole('region', { name: '执行记录 #2 审核记录' })
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('执行记录 #2 原因'), {
    target: { value: '预期环境行为' },
  });
  fireEvent.click(screen.getByRole('button', { name: '提交审核' }));
  await waitFor(() => expect(fetchRows).toHaveBeenCalledTimes(2));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      instance_id: rows[1].instance_id,
      action: 'incorrect',
      reason: '预期环境行为',
    })
  );
});

test('stale reviews show the conflict and refresh without silently resubmitting', async () => {
  page();
  await screen.findAllByText('编译判据说明');
  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: '张三' },
  });
  save.mockRejectedValueOnce(new RunReviewError('记录已更新，请刷新', 409));
  fireEvent.click(
    screen.getByRole('button', { name: '执行记录 #1：判据正确' })
  );
  await screen.findByText('记录已更新，请刷新');
  expect(save).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(fetchRows).toHaveBeenCalledTimes(2));
});

test('rule details open outside the table without adding expanded rows', async () => {
  page();
  await screen.findAllByText('编译判据说明');
  const table = screen.getByRole('table');
  const rowCount = within(table).getAllByRole('row').length;
  fireEvent.click(
    screen.getAllByRole('button', { name: '查看判据 code/compile/1' })[0]
  );
  await screen.findByText('匹配表达式');
  expect(within(table).queryByText('匹配表达式')).not.toBeInTheDocument();
  expect(within(table).getAllByRole('row')).toHaveLength(rowCount);
});

test('more-action menus expose review history and pending selection without evidence decisions', async () => {
  page();
  await screen.findAllByText('编译判据说明');
  fireEvent.click(screen.getByLabelText('执行记录 #1 更多操作'));
  await screen.findByRole('menuitem', { name: '查看审核记录' });
  expect(
    screen.queryByRole('menuitem', { name: '标记证据不足' })
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: '选择全部待审核（2）' })
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('menuitem', { name: '批量标记证据不足' })
  ).not.toBeInTheDocument();
});

test('shows loading for the submitting run, blocks repeated clicks and recovers after failure', async () => {
  let rejectRequest: (error: Error) => void = () => {};
  save.mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        rejectRequest = reject;
      })
  );
  page();
  await screen.findAllByText('编译判据说明');
  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: '张三' },
  });
  const button = screen.getByLabelText('执行记录 #1：判据正确');
  const otherButton = screen.getByLabelText('执行记录 #2：判据正确');
  fireEvent.click(button);
  expect(button).toHaveAttribute('aria-busy', 'true');
  expect(button).toBeDisabled();
  expect(otherButton).toBeDisabled();
  fireEvent.click(button);
  expect(save).toHaveBeenCalledTimes(1);
  await act(async () => rejectRequest(new Error('保存失败')));
  await waitFor(() => {
    expect(button).not.toBeDisabled();
  });
  expect(button).toHaveAttribute('aria-busy', 'false');
  expect(screen.getByText('保存失败')).toBeInTheDocument();
});

test('keeps review history collapsed until requested and shows newest records in a table', async () => {
  fetchRows.mockResolvedValue({
    items: [
      {
        ...rows[0],
        history: [
          {
            action: 'confirmed',
            reviewed_by: '审核人甲',
            reviewed_at: '2026-11-12T10:00:00+08:00',
            reason: '',
            original_rule: rows[0].rule,
            corrected_rule: null,
          },
          {
            action: 'incorrect',
            reviewed_by: '审核人乙',
            reviewed_at: '2026-11-13T10:00:00+08:00',
            reason: '需要修正匹配范围',
            original_rule: rows[0].rule,
            corrected_rule: null,
          },
        ],
      },
      rows[1],
    ],
  });
  page();
  await screen.findAllByText('编译判据说明');
  expect(
    screen.queryByRole('region', { name: '执行记录 #1 审核记录' })
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '执行记录 #1 更多操作' }));
  fireEvent.click(
    await screen.findByRole('menuitem', { name: '查看审核记录' })
  );
  const history = screen.getByRole('region', { name: '执行记录 #1 审核记录' });
  const table = within(history).getByRole('table');
  expect(
    within(table).getByRole('columnheader', { name: '审核人' })
  ).toBeInTheDocument();
  expect(
    within(table).getByRole('columnheader', { name: '原因' })
  ).toBeInTheDocument();
  const entries = within(table)
    .getAllByRole('row')
    .filter((row) => within(row).queryByRole('cell', { name: /审核人[甲乙]/ }));
  expect(entries).toHaveLength(2);
  expect(
    within(entries[0]).getByRole('cell', { name: '审核人乙' })
  ).toBeInTheDocument();
  expect(
    within(entries[0]).getByRole('cell', { name: '需要修正匹配范围' })
  ).toBeInTheDocument();
  fireEvent.click(
    within(history).getByRole('button', { name: '收起执行记录 #1 审核记录' })
  );
  expect(
    screen.queryByRole('region', { name: '执行记录 #1 审核记录' })
  ).not.toBeInTheDocument();
});
