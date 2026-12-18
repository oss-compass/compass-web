import {
  computeCommunityOverview,
  countPainProgress,
  painReportsMatch,
} from './communityMetrics';
import type { CiOverviewDataset, CiOverviewJourney } from '../../api';
import type { CiRepoKey } from '../../types';
import type { CiPainOverview } from '../../overviewApi';

const makeOverviewData = () => {
  const days = ['2026-11-01', '2026-11-02', '2026-11-03'];
  const data: CiOverviewDataset = {
    name: 'runtime',
    workflow: 'runtime_action',
    days,
    boards: Object.fromEntries(
      days.map((day) => [
        day,
        {
          dims: [
            { key: 'stability', name: '稳定性' },
            { key: 'cost', name: '成本' },
          ],
        },
      ])
    ),
  };
  const journey: CiOverviewJourney = {
    projectName: data.name,
    workflow: data.workflow,
    days: [...days],
    boards: Object.fromEntries(
      days.map((day) => [
        day,
        {
          scores: {
            total: 80,
            dims: {
              stability: { score: 80, metrics: {} },
              efficiency: { score: 80, metrics: {} },
              interaction: { score: 80, metrics: {} },
              cost: { score: 80, metrics: {} },
            },
          },
        },
      ])
    ),
  };
  return { data, journey };
};

it('uses injected backend scores, includes new repositories and preserves zero scores', () => {
  const { data, journey } = makeOverviewData();
  const day = data.days[data.days.length - 1];
  journey.days = [...data.days];
  journey.boards[day].scores!.total = 0;
  const m = computeCommunityOverview({ ge: data }, { ge: journey });
  expect(m.repos).toHaveLength(1);
  expect(m.repos[0]).toMatchObject({ repo: 'ge', scoreOverall: 0 });
  expect(m.kpis[0].value).toBe('0');
});

it('uses only latest complete day stages and keeps zero without duplicate or invalid scores', () => {
  const { data, journey } = makeOverviewData();
  const latestDay = data.days[data.days.length - 1];
  const overviewJourney = {
    ...journey,
    boards: {
      ...journey.boards,
      [latestDay]: {
        scores: { total: 80 },
        stages: [
          { seg: '编译', segscore: 70 },
          { seg: '编译', segscore: 0 },
          { seg: '构建准备', segscore: null },
          { seg: '静态检查', segscore: 105 },
        ],
      },
      '2099-01-01': {
        scores: { total: 10 },
        stages: [{ seg: '编译', segscore: 10 }],
      },
    },
  };
  const overview = computeCommunityOverview(
    { runtime: data },
    { runtime: overviewJourney }
  );
  expect(overview.repos[0].stageScores).toEqual([
    expect.objectContaining({ key: '编译', label: '编译', score: 0 }),
  ]);
});

it('does not fill a missing latest score from an earlier date', () => {
  const { data, journey } = makeOverviewData();
  journey.days = [...data.days];
  journey.boards[data.days[data.days.length - 1]].scores = null;
  const m = computeCommunityOverview({ runtime: data }, { runtime: journey });
  expect(m.repos[0].scoreOverall).toBeNull();
  expect(m.kpis[0].value).toBe('—');
});

it('retains backend dimension names and metric identity when labels repeat across dimensions', () => {
  const { data, journey } = makeOverviewData();
  const day = data.days[data.days.length - 1];
  const dimension = data.boards[day].dims.find(
    (dim) => dim.key === 'stability'
  )!;
  dimension.name = '后端稳定维度';
  journey.boards[day].scores!.dims.stability.metrics = { 同名指标: 0 };
  journey.boards[day].scores!.dims.cost.metrics = { 同名指标: 80 };
  const overview = computeCommunityOverview(
    { runtime: data },
    { runtime: journey }
  );
  expect(overview.repos[0].scoreMetrics).toEqual(
    expect.arrayContaining([
      {
        key: 'stability:同名指标',
        label: '同名指标',
        score: 0,
        groupKey: 'stability',
        groupLabel: '后端稳定维度',
        groupOrder: 0,
      },
      {
        key: 'cost:同名指标',
        label: '同名指标',
        score: 80,
        groupKey: 'cost',
        groupLabel: '成本',
        groupOrder: 3,
      },
    ])
  );
  Reflect.deleteProperty(dimension, 'name');
  expect(
    computeCommunityOverview({ runtime: data }, { runtime: journey }).repos[0]
      .scoreMetrics
  ).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        key: 'stability:同名指标',
        groupLabel: '稳定性',
        score: 0,
      }),
    ])
  );
});

it('counts real tracking states, excludes invalid issues and treats zero problems as 100 percent', () => {
  expect(countPainProgress([]).rate).toBe(100);
  expect(countPainProgress([{ status: 'invalid' }]).rate).toBe(100);
  expect(
    countPainProgress([
      { status: 'pending' },
      { status: 'pending_fix' },
      { status: 'confirmed' },
      { status: 'fixed' },
      { status: 'invalid' },
    ])
  ).toMatchObject({
    pending: 1,
    pending_fix: 1,
    confirmed: 1,
    fixed: 1,
    invalid: 1,
    effective: 4,
  });
});

it('uses latest daily pain cards without legacy weekly problems and rejects mismatched dates', () => {
  const { data: dailyData, journey } = makeOverviewData();
  const data = {
    ...dailyData,
    weekly: { probs: [{ kb: 'legacy', pri: 'P1', dim: '稳定性' }] },
  };
  const day = data.days[data.days.length - 1];
  const pain: CiPainOverview = {
    reports: [
      {
        org: 'cann',
        repo: 'runtime',
        slug: data.name,
        workflow: data.workflow,
        day,
        issues: [
          {
            problemKey: '["stability","flaky","test"]',
            pri: 'P2',
            status: 'confirmed',
            title: '后端当日问题',
            kb: 'flaky',
            dim: '稳定性',
            journeyStages: ['跨段/未映射'],
            impact: { prs: 0 },
          },
        ],
      },
    ],
  };
  const overview = computeCommunityOverview(
    { runtime: data },
    { runtime: journey },
    pain
  );
  expect(overview.topIssues).toHaveLength(1);
  expect(overview.topIssues[0].title).toBe('后端当日问题');
  expect(overview.kpis[1]).toMatchObject({ value: '0', unit: '%' });
  expect(painReportsMatch(overview.repos, pain)).toBe(true);
  pain.reports[0].issues[0].status = 'fixed';
  pain.reports[0].issues[0].lastSeenDay = data.days[data.days.length - 2];
  const repaired = computeCommunityOverview(
    { runtime: data },
    { runtime: journey },
    pain
  );
  expect(repaired.topIssues[0]).toMatchObject({
    day: pain.reports[0].issues[0].lastSeenDay,
    status: 'fixed',
  });
  expect(repaired.kpis[1]).toMatchObject({ value: '100', unit: '%' });
  pain.reports[0].day = '2000-01-01';
  expect(painReportsMatch(overview.repos, pain)).toBe(false);
  expect(
    computeCommunityOverview({ runtime: data }, { runtime: journey }, pain)
      .kpis[1]
  ).toMatchObject({ value: '—', unit: '' });
  expect(
    computeCommunityOverview({ runtime: data }, { runtime: journey }).topIssues
  ).toEqual([]);
});

it('averages each latest report and compares the previous observation instead of the historical first', () => {
  const { data, journey } = makeOverviewData();
  const days = data.days.slice(-3);
  data.days = days;
  journey.days = days;
  [10, 50, 75].forEach((score, index) => {
    journey.boards[days[index]].scores!.total = score;
  });
  const m = computeCommunityOverview({ runtime: data }, { runtime: journey });
  expect(m.kpis[0].value).toBe('75');
  expect(m.kpis[0].trend?.delta.txt).toBe('+50%');
  const olderData = { ...data, days: [days[0]] };
  const mixed = computeCommunityOverview(
    { runtime: data, ge: olderData },
    { runtime: journey, ge: journey }
  );
  expect(mixed.kpis[0].value).toBe('42.5');
  expect(mixed.kpis[0].trend?.values.slice(-1)).toEqual([42.5]);
});

it('counts repositories with latest scores of at least 90 and includes unscored repositories in coverage', () => {
  const { data } = makeOverviewData();
  const day = data.days[data.days.length - 1];
  const datasets: Record<CiRepoKey, CiOverviewDataset> = {};
  const journeys: Partial<Record<CiRepoKey, CiOverviewJourney>> = {};
  [90, 100, 89.9, 0, null].forEach((score, index) => {
    const repo = `backend-repo-${index}`;
    const { journey: repoJourney } = makeOverviewData();
    repoJourney.boards[day].scores =
      score == null
        ? null
        : { ...repoJourney.boards[day].scores!, total: score };
    datasets[repo] = data;
    journeys[repo] = repoJourney;
  });
  const overview = computeCommunityOverview(datasets, journeys);
  expect(overview.kpis.map(({ label }) => label)).toEqual([
    '综合体验评分',
    '闭环率',
    '达成 90 分以上仓数',
    '覆盖仓库数',
  ]);
  expect(overview.kpis[2]).toMatchObject({ value: '2', unit: '' });
  expect(overview.kpis[3]).toMatchObject({ value: '5', unit: '' });
});

it('shows 100 percent only for a known report with no effective pain issues', () => {
  const { data, journey } = makeOverviewData();
  const pain: CiPainOverview = {
    reports: [
      {
        org: 'cann',
        repo: 'runtime',
        slug: data.name,
        workflow: data.workflow,
        day: data.days[data.days.length - 1],
        issues: [],
      },
    ],
  };
  const compute = (input?: CiPainOverview) =>
    computeCommunityOverview({ runtime: data }, { runtime: journey }, input)
      .kpis[1];
  expect(compute()).toMatchObject({ value: '—', unit: '' });
  expect(compute({ reports: [] })).toMatchObject({ value: '—', unit: '' });
  expect(compute(pain)).toMatchObject({ value: '100', unit: '%' });
  pain.reports[0].issues = [
    {
      problemKey: 'invalid',
      title: '非有效问题',
      status: 'invalid',
      pri: 'P2',
      kb: 'test',
      dim: null,
      journeyStages: [],
      impact: {},
    },
  ];
  expect(compute(pain)).toMatchObject({ value: '100', unit: '%' });
  pain.reports[0].issues.push({
    ...pain.reports[0].issues[0],
    problemKey: 'fixed',
    title: '已修复',
    status: 'fixed',
  });
  pain.reports[0].issues.push({
    ...pain.reports[0].issues[0],
    problemKey: 'pending',
    title: '待确认',
    status: 'pending',
  });
  expect(compute(pain)).toMatchObject({ value: '50', unit: '%' });
});

it('keeps totals, stages and history in the selected scoring version', () => {
  const first = makeOverviewData();
  const second = makeOverviewData();
  const [older, previous, latest] = first.data.days;
  const newVersion = 'ci-experience-v1';
  first.journey.boards[older].scores = { total: 41, caliber: 'old' };
  first.journey.boards[previous].scores = { total: 40, caliber: 'old' };
  first.journey.boards[latest] = {
    scores: { total: 0, scoring_version: newVersion },
    stages: [{ seg: '编译', segscore: 0 }],
  };
  for (const day of second.data.days) {
    second.journey.boards[day] = {
      scores: { total: 70, caliber: 'old' },
      stages: [{ seg: '编译', segscore: 70 }],
    };
  }
  const datasets = { runtime: first.data, ge: second.data };
  const journeys = { runtime: first.journey, ge: second.journey };
  const current = computeCommunityOverview(datasets, journeys);
  expect(current.scoringVersion).toBe(newVersion);
  expect(current.overallScore).toBe(0);
  expect(current.repos[0].scoreHistory.map(({ score }) => score)).toEqual([
    null,
    null,
    0,
  ]);
  expect(current.repos[1].stageScores).toEqual([]);
  const previousRules = computeCommunityOverview(
    datasets,
    journeys,
    undefined,
    'old'
  );
  expect(previousRules.overallScore).toBe(70);
  expect(previousRules.repos[1].stageScores[0].score).toBe(70);
  expect(previousRules.repos[0].scoreOverall).toBeNull();
});
