import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useRouter } from 'next/router';
import CiExperience from './index';
import { useCiReportPageQuery } from './queries';

jest.mock('next/router', () => ({ useRouter: jest.fn() }));
jest.mock('./queries', () => ({
  useCiReportPageQuery: jest.fn(),
}));
jest.mock(
  '../components/ExperienceBackLink',
  () =>
    function MockExperienceBackLink() {
      return <span>返回看板</span>;
    }
);
jest.mock(
  './components/CiReport',
  () =>
    function MockCiReport({ repo, day, journey }: any) {
      return (
        <div data-testid="report">
          {repo}:{day}:{journey.boards[day]?.scores?.total}
        </div>
      );
    }
);
jest.mock(
  '../components/LabeledReportSelect',
  () =>
    function MockLabeledReportSelect({
      label,
      value,
      options,
      onChange,
    }: React.ComponentProps<
      typeof import('../components/LabeledReportSelect').default
    >) {
      return (
        <select
          aria-label={label}
          value={value ?? ''}
          disabled={!options.length}
          onChange={(e) => onChange?.(e.target.value)}
        >
          {value === undefined ? <option value="" hidden /> : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    }
);

const catalog = [
  { repo: 'runtime', name: 'runtime' },
  { repo: 'ge', name: 'ge' },
];
const response = (repo = 'runtime', days = ['2026-11-02', '2026-11-03']) => ({
  repo,
  catalog,
  available_days: days,
  selected_day: days[days.length - 1],
  dataset: { name: repo, workflow: 'w', days, boards: {} },
  journey: {
    boards: Object.fromEntries(
      days.map((d) => [d, { scores: { total: repo === 'runtime' ? 71 : 80 } }])
    ),
  },
});
const refetch = jest.fn();
let router: any;
let current: ReturnType<typeof response>;
beforeEach(() => {
  jest.clearAllMocks();
  router = { query: {}, isReady: true, pathname: '/report', push: jest.fn() };
  current = response();
  (useRouter as jest.Mock).mockImplementation(() => router);
  (useCiReportPageQuery as jest.Mock).mockImplementation((repo, day) => ({
    data:
      repo === 'unknown'
        ? { catalog }
        : {
            ...current,
            selected_day: current.available_days.includes(day)
              ? day
              : current.selected_day,
          },
    isLoading: false,
    refetch,
  }));
});

it('shows the newest full dates first and stores the selected day in the URL', () => {
  router.query = { repo: 'runtime', org: 'cann', period: 'day' };
  const { rerender } = render(<CiExperience />);
  expect(screen.getByTestId('report')).toHaveTextContent(
    'runtime:2026-11-03:71'
  );
  expect(screen.queryByRole('combobox', { name: 'Workflow' })).toBeNull();
  const dateSelect = screen.getByRole('combobox', { name: '日期' });
  expect(
    within(dateSelect)
      .getAllByRole('option')
      .map((option) => option.textContent)
  ).toEqual(['2026-11-03', '2026-11-02']);
  fireEvent.change(dateSelect, {
    target: { value: '2026-11-02' },
  });
  const query = { repo: 'runtime', org: 'cann', day: '2026-11-02' };
  expect(router.push).toHaveBeenCalledWith(
    { pathname: '/report', query },
    undefined,
    { shallow: true }
  );
  router.query = query;
  current = response('runtime', ['2026-11-02', '2026-11-03', '2026-11-04']);
  rerender(<CiExperience />);
  expect(screen.getByTestId('report')).toHaveTextContent(
    'runtime:2026-11-02:71'
  );
});

it('switches between daily dates and weekly ranges and renders the selected report', () => {
  const weeks = [
    { week_start: '2026-10-26', week_end: '2026-11-01' },
    { week_start: '2026-11-02', week_end: '2026-11-08' },
  ];
  (useCiReportPageQuery as jest.Mock).mockImplementation((_repo, period) => {
    const week = weeks.find((entry) => period === `week:${entry.week_start}`);
    return {
      data: {
        ...current,
        available_weeks: weeks,
        ...(week && {
          selected_day: week.week_start,
          selected_week: week,
          journey: { boards: { [week.week_start]: { scores: { total: 86 } } } },
        }),
        ...(!week &&
          current.available_days.includes(period) && { selected_day: period }),
      },
      isLoading: false,
    };
  });
  router.query = { repo: 'runtime', day: '2026-11-02' };
  const { rerender } = render(<CiExperience />);
  const periodSelect = screen.getByRole('combobox', { name: '周期' });
  const dateSelect = screen.getByRole('combobox', { name: '日期' });
  const dateLabels = () =>
    within(dateSelect)
      .getAllByRole('option')
      .map((option) => option.textContent);
  expect(screen.getAllByRole('combobox').slice(-2)).toEqual([
    periodSelect,
    dateSelect,
  ]);
  expect(periodSelect).toHaveValue('day');
  expect(dateLabels()).toEqual(['2026-11-03', '2026-11-02']);
  expect(screen.getByTestId('report')).toHaveTextContent(
    'runtime:2026-11-02:71'
  );

  fireEvent.change(periodSelect, { target: { value: 'week' } });
  expect(router.push).toHaveBeenLastCalledWith(
    { pathname: '/report', query: { repo: 'runtime', week: '2026-11-02' } },
    undefined,
    { shallow: true }
  );
  router.query = { repo: 'runtime', week: '2026-11-02' };
  rerender(<CiExperience />);
  expect(useCiReportPageQuery).toHaveBeenLastCalledWith(
    'runtime',
    'week:2026-11-02',
    true
  );
  expect(periodSelect).toHaveValue('week');
  expect(dateSelect).toHaveValue('2026-11-02');
  expect(dateLabels()).toEqual([
    '2026-11-02 至 2026-11-08',
    '2026-10-26 至 2026-11-01',
  ]);
  expect(screen.getByTestId('report')).toHaveTextContent(
    'runtime:2026-11-02:86'
  );

  fireEvent.change(dateSelect, { target: { value: '2026-10-26' } });
  expect(router.push).toHaveBeenLastCalledWith(
    { pathname: '/report', query: { repo: 'runtime', week: '2026-10-26' } },
    undefined,
    { shallow: true }
  );
  router.query = { repo: 'runtime', week: '2026-10-26' };
  rerender(<CiExperience />);
  expect(screen.getByTestId('report')).toHaveTextContent(
    'runtime:2026-10-26:86'
  );

  fireEvent.change(periodSelect, { target: { value: 'day' } });
  expect(router.push).toHaveBeenLastCalledWith(
    { pathname: '/report', query: { repo: 'runtime', day: '2026-11-03' } },
    undefined,
    { shallow: true }
  );
});

it('keeps the period selector available when the repository has no weekly reports', () => {
  router.query = { repo: 'runtime', day: '2026-11-02' };
  const { rerender } = render(<CiExperience />);
  const periodSelect = screen.getByRole('combobox', { name: '周期' });
  const query = { repo: 'runtime', period: 'week' };
  fireEvent.change(periodSelect, { target: { value: 'week' } });
  expect(router.push).toHaveBeenLastCalledWith(
    { pathname: '/report', query },
    undefined,
    { shallow: true }
  );
  router.query = query;
  rerender(<CiExperience />);
  expect(periodSelect).toHaveValue('week');
  expect(screen.getByRole('combobox', { name: '日期' })).toBeDisabled();
  expect(screen.getByText('该仓库暂无周报')).toBeInTheDocument();
  expect(screen.queryByTestId('report')).not.toBeInTheDocument();
  fireEvent.change(periodSelect, { target: { value: 'day' } });
  expect(router.push).toHaveBeenLastCalledWith(
    { pathname: '/report', query: { repo: 'runtime', day: '2026-11-03' } },
    undefined,
    { shallow: true }
  );
});

it('defaults to the weekly view and keeps the selected repository when switching to daily', () => {
  const week = { week_start: '2026-11-02', week_end: '2026-11-08' };
  (useCiReportPageQuery as jest.Mock).mockReturnValue({
    data: {
      ...response('ge'),
      available_days: ['2026-11-03'],
      available_weeks: [week],
      selected_day: week.week_start,
      selected_week: week,
    },
    isLoading: false,
  });
  render(<CiExperience />);
  expect(useCiReportPageQuery).toHaveBeenLastCalledWith(
    undefined,
    'week',
    true
  );
  expect(screen.getByRole('combobox', { name: '周期' })).toHaveValue('week');
  expect(screen.getByRole('combobox', { name: '日期' })).toHaveValue(
    week.week_start
  );
  expect(screen.getByTestId('report')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox', { name: '周期' }), {
    target: { value: 'day' },
  });
  expect(router.push).toHaveBeenLastCalledWith(
    { pathname: '/report', query: { repo: 'ge', day: '2026-11-03' } },
    undefined,
    { shallow: true }
  );
});

it('resets the date for a new repository and restores it on browser back navigation', () => {
  const previousQuery = { repo: 'runtime', day: '2026-11-02' };
  router.query = previousQuery;
  const { rerender } = render(<CiExperience />);
  fireEvent.change(screen.getByLabelText('仓库'), {
    target: { value: 'ge' },
  });
  expect(router.push).toHaveBeenCalledWith(
    { pathname: '/report', query: { repo: 'ge' } },
    undefined,
    { shallow: true }
  );
  router.query = { repo: 'ge' };
  current = response('ge', ['2026-11-01', '2026-11-04']);
  (useCiReportPageQuery as jest.Mock).mockImplementation((repo, period) => ({
    data:
      repo === 'ge' && period === 'week'
        ? {
            ...current,
            selected_week: { week_start: '2026-11-02', week_end: '2026-11-08' },
            available_weeks: [
              { week_start: '2026-11-02', week_end: '2026-11-08' },
            ],
            selected_day: '2026-11-02',
            journey: { boards: { '2026-11-02': { scores: { total: 80 } } } },
          }
        : { ...current, selected_day: period },
    isLoading: false,
  }));
  rerender(<CiExperience />);
  expect(screen.getByTestId('report')).toHaveTextContent('ge:2026-11-02:80');
  router.query = previousQuery;
  current = response();
  rerender(<CiExperience />);
  expect(screen.getByTestId('report')).toHaveTextContent(
    'runtime:2026-11-02:71'
  );
});

it('shows empty for unknown repositories and disables queries for other organizations', () => {
  router.query = { repo: 'unknown' };
  const { rerender } = render(<CiExperience />);
  expect(screen.queryByTestId('report')).not.toBeInTheDocument();
  expect(screen.getByText('该仓库暂无 CI 报告数据')).toBeInTheDocument();
  expect(useCiReportPageQuery).toHaveBeenLastCalledWith(
    'unknown',
    'week',
    true
  );
  router.query = {};
  rerender(<CiExperience org="nvidia" />);
  expect(screen.queryByTestId('report')).not.toBeInTheDocument();
  expect(useCiReportPageQuery).toHaveBeenLastCalledWith(
    undefined,
    'week',
    false
  );
});

it('shows retry on API errors instead of static reports', () => {
  (useCiReportPageQuery as jest.Mock).mockReturnValue({
    error: new Error('offline'),
    isLoading: false,
    refetch,
  });
  render(<CiExperience />);
  expect(screen.getByText('CI 报告加载失败')).toBeInTheDocument();
  expect(screen.queryByTestId('report')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /重\s*试/ }));
  expect(refetch).toHaveBeenCalled();
});

it('opens the observation day supplied by overview links and falls back for invalid dates', () => {
  router.query = { repo: 'runtime', day: '2026-11-02' };
  const { rerender } = render(<CiExperience />);
  expect(screen.getByTestId('report')).toHaveTextContent(
    'runtime:2026-11-02:71'
  );
  router.query = { repo: 'runtime', day: '2000-01-01' };
  rerender(<CiExperience />);
  expect(screen.getByTestId('report')).toHaveTextContent(
    'runtime:2026-11-03:71'
  );
});

it('starts the selected report request without waiting for a separate catalog query', () => {
  router.query = { repo: 'ops-nn', day: '2026-11-02' };
  render(<CiExperience />);
  expect(useCiReportPageQuery).toHaveBeenCalledWith(
    'ops-nn',
    '2026-11-02',
    true
  );
});

it('does not request data until the router is ready', () => {
  router.isReady = false;
  render(<CiExperience />);
  expect(useCiReportPageQuery).toHaveBeenCalledWith(undefined, 'week', false);
});

it('previews only the parent review snapshot without querying published reports', () => {
  router.query = { reviewPreview: '1' };
  const original = Object.getOwnPropertyDescriptor(window, 'parent')!;
  const parent = { postMessage: jest.fn() };
  Object.defineProperty(window, 'parent', {
    configurable: true,
    value: parent,
  });
  try {
    render(<CiExperience />);
    expect(parent.postMessage).toHaveBeenCalledWith(
      'ci-review-ready',
      window.location.origin
    );
    const send = (origin: string) =>
      fireEvent(
        window,
        new MessageEvent('message', {
          source: parent as unknown as Window,
          origin,
          data: { type: 'ci-review-snapshot', report: response('ge') },
        })
      );
    send('https://invalid.example');
    expect(screen.queryByTestId('report')).toBeNull();
    send(window.location.origin);
    expect(screen.getByTestId('report')).toHaveTextContent('ge:2026-11-03:80');
    fireEvent.change(screen.getByRole('combobox', { name: '日期' }), {
      target: { value: '2026-11-02' },
    });
    expect(screen.getByTestId('report')).toHaveTextContent('ge:2026-11-02:80');
    expect(useCiReportPageQuery).not.toHaveBeenCalled();
  } finally {
    Object.defineProperty(window, 'parent', original);
  }
});
