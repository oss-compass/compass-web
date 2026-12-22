import React from 'react';
import toast from 'react-hot-toast';
import {
  act,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  CiPainTrackingButton,
  CiPainTrackingProvider,
  CiReadOnlyPainList,
  findStepTime,
  useCiPainListNavigation,
} from './index';
import { fetchTrackings, saveTracking, TrackingApiError } from './api';
import { trackingProblemKey } from './model';
import type { TrackingRecord } from './model';
import type { CiProblem } from '../../types';
import { fetchRunRuleReviews, savePainRunReview } from '../../ruleReviews';
import { CiRuleReviewProvider } from '../RuleReviews';
import CiReport from '../CiReport';
import { formatTrackingTime } from '../../../IssueContribution/components/PainTrackingModal/utils';

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: string }) => children,
}));

jest.mock('./api', () => ({
  fetchTrackings: jest.fn(),
  saveTracking: jest.fn(),
  TrackingApiError: class extends Error {
    constructor(message: string, public status: number) {
      super(message);
    }
  },
}));
jest.mock('../../ruleReviews', () => ({
  ...jest.requireActual('../../ruleReviews'),
  fetchRunRuleReviews: jest.fn(),
  savePainRunReview: jest.fn(),
}));
jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.setTimeout(120000);
configure({ asyncUtilTimeout: 10000 });

const scope = {
  org: 'cann',
  repo: 'runtime',
  workflow: 'runtime_action',
  day: '2026-09-15',
};
const problem: CiProblem = {
  kb: '执行失败',
  title: '同一步骤多次失败',
  dimkey: 'stability',
  dim: '稳定性',
  pri: 'P0',
  cls: '待定',
  mech: '执行失败',
  owner: '待确认',
  stages: { Compile: 2 },
  impact: { runs: 2, prs: 1, streak_days: 1, window_total: 2 },
  runs: [],
  root: { status: 'pending' },
};
const runProblem: CiProblem = {
  ...problem,
  runs: [
    {
      n: 1,
      id: '101',
      pr: '1',
      t: '',
      stage: 'Compile',
      job: 'build',
      msg: '执行失败',
    },
  ],
};
const confirmed: TrackingRecord = {
  problemKey: trackingProblemKey(problem),
  status: 'confirmed',
  revision: 1,
  updatedAt: '2026-09-15T10:00:00Z',
  history: [
    {
      action: 'confirm',
      from: 'pending',
      to: 'confirmed',
      operator: '张三',
      reason: '',
      at: '2026-09-15T10:00:00Z',
    },
  ],
};
const mockedFetch = fetchTrackings as jest.Mock;
const mockedSave = saveTracking as jest.Mock;

const page = (day = scope.day, problems = [problem]) => (
  <CiPainTrackingProvider
    key={day}
    scope={{ ...scope, day }}
    repo="runtime"
    problems={problems}
  >
    <CiPainTrackingButton problem={problems[0]} />
  </CiPainTrackingProvider>
);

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
  // antd 测量滚动条会传入伪元素，jsdom 只支持普通元素样式。
  const getComputedStyle = window.getComputedStyle;
  window.getComputedStyle = (element) => getComputedStyle(element);
});

beforeEach(() => {
  jest.clearAllMocks();
  mockedSave.mockReset();
  localStorage.clear();
  mockedFetch.mockResolvedValue({ items: [] });
});

it('previews two recommendations in the advice column and lists all on hover', async () => {
  render(
    page(scope.day, [
      {
        ...problem,
        recommendations: [
          { action: '检查执行环境' },
          { action: '更新访问权限' },
          { action: '重新运行检查' },
        ],
      },
      { ...problem, kb: 'infra.other', title: '另一个痛点' },
    ])
  );
  const problemRow = await screen.findByRole('row', {
    name: /同一步骤多次失败 执行失败/,
  });
  expect(screen.getByRole('columnheader', { name: '建议' })).toBeVisible();
  expect(
    within(problemRow).getByRole('cell', { name: '同一步骤多次失败 执行失败' })
  ).not.toHaveTextContent('检查执行环境');
  const adviceCell = within(problemRow).getByRole('cell', {
    name: '1. 检查执行环境 2. 更新访问权限',
  });
  expect(adviceCell).not.toHaveTextContent('重新运行检查');
  fireEvent.mouseEnter(within(adviceCell).getByText('检查执行环境'));
  const tooltip = await screen.findByRole('tooltip');
  const list = within(tooltip).getByRole('list');
  expect(list).toHaveClass('list-decimal');
  expect(
    within(list)
      .getAllByRole('listitem')
      .map((item) => item.textContent)
  ).toEqual(['检查执行环境', '更新访问权限', '重新运行检查']);
});

const openModal = async () => {
  await act(async () => {
    await Promise.resolve();
  });
  await waitFor(() =>
    expect(
      screen.getAllByRole('button', {
        name: /待确认|待修复|进行中|状态加载失败/,
      })[0]
    ).toBeEnabled()
  );
  fireEvent.click(
    screen.getAllByRole('button', {
      name: /待确认|待修复|进行中|状态加载失败/,
    })[0]
  );
};
it('shows the report root cause, verified evidence and recommendations in the pain management dialog', async () => {
  const reportProblem: CiProblem = {
    ...problem,
    root: {
      ...problem.root,
      cause: '构建镜像缺少编译依赖。',
      guess: '镜像更新时可能漏装依赖。',
      evidence: [
        '历史证据文本',
        { step: '编译', line: 42, text: '缺少构建依赖' },
      ],
    },
    recommendations: [
      { action: '在构建镜像中补齐依赖。', executor: 'CI 维护者' },
      { action: '增加依赖预检。' },
    ],
  };
  render(page(scope.day, [reportProblem]));
  await openModal();

  const modal = within(await screen.findByRole('dialog', { name: '痛点管理' }));
  const information = within(modal.getByRole('region', { name: '痛点信息' }));
  expect(information.getByText(reportProblem.title)).toBeInTheDocument();
  expect(information.queryByText(reportProblem.kb)).not.toBeInTheDocument();
  expect(
    information.queryByText(
      `${scope.org} / ${scope.repo} · ${scope.day} · ${scope.workflow}`
    )
  ).not.toBeInTheDocument();
  expect(information.getByText('痛点详情')).toBeInTheDocument();
  expect(
    information
      .getAllByRole('heading', { level: 5 })
      .map((heading) => heading.textContent)
  ).toEqual(['根因分析', '已核证据', '建议']);
  const rootCause = information.getByRole('region', { name: '根因分析' });
  expect(rootCause).toHaveTextContent('构建镜像缺少编译依赖。');
  expect(rootCause).toHaveTextContent('推测(未核)：镜像更新时可能漏装依赖。');
  const evidence = within(
    information.getByRole('region', { name: '已核证据' })
  );
  expect(evidence.getByText('历史证据文本')).toBeInTheDocument();
  expect(evidence.getByText('编译 · L42：')).toBeInTheDocument();
  expect(evidence.getByText('缺少构建依赖')).toBeInTheDocument();
  const advice = within(information.getByRole('region', { name: '建议' }));
  expect(advice.getAllByRole('listitem')).toHaveLength(2);
  expect(advice.getByText('在构建镜像中补齐依赖。')).toBeInTheDocument();
  expect(advice.getByText('执行方：CI 维护者')).toBeInTheDocument();
  expect(advice.getByText('增加依赖预检。')).toBeInTheDocument();
});

it('changes the responsible party before the rule reviews are complete', async () => {
  const original = { ...runProblem, responsible_party: '业务团队' };
  mockedSave.mockResolvedValueOnce({
    data: {
      problemKey: trackingProblemKey(original),
      status: 'pending',
      responsibleParty: '基础设施团队',
      revision: 1,
      updatedAt: '2026-09-15T10:00:00Z',
      history: [],
    },
  });
  render(page(scope.day, [original]));
  await openModal();

  const dialog = within(screen.getByRole('dialog', { name: '痛点管理' }));
  const responsibility = within(dialog.getByRole('group', { name: '责任方' }));
  expect(responsibility.getByText('业务团队')).toBeInTheDocument();
  const editParty = responsibility.getByRole('button', {
    name: '更改责任方，当前为业务团队',
  });
  fireEvent.click(editParty);
  const choices = within(
    await screen.findByRole('radiogroup', { name: '新责任方' })
  );
  expect(choices.getAllByRole('radio')).toHaveLength(4);
  expect(choices.getByRole('radio', { name: '开发者' })).toBeInTheDocument();
  expect(choices.getByRole('radio', { name: '业务团队' })).toBeChecked();
  fireEvent.click(choices.getByRole('radio', { name: '平台' }));
  expect(mockedSave).not.toHaveBeenCalled();
  expect(dialog.getByRole('textbox', { name: '提交人' })).toHaveFocus();
  await waitFor(() =>
    expect(editParty).toHaveAttribute('aria-expanded', 'false')
  );

  fireEvent.change(dialog.getByRole('textbox', { name: '提交人' }), {
    target: { value: '张三' },
  });
  fireEvent.click(editParty);
  fireEvent.click(await screen.findByRole('radio', { name: '基础设施团队' }));
  expect(await responsibility.findByText('基础设施团队')).toBeInTheDocument();
  await waitFor(() =>
    expect(editParty).toHaveAttribute('aria-expanded', 'false')
  );
  expect(mockedSave).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'change_responsible_party',
      responsibleParty: '基础设施团队',
      operator: '张三',
      revision: 0,
    })
  );
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
  expect(
    await screen.findByRole('cell', { name: '基础设施团队' })
  ).toBeInTheDocument();
});

it('allows an explicit conclusion with optional run reviews collapsed or partially complete', async () => {
  const commonProblem = {
    ...runProblem,
    is_common_issue: true,
    runs: [runProblem.runs[0], { ...runProblem.runs[0], id: 'run2', n: 2 }],
  };
  const items = commonProblem.runs.map((run) => ({
    instance_id: String(run.n).repeat(64),
    problem_key: trackingProblemKey(commonProblem),
    title: commonProblem.title,
    dim: commonProblem.dim,
    kb: commonProblem.kb,
    run,
    rule_id: 'compile',
    rule_status: 'matched' as const,
    rule: { rule_id: 'compile', version: 'v1' },
    status: 'pending' as const,
    decision: null,
    history: [],
    evidence: {},
    revision: 0,
    evidence_revision: 'a'.repeat(64),
  }));
  const reviews = jest.mocked(fetchRunRuleReviews);
  reviews.mockResolvedValue({ items });
  const reviewRun = jest.mocked(savePainRunReview);
  reviewRun.mockResolvedValue({
    data: { instance_id: items[0].instance_id },
    tracking: null,
  });
  mockedSave.mockResolvedValueOnce({
    data: { ...confirmed, manualDecision: true },
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { cacheTime: 0 } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <CiRuleReviewProvider repo={scope.repo} day={scope.day}>
        {page(scope.day, [commonProblem])}
      </CiRuleReviewProvider>
    </QueryClientProvider>
  );
  await openModal();

  const dialog = within(screen.getByRole('dialog', { name: '痛点管理' }));
  const section = dialog.getByRole('region', { name: '问题审核' });
  const form = within(section).getByRole('form', { name: '问题审核表单' });
  const operator = within(form).getByRole('textbox', { name: '提交人' });
  const toggle = within(form).getByRole('button', { name: /判据审核\s*可选/ });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(within(form).queryByText('判据待审核')).not.toBeInTheDocument();
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const validity = within(form).getByRole('radiogroup', {
    name: '是否为有效问题',
  });
  const yes = within(validity).getByRole('radio', { name: '是' });
  const submit = within(form).getByRole('button', { name: '提交' });
  const approveFirst = within(form).getByRole('button', {
    name: '执行记录 #1：判据正确',
  });
  await within(form).findByText('判据待审核');
  expect(operator).toBeRequired();
  expect(validity).toBeRequired();
  expect(approveFirst).toBeDisabled();
  expect(yes).toBeDisabled();
  expect(submit).toBeDisabled();

  fireEvent.change(operator, { target: { value: '张三' } });
  expect(approveFirst).toBeEnabled();
  expect(yes).toBeEnabled();
  reviews.mockResolvedValueOnce({
    items: [{ ...items[0], status: 'confirmed' }, items[1]],
  });
  fireEvent.click(approveFirst);
  await within(form).findByText('1/2');
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(yes).toBeEnabled();
  expect(validity).not.toHaveAccessibleDescription();
  expect(yes).not.toBeChecked();
  expect(submit).toBeDisabled();
  expect(mockedSave).not.toHaveBeenCalled();
  expect(
    dialog.queryByRole('button', { name: '完成修复' })
  ).not.toBeInTheDocument();

  fireEvent.click(yes);
  fireEvent.click(submit);
  expect(await dialog.findByText('调整问题判定')).toBeInTheDocument();
  expect(mockedSave).toHaveBeenCalledWith(
    expect.objectContaining({
      ...scope,
      problemKey: trackingProblemKey(commonProblem),
      type: 'confirm',
      operator: '张三',
    })
  );
  expect(reviewRun).toHaveBeenCalledTimes(1);
});

it('requires evidence for an overall negative decision and allows restoring validity for a common issue', async () => {
  const invalid: TrackingRecord = {
    ...confirmed,
    status: 'invalid',
    manualDecision: true,
    history: [],
  };
  mockedSave.mockResolvedValueOnce({ data: invalid }).mockResolvedValueOnce({
    data: { ...confirmed, manualDecision: true, revision: 2 },
  });
  render(
    page(scope.day, [
      { ...problem, is_common_issue: true, common_issue_type: '环境一致性' },
    ])
  );
  await openModal();

  expect(
    screen.queryByRole('region', { name: '共性问题判断' })
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: '张三' },
  });
  const no = screen.getByRole('radio', { name: '否' });
  fireEvent.click(no);
  expect(no).toBeChecked();
  const evidence = screen.getByLabelText('无效问题判断依据');
  expect(evidence).toBeRequired();
  expect(mockedSave).not.toHaveBeenCalled();
  const submit = screen.getByRole('button', { name: '提交' });
  fireEvent.change(evidence, { target: { value: '   ' } });
  fireEvent.click(submit);
  expect(await screen.findByText('请填写判断依据')).toBeInTheDocument();
  expect(mockedSave).not.toHaveBeenCalled();
  fireEvent.change(evidence, { target: { value: '重复告警' } });
  fireEvent.click(submit);
  fireEvent.click(await screen.findByRole('button', { name: '调整问题判定' }));
  fireEvent.click(screen.getByRole('checkbox', { name: '是' }));
  const restore = screen.getByRole('button', { name: '保存判定' });
  expect(mockedSave).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'mark_invalid', reason: '重复告警' })
  );

  fireEvent.click(restore);
  expect(
    await within(screen.getByRole('dialog')).findByText('进行中（观测中）')
  ).toBeInTheDocument();
  expect(mockedSave).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: 'restore_valid', revision: 1 })
  );
});

it('shows only the operation timestamp in the history time column', async () => {
  const entry = { ...confirmed.history[0], week_start: '2026-09-14' };
  mockedFetch.mockResolvedValueOnce({
    items: [{ ...confirmed, history: [entry] }],
  });
  render(page());
  await openModal();
  const dialog = within(screen.getByRole('dialog', { name: '痛点管理' }));
  fireEvent.click(await dialog.findByRole('button', { name: /操作记录/ }));
  expect(
    dialog.getByRole('columnheader', { name: '操作时间' })
  ).toBeInTheDocument();
  expect(
    dialog.getByRole('cell', { name: formatTrackingTime(entry.at) })
  ).toBeInTheDocument();
  expect(dialog.queryByText(/生效周/)).not.toBeInTheDocument();
});

it('enters automatic observation only after submitting a repair PR and displays the refreshed repair result', async () => {
  const observation = {
    daysRequired: 7,
    cleanDays: 0,
    lastSeenDay: scope.day,
    fixedOn: null,
  };
  const waiting: TrackingRecord = {
    ...confirmed,
    status: 'pending_fix',
    history: [{ ...confirmed.history[0], to: 'pending_fix' }],
  };
  mockedSave.mockResolvedValueOnce({ data: waiting }).mockResolvedValueOnce({
    data: { ...confirmed, revision: 2, observation },
  });
  render(page());
  await openModal();
  expect(screen.getByRole('region', { name: '根因分析' })).toHaveTextContent(
    '未提供根因分析。'
  );
  expect(screen.getByRole('region', { name: '已核证据' })).toHaveTextContent(
    '未提供已核证据。'
  );
  expect(screen.getByRole('region', { name: '建议' })).toHaveTextContent(
    '未提供建议。'
  );
  expect(
    screen.queryByRole('button', { name: '重跑（暂未开放）' })
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: '完成修复' })
  ).not.toBeInTheDocument();
  expect(screen.getByText('是否为有效问题')).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: '是' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: '否' })).not.toBeChecked();
  const submit = screen.getByRole('button', { name: '提交' });
  expect(submit).toBeDisabled();
  expect(screen.getByText('请先填写提交人。')).toBeInTheDocument();
  expect(mockedSave).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('无效问题判断依据')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: '张三' },
  });
  fireEvent.click(screen.getByRole('radio', { name: '是' }));
  fireEvent.click(submit);
  const url = await screen.findByLabelText('修复 PR 链接');
  expect(screen.queryByText(/观测进度/)).not.toBeInTheDocument();
  const submitPr = screen.getByRole('button', { name: '提交修复 PR' });
  fireEvent.change(url, { target: { value: 'https://gitcode.com/org/repo' } });
  fireEvent.click(submitPr);
  expect(
    await screen.findByText('请输入有效的修复 PR 链接')
  ).toBeInTheDocument();
  expect(mockedSave).toHaveBeenCalledTimes(1);
  const fixPrUrl = 'https://gitcode.com/org/repo/pull/123';
  fireEvent.change(url, { target: { value: fixPrUrl } });
  fireEvent.click(submitPr);
  await waitFor(() =>
    expect(mockedSave).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'submit_pr', fixPrUrl, revision: 1 })
    )
  );
  expect(await screen.findByText('观测进度 0/7 天')).toBeInTheDocument();
  expect(mockedSave).toHaveBeenCalledWith(
    expect.objectContaining({
      ...scope,
      type: 'confirm',
      revision: 0,
      operator: '张三',
      reason: '',
    })
  );
  expect(toast.success).toHaveBeenCalledWith(
    '已确认有效问题，当前状态为「待修复」'
  );
  expect(
    within(screen.getByRole('dialog')).getByText('进行中（观测中）')
  ).toBeInTheDocument();
  expect(screen.getByLabelText('待确认时间')).toHaveTextContent(
    formatTrackingTime(confirmed.history[0].at)
  );
  const review = within(screen.getByRole('region', { name: '问题审核' }));
  expect(review.getByText('已完成')).toBeInTheDocument();
  const conclusion = within(
    review.getByRole('group', { name: '是否为有效问题' })
  );
  const savedYes = conclusion.getByRole('checkbox', { name: '是' });
  const savedNo = conclusion.getByRole('checkbox', { name: '否' });
  expect(savedYes).toBeChecked();
  expect(savedYes).toBeDisabled();
  expect(savedNo).not.toBeChecked();
  expect(savedNo).toBeDisabled();

  fireEvent.click(review.getByRole('button', { name: '调整问题判定' }));
  expect(savedNo).toBeEnabled();
  fireEvent.click(savedNo);
  expect(savedNo).toBeChecked();
  expect(savedYes).not.toBeChecked();
  expect(review.getByLabelText('无效问题判断依据')).toBeRequired();
  expect(review.getByRole('button', { name: '保存判定' })).toBeDisabled();
  fireEvent.click(review.getByRole('button', { name: '取消调整' }));
  expect(savedYes).toBeChecked();
  expect(savedNo).toBeDisabled();
  expect(
    screen.queryByRole('button', { name: '完成修复' })
  ).not.toBeInTheDocument();
  mockedFetch.mockResolvedValueOnce({
    items: [
      {
        ...confirmed,
        status: 'fixed',
        observation: { ...observation, cleanDays: 7, fixedOn: '2026-09-22' },
      },
    ],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.click(screen.getByRole('button', { name: '刷新状态' }));
  await waitFor(() =>
    expect(screen.getAllByRole('button', { name: '已修复' })[0]).toBeEnabled()
  );
  fireEvent.click(screen.getAllByRole('button', { name: '已修复' })[0]);
  expect(screen.getByText('已达到修复条件')).toBeInTheDocument();
  expect(screen.getByLabelText('已修复时间')).toHaveTextContent('2026-09-22');
  expect(mockedSave).toHaveBeenCalledTimes(2);
});

it('accepts a repair PR without re-entering the operator after reopening', async () => {
  mockedFetch.mockResolvedValueOnce({
    items: [{ ...confirmed, status: 'pending_fix' }],
  });
  mockedSave.mockResolvedValueOnce({ data: { ...confirmed, revision: 2 } });
  render(page());
  await openModal();
  const fixPrUrl = 'https://gitcode.com/org/repo/pull/456';
  fireEvent.change(screen.getByLabelText('修复 PR 链接'), {
    target: { value: fixPrUrl },
  });
  fireEvent.click(screen.getByRole('button', { name: '提交修复 PR' }));
  await waitFor(() =>
    expect(mockedSave).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'submit_pr',
        fixPrUrl,
        operator: 'System',
      })
    )
  );
});

it('does not treat a read failure as pending and allows retry', async () => {
  mockedFetch
    .mockRejectedValueOnce(new Error('连接失败'))
    .mockResolvedValueOnce({ items: [confirmed] });
  render(page());
  await screen.findByText('痛点状态加载失败');
  expect(
    screen.getAllByRole('button', {
      name: /待确认|进行中|状态加载失败/,
    })[0]
  ).toBeDisabled();
  fireEvent.click(
    screen.getByRole('button', { name: '同一步骤多次失败 执行失败' })
  );
  const details = screen.getByRole('dialog');
  expect(details).toHaveTextContent('同一步骤多次失败');
  expect(details).toHaveTextContent('处理状态暂不可用');
  expect(within(details).queryByText('待确认')).not.toBeInTheDocument();
  expect(
    within(details).queryByRole('radiogroup', { name: '是否为有效问题' })
  ).not.toBeInTheDocument();
  fireEvent.click(
    within(details).getByRole('button', { name: '重新加载状态' })
  );
  expect(
    await within(details).findByText('进行中（观测中）')
  ).toBeInTheDocument();
  expect(within(details).getByLabelText('提交人')).toBeEnabled();
});

it('keeps input on save failure and reloads a concurrent change without retrying the action', async () => {
  mockedSave
    .mockRejectedValueOnce(new Error('保存失败'))
    .mockRejectedValueOnce(new TrackingApiError('记录已被更新', 409));
  render(page());
  await openModal();
  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: '张三' },
  });
  fireEvent.click(screen.getByRole('radio', { name: '否' }));
  fireEvent.change(screen.getByLabelText('无效问题判断依据'), {
    target: { value: '已核实执行日志' },
  });
  fireEvent.click(screen.getByRole('button', { name: '提交' }));
  await screen.findByText('保存失败');
  expect(toast.error).toHaveBeenCalledWith('保存失败');
  expect(screen.getByLabelText('无效问题判断依据')).toHaveValue(
    '已核实执行日志'
  );
  mockedFetch.mockResolvedValueOnce({ items: [confirmed] });
  fireEvent.click(screen.getByRole('button', { name: '提交' }));
  await screen.findByText('记录已被更新');
  expect(
    await within(screen.getByRole('dialog')).findByText('进行中（观测中）')
  ).toBeInTheDocument();
  expect(mockedSave).toHaveBeenCalledTimes(2);
  await waitFor(() =>
    expect(screen.queryByLabelText('无效问题判断依据')).not.toBeInTheDocument()
  );
});

it('opens without a selected validity choice after changing report dates', async () => {
  const { rerender } = render(page());
  await openModal();
  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: '张三' },
  });
  fireEvent.click(screen.getByRole('radio', { name: '否' }));
  expect(screen.getByRole('radio', { name: '否' })).toBeChecked();
  rerender(page('2026-09-16'));
  await waitFor(() =>
    expect(mockedFetch).toHaveBeenLastCalledWith(
      { ...scope, day: '2026-09-16' },
      expect.anything()
    )
  );
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await openModal();
  expect(screen.getByRole('radio', { name: '是' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: '否' })).not.toBeChecked();
  expect(screen.queryByLabelText('无效问题判断依据')).not.toBeInTheDocument();
});

it('prefills other pains and report dates with the last successfully submitted operator', async () => {
  const other = { ...problem, title: '构建等待时间过长' };
  mockedSave
    .mockResolvedValueOnce({ data: confirmed })
    .mockRejectedValueOnce(new Error('保存失败'));
  const { rerender } = render(page(scope.day, [problem, other]));
  await openModal();

  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: ' 张三 ' },
  });
  fireEvent.click(screen.getByRole('radio', { name: '是' }));
  fireEvent.click(screen.getByRole('button', { name: '提交' }));
  await within(screen.getByRole('dialog')).findByText('调整问题判定');
  expect(mockedSave).toHaveBeenLastCalledWith(
    expect.objectContaining({ operator: '张三' })
  );
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));

  const openOther = () =>
    fireEvent.click(screen.getByRole('button', { name: /构建等待时间过长/ }));
  openOther();
  expect(screen.getByLabelText('提交人')).toHaveValue('张三');
  fireEvent.change(screen.getByLabelText('提交人'), {
    target: { value: '李四' },
  });
  fireEvent.click(screen.getByRole('radio', { name: '是' }));
  fireEvent.click(screen.getByRole('button', { name: '提交' }));
  await screen.findByText('保存失败');
  expect(screen.getByLabelText('提交人')).toHaveValue('李四');
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));

  openOther();
  expect(screen.getByLabelText('提交人')).toHaveValue('张三');
  rerender(page('2026-09-16', [problem, other]));
  await openModal();
  expect(screen.getByLabelText('提交人')).toHaveValue('张三');
});

it('only shows times for states reached in the current flow', () => {
  const fixedRecord: TrackingRecord = {
    problemKey: trackingProblemKey(problem),
    status: 'fixed',
    observation: {
      daysRequired: 7,
      cleanDays: 7,
      lastSeenDay: scope.day,
      fixedOn: '2026-09-22',
    },
    revision: 2,
    updatedAt: '2026-09-15T11:00:00Z',
    history: [
      {
        action: 'confirm',
        from: 'pending',
        to: 'confirmed',
        operator: '张三',
        reason: '',
        at: '2026-09-15T10:00:00Z',
      },
      {
        action: 'mark_fixed',
        from: 'confirmed',
        to: 'fixed',
        operator: '张三',
        reason: '',
        at: '2026-09-15T11:00:00Z',
      },
    ],
  };
  expect(findStepTime(fixedRecord, 'fixed')).toBe('2026-09-22');

  const revertedRecord: TrackingRecord = {
    ...fixedRecord,
    status: 'confirmed',
    observation: null,
    revision: 3,
    history: [
      ...fixedRecord.history,
      {
        action: 'undo_fixed',
        from: 'fixed',
        to: 'confirmed',
        operator: '张三',
        reason: '',
        at: '2026-09-15T12:00:00Z',
      },
    ],
  };
  expect(findStepTime(revertedRecord, 'fixed')).toBeUndefined();
  expect(findStepTime(revertedRecord, 'confirmed')).toBe(
    '2026-09-15T10:00:00Z'
  );

  const resetRecord: TrackingRecord = {
    ...revertedRecord,
    status: 'pending',
    revision: 4,
    history: [
      ...revertedRecord.history,
      {
        action: 'reset',
        from: 'confirmed',
        to: 'pending',
        operator: '张三',
        reason: '',
        at: '2026-09-15T13:00:00Z',
      },
    ],
  };
  expect(findStepTime(resetRecord, 'pending')).toBeUndefined();
  expect(findStepTime(resetRecord, 'confirmed')).toBeUndefined();
  expect(findStepTime(resetRecord, 'fixed')).toBeUndefined();
});

it('filters the unified list, resets filters and opens full descriptions or the matching step', async () => {
  const onResetFilters = jest.fn();
  const onProblemJump = jest.fn();
  const located = {
    ...problem,
    seg: '编译构建',
    responsible_party: '基础设施团队',
    responsible_person: '李四',
  };
  const other = {
    ...problem,
    kb: '另一问题',
    title: '后端效率问题',
    dimkey: 'efficiency' as const,
    pri: 'P1' as const,
  };
  const list = (dimension: 'stability' | null, priority: 'P0' | null) => (
    <CiPainTrackingProvider
      scope={scope}
      repo="runtime"
      problems={[located, other]}
      activeDimension={dimension}
      activePriority={priority}
      onResetFilters={onResetFilters}
      onProblemJump={onProblemJump}
    >
      <span>报告内容</span>
    </CiPainTrackingProvider>
  );
  const { rerender } = render(list('stability', 'P0'));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /待确认/ })).toBeEnabled()
  );
  expect(screen.queryByText('后端效率问题')).not.toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: '责任方' })).toBeVisible();
  expect(screen.getByRole('columnheader', { name: '责任人' })).toBeVisible();
  const row = screen.getByRole('row', { name: /同一步骤多次失败/ });
  expect(within(row).getByRole('cell', { name: '基础设施团队' })).toBeVisible();
  expect(within(row).getByRole('cell', { name: '李四' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '定位步骤：编译构建' }));
  expect(onProblemJump).toHaveBeenCalledWith(located);
  fireEvent.click(screen.getByRole('button', { name: '重置筛选' }));
  expect(onResetFilters).toHaveBeenCalledTimes(1);
  rerender(list(null, null));
  expect(screen.getByText('后端效率问题')).toBeInTheDocument();
  const legacyRow = screen.getByRole('row', { name: /后端效率问题/ });
  const headers = screen.getAllByRole('columnheader');
  const cells = within(legacyRow).getAllByRole('cell');
  for (const name of ['建议', '责任方', '责任人']) {
    const header = screen.getByRole('columnheader', { name });
    expect(cells[headers.indexOf(header)]).toHaveTextContent(/^—$/);
  }
  fireEvent.click(
    screen.getByRole('button', { name: /后端效率问题 另一问题/ })
  );
  expect(screen.getByRole('dialog')).toHaveTextContent('后端效率问题');
  expect(mockedSave).not.toHaveBeenCalled();
});

it('jumps to the pain list filtered by the selected priority', async () => {
  const JumpButton = () => {
    const showProblems = useCiPainListNavigation();
    return <button onClick={() => showProblems?.('P1')}>查看 P1 痛点</button>;
  };
  const Wrapper = () => {
    const [dimension, setDimension] = React.useState<'stability' | null>(
      'stability'
    );
    return (
      <CiPainTrackingProvider
        scope={scope}
        repo="runtime"
        problems={[
          problem,
          {
            ...problem,
            kb: '效率问题',
            title: '另一个维度的痛点',
            dimkey: 'efficiency',
            pri: 'P1',
          },
        ]}
        activeDimension={dimension}
        activePriority={dimension ? 'P0' : null}
        onResetFilters={() => setDimension(null)}
      >
        <JumpButton />
      </CiPainTrackingProvider>
    );
  };
  render(<Wrapper />);
  const list = screen.getByRole('region', { name: '痛点问题' });
  const scrollIntoView = jest.fn();
  list.scrollIntoView = scrollIntoView;
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /待确认/ })).toBeEnabled()
  );
  expect(list).not.toHaveTextContent('另一个维度的痛点');
  const statusHeader = within(list).getByRole('columnheader', {
    name: /处理状态/,
  });
  fireEvent.click(
    within(statusHeader).getByRole('button', { name: '筛选处理状态' })
  );
  fireEvent.click(await screen.findByRole('menuitem', { name: '已修复（0）' }));
  expect(list).not.toHaveTextContent(problem.title);
  expect(
    within(list).getByRole('button', { name: '筛选处理状态' })
  ).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: '查看 P1 痛点' }));
  expect(list).not.toHaveTextContent(problem.title);
  expect(list).toHaveTextContent('另一个维度的痛点');
  expect(scrollIntoView).toHaveBeenCalledWith({
    behavior: 'smooth',
    block: 'start',
  });
  fireEvent.click(screen.getByRole('button', { name: '查看 P1 痛点' }));
  expect(scrollIntoView).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: '重置筛选' }));
  expect(list).toHaveTextContent(problem.title);
  expect(list).toHaveTextContent('另一个维度的痛点');
});

it('shows the weekly report pains and locates their details without using daily tracking', async () => {
  const day = '2026-11-30';
  const otherProblem: CiProblem = {
    ...problem,
    kb: '周报另一痛点',
    title: '重试次数偏高',
    pri: 'P1',
  };
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <CiReport
        repo="runtime"
        day={day}
        week={{ week_start: day, week_end: '2026-12-06' }}
        data={{
          name: 'runtime',
          workflow: scope.workflow,
          days: [day],
          boards: {},
        }}
        journey={{
          projectName: 'runtime',
          workflow: scope.workflow,
          days: [day],
          boards: {
            [day]: {
              day,
              date: day,
              note: '',
              scores: null,
              stages: [],
              unsegProblems: [problem, otherProblem],
            },
          },
        }}
      />
    </QueryClientProvider>
  );
  const list = screen.getByRole('region', { name: '痛点问题' });
  list.scrollIntoView = jest.fn();
  const findRow = (title: string) =>
    within(list).queryByRole('row', { name: new RegExp(title) });
  expect(findRow(problem.title)).toBeInTheDocument();
  expect(findRow(otherProblem.title)).toBeInTheDocument();
  expect(within(list).queryByText('处理状态')).not.toBeInTheDocument();
  expect(within(list).queryByText('刷新状态')).not.toBeInTheDocument();

  const priorityHeader = within(list).getByRole('columnheader', {
    name: /优先级/,
  });
  fireEvent.click(
    within(priorityHeader).getByRole('button', { name: '筛选优先级' })
  );
  fireEvent.click(await screen.findByRole('menuitem', { name: /P0/ }));
  expect(findRow(problem.title)).toBeInTheDocument();
  expect(findRow(otherProblem.title)).not.toBeInTheDocument();

  const summary = screen.getByRole('group', { name: '痛点总数' });
  fireEvent.click(within(summary).getByRole('button', { name: /P1/ }));
  expect(list.scrollIntoView).toHaveBeenCalled();
  expect(findRow(problem.title)).not.toBeInTheDocument();
  expect(findRow(otherProblem.title)).toBeInTheDocument();
  fireEvent.click(within(list).getByRole('button', { name: '重置筛选' }));
  expect(findRow(problem.title)).toBeInTheDocument();

  const detailsToggle = screen.getByRole('button', {
    name: /跨段\/未映射.*任务总结与痛点/,
  });
  fireEvent.click(detailsToggle);
  expect(detailsToggle).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(
    within(list).getByRole('button', { name: new RegExp(otherProblem.title) })
  );
  expect(detailsToggle).toHaveAttribute('aria-expanded', 'true');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(mockedFetch).not.toHaveBeenCalled();
  expect(mockedSave).not.toHaveBeenCalled();
  expect(fetchRunRuleReviews).not.toHaveBeenCalled();
});

it('keeps the weekly table visible when there are no pains', () => {
  render(
    <CiReadOnlyPainList weekly problems={[]} onProblemJump={jest.fn()}>
      <span>周报正文</span>
    </CiReadOnlyPainList>
  );
  const list = screen.getByRole('region', { name: '痛点问题' });
  expect(within(list).getByText('本周暂无问题')).toBeInTheDocument();
});

it('enables tracking for a published historical week and keeps the same day read-only', async () => {
  const day = '2026-11-02';
  const report = {
    repo: 'runtime',
    day,
    data: {
      name: 'runtime',
      workflow: scope.workflow,
      days: [day],
      boards: {},
    },
    journey: {
      projectName: 'runtime',
      workflow: scope.workflow,
      days: [day],
      boards: {
        [day]: {
          day,
          date: day,
          note: '',
          scores: null,
          stages: [],
          unsegProblems: [problem],
        },
      },
    },
  };
  (fetchRunRuleReviews as jest.Mock).mockResolvedValue({ items: [] });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <CiReport {...report} />
    </QueryClientProvider>
  );
  const list = () => within(screen.getByRole('region', { name: '痛点问题' }));
  expect(list().getByText(problem.title)).toBeVisible();
  expect(list().queryByText('处理状态')).not.toBeInTheDocument();
  expect(mockedFetch).not.toHaveBeenCalled();
  expect(fetchRunRuleReviews).not.toHaveBeenCalled();

  view.rerender(
    <QueryClientProvider client={client}>
      <CiReport
        {...report}
        reportRevision="weekly-rev"
        week={{ week_start: day, week_end: '2026-11-08' }}
      />
    </QueryClientProvider>
  );
  await waitFor(() =>
    expect(list().getByRole('button', { name: /待确认/ })).toBeEnabled()
  );
  expect(mockedFetch).toHaveBeenCalledWith(
    {
      org: 'cann',
      repo: 'runtime',
      workflow: scope.workflow,
      period: 'week',
      week: day,
      report_revision: 'weekly-rev',
    },
    expect.any(AbortSignal)
  );
  expect(fetchRunRuleReviews).toHaveBeenCalledWith(
    'runtime',
    day,
    expect.anything(),
    true
  );
  fireEvent.click(list().getByRole('button', { name: /待确认/ }));
  expect(screen.getByRole('dialog', { name: '痛点管理' })).toBeInTheDocument();
  view.unmount();
  client.clear();
});

it('filters historical detections by current status and links the automatic resolution week', async () => {
  const openProblem = { ...problem, title: '仍在跟踪', kb: 'open' };
  mockedFetch.mockResolvedValueOnce({
    items: [
      {
        ...confirmed,
        status: 'fixed',
        history: [],
        revision: 0,
        weeklyProgress: {
          firstSeen: '2026-11-02',
          lastSeen: '2026-11-02',
          asOf: '2026-11-09',
          events: [{ type: 'fixed', week: '2026-11-09', status: 'pending' }],
        },
      },
    ],
  });
  render(
    <CiPainTrackingProvider
      scope={{
        repo: 'runtime',
        org: 'cann',
        workflow: 'ci',
        period: 'week',
        week: '2026-11-02',
        report_revision: 'rev',
      }}
      repo="runtime"
      problems={[problem, openProblem]}
    >
      {null}
    </CiPainTrackingProvider>
  );
  const fixedButton = await screen.findByRole('button', {
    name: '已修复（自动）',
  });
  expect(fixedButton.title).toContain('2026-11-09 至 2026-11-15');
  expect(screen.queryByText('自动修复')).toBeNull();
  expect(screen.getByText(/处理状态截至 2026-11-15/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('待处理 1'));
  expect(screen.queryByText('已修复（自动）')).toBeNull();
  fireEvent.click(screen.getByText('已修复 1'));
  fireEvent.click(screen.getByRole('button', { name: '已修复（自动）' }));
  expect(await screen.findByText('系统自动修复')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '查看判定周报' })).toHaveAttribute(
    'href',
    '?repo=runtime&org=cann&week=2026-11-09'
  );
  expect(screen.queryByText('提交修复 PR')).toBeNull();
});

it('requests a new PR only when a later run still fails after merge', async () => {
  const weeklyScope = {
    repo: 'runtime',
    org: 'cann',
    workflow: 'ci',
    period: 'week' as const,
    week: '2026-11-09',
    report_revision: 'rev',
  };
  const progress = {
    firstSeen: '2026-11-02',
    lastSeen: '2026-11-09',
    asOf: '2026-11-09',
    events: [],
  };
  const url = 'https://gitcode.com/org/repo/pull/1';
  const repair = {
    url,
    state: 'failed',
    mergedAt: '2026-11-10T01:00:00Z',
    detectedAt: '2026-11-10T02:00:00Z',
    week: weeklyScope.week,
  };
  mockedFetch.mockResolvedValueOnce({
    items: [
      {
        ...confirmed,
        status: 'pending_fix',
        weeklyProgress: { ...progress, selectedStatus: 'pending_fix', repair },
      },
    ],
  });
  mockedSave.mockResolvedValueOnce({
    data: {
      ...confirmed,
      weeklyProgress: { ...progress, selectedStatus: 'confirmed' },
    },
  });
  render(
    <CiPainTrackingProvider
      scope={weeklyScope}
      repo="runtime"
      problems={[problem]}
    >
      {null}
    </CiPainTrackingProvider>
  );
  fireEvent.click(await screen.findByRole('button', { name: '待修复' }));
  await waitFor(() =>
    expect(screen.getByText(/请在下方填写新的修复 PR 链接/)).toBeVisible()
  );
  expect(screen.getByRole('link', { name: '修复 PR #1' })).toHaveAttribute(
    'href',
    url
  );
  const next = 'https://gitcode.com/org/repo/pull/2';
  fireEvent.change(screen.getByLabelText('修复 PR 链接'), {
    target: { value: next },
  });
  fireEvent.click(screen.getByRole('button', { name: '提交修复 PR' }));
  await waitFor(() =>
    expect(mockedSave).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'submit_pr', fixPrUrl: next })
    )
  );
  await waitFor(() =>
    expect(screen.queryByLabelText('修复 PR 链接')).toBeNull()
  );
});

it('keeps an unmerged GitCode PR under observation on repeated detection', async () => {
  mockedFetch.mockResolvedValueOnce({
    items: [
      {
        ...confirmed,
        weeklyProgress: {
          firstSeen: '2026-11-02',
          lastSeen: '2026-11-09',
          asOf: '2026-11-09',
          events: [],
          selectedStatus: 'confirmed',
          repair: {
            state: 'unmerged',
            detectedAt: '2026-11-10T02:01:00Z',
            url: 'https://gitcode.com/org/repo/pull/3',
            mergedAt: null,
          },
        },
      },
    ],
  });
  render(
    <CiPainTrackingProvider
      scope={{
        repo: 'runtime',
        org: 'cann',
        workflow: 'ci',
        period: 'week',
        week: '2026-11-09',
        report_revision: 'rev',
      }}
      repo="runtime"
      problems={[problem]}
    >
      {null}
    </CiPainTrackingProvider>
  );
  fireEvent.click(await screen.findByRole('button', { name: /进行中/ }));
  await waitFor(() =>
    expect(screen.getByText(/尚未合入，继续观测/)).toBeVisible()
  );
  expect(screen.getByText(/再次检出时间.*10:01:00/)).toBeVisible();
  expect(screen.queryByLabelText('修复 PR 链接')).toBeNull();
});
