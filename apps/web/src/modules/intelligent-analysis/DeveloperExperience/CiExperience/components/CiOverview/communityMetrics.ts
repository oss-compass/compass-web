import type { CiRepoKey } from '../../types';
import type { CiOverviewDataset, CiOverviewJourney } from '../../api';
import type { CiPainIssue, CiPainOverview } from '../../overviewApi';
import type { TrackingStatus } from '../PainTracking/model';
import {
  CI_SCORING_VERSION,
  PREVIOUS_CI_SCORING_VERSION,
  LEGACY_SCORING_VERSION,
} from '../../scoreVersion';
import {
  CI_REPOS,
  CI_STAGE_ORDER,
  delta,
  DIM_KEYS,
  DIM_NAME,
  isCiScore,
  repoSlug,
  type CiDelta,
} from '../../helpers';

const repoOrder = new Map(CI_REPOS.map(({ key }, index) => [key, index]));

export type CiRepoSummary = {
  repo: CiRepoKey;
  slug: string;
  workflow: string;
  days: string[];
  latestDay: string;
  scoreOverall: number | null;
  scoreHistory: Array<{ date: string; score: number | null }>;
  stageScores: Array<{
    key: string;
    label: string;
    score: number;
    description?: string;
    groupOrder: number;
  }>;
  scoreMetrics: Array<{
    key: string;
    label: string;
    score: number | null;
    groupKey: string;
    groupLabel: string;
    groupOrder: number;
  }>;
};

export type CiTopIssue = CiPainIssue & {
  key: string;
  repo: string;
  slug: string;
  workflow: string;
  day: string;
};

export type CiTrendItem = {
  title: string;
  meaning: string;
  values: (number | null)[];
  unit: string;
  color: string;
  last: number | null;
  delta: CiDelta;
};

type CiOverviewKpi = {
  label: string;
  value: string;
  unit: string;
  trend?: CiTrendItem;
};

export const TRACKING_STATES = ['pending', 'confirmed', 'fixed'] as const;

export const progressStatus = (status: TrackingStatus) =>
  status === 'pending_fix' ? 'confirmed' : status;

export const countPainProgress = (issues: Pick<CiTopIssue, 'status'>[]) => {
  const counts = { pending: 0, confirmed: 0, fixed: 0 };
  issues.forEach(({ status }) => {
    const state = progressStatus(status);
    if (state !== 'invalid') counts[state] += 1;
  });
  const effective = counts.pending + counts.confirmed + counts.fixed;
  return {
    ...counts,
    total: effective,
    effective,
    rate: effective ? (counts.fixed / effective) * 100 : 100,
  };
};

const average = (values: Array<number | null>) => {
  const measured = values.filter(
    (v): v is number => v != null && Number.isFinite(v)
  );
  return measured.length
    ? +(measured.reduce((a, b) => a + b, 0) / measured.length).toFixed(1)
    : null;
};

export const painReportsMatch = (
  repos: CiRepoSummary[],
  pain: CiPainOverview
) => {
  const expected = repos.filter((repo) => repo.latestDay);
  return (
    expected.length === pain.reports.length &&
    expected.every((repo) =>
      pain.reports.some(
        (report) =>
          report.repo === repo.repo &&
          report.day === repo.latestDay &&
          report.workflow === repo.workflow
      )
    )
  );
};

/** 日分只取后端 scores；当前值均为各仓最新完整日报的均值，缺失分不补零。 */
export const computeCommunityOverview = (
  data: Record<CiRepoKey, CiOverviewDataset>,
  journeys: Partial<Record<CiRepoKey, CiOverviewJourney>>,
  pain?: CiPainOverview,
  requestedVersion?: string,
  weekly = false
) => {
  const scoreVersions = new Set<string>();
  const scoreVersionOf = (repo: CiRepoKey, day: string) => {
    const scores = journeys[repo]?.boards[day]?.scores;
    return scores?.scoring_version || scores?.caliber || LEGACY_SCORING_VERSION;
  };
  for (const [repo, dataset] of Object.entries(data)) {
    for (const day of dataset.days) {
      const scores = journeys[repo]?.boards[day]?.scores;
      if (scores?.scoring_version || isCiScore(scores?.total)) {
        scoreVersions.add(scoreVersionOf(repo, day));
      }
    }
  }
  const versions = Array.from(scoreVersions).sort((a, b) => b.localeCompare(a));
  const platformVersion = [
    CI_SCORING_VERSION,
    PREVIOUS_CI_SCORING_VERSION,
  ].find((version) => scoreVersions.has(version));
  const scoringVersion =
    requestedVersion ||
    platformVersion ||
    versions[0] ||
    LEGACY_SCORING_VERSION;
  const readScore = (repo: CiRepoKey, day: string) => {
    const total = journeys[repo]?.boards[day]?.scores?.total;
    return scoreVersionOf(repo, day) === scoringVersion && isCiScore(total)
      ? total
      : null;
  };

  const repos: CiRepoSummary[] = Object.entries(data).map(([repo, dataset]) => {
    const latestDay = dataset.days[dataset.days.length - 1] || '';
    const history = weekly
      ? journeys[repo]?.days ?? dataset.days
      : dataset.days;
    const latestBoard = journeys[repo]?.boards[latestDay];
    const scores = latestBoard?.scores;
    const stages = new Map(
      (scoreVersionOf(repo, latestDay) === scoringVersion
        ? latestBoard?.stages ?? []
        : []
      )
        .filter((stage) => typeof stage?.seg === 'string' && stage.seg.trim())
        .map((stage) => [stage.seg, stage] as const)
    );
    return {
      repo,
      slug: dataset.name || repoSlug(repo),
      workflow: dataset.workflow,
      days: history,
      latestDay,
      scoreOverall: readScore(repo, latestDay),
      stageScores: Array.from(stages.values()).flatMap((stage) => {
        if (!isCiScore(stage.segscore)) return [];
        const order = CI_STAGE_ORDER.indexOf(stage.seg);
        return [
          {
            key: stage.seg,
            label: stage.seg,
            score: stage.segscore,
            description: stage.description,
            groupOrder: order < 0 ? CI_STAGE_ORDER.length : order,
          },
        ];
      }),
      scoreHistory: history.map((date) => ({
        date,
        score: readScore(repo, date),
      })),
      scoreMetrics: Object.entries(scores?.dims ?? {}).flatMap(
        ([dimension, item]) => {
          const order = DIM_KEYS.findIndex((key) => key === dimension);
          const groupLabel =
            dataset.boards[latestDay]?.dims.find((dim) => dim.key === dimension)
              ?.name || (order < 0 ? dimension : DIM_NAME[DIM_KEYS[order]]);
          return Object.entries(item.metrics ?? {}).map(([label, score]) => ({
            key: `${dimension}:${label}`,
            label,
            score,
            groupKey: dimension,
            groupLabel,
            groupOrder: order < 0 ? DIM_KEYS.length : order,
          }));
        }
      ),
    };
  });
  repos.sort(
    (a, b) =>
      (repoOrder.get(a.repo) ?? Infinity) -
      (repoOrder.get(b.repo) ?? Infinity)
  );
  const days = Array.from(new Set(repos.flatMap((repo) => repo.days))).sort();
  const datePool = repos
    .map((repo) => repo.latestDay)
    .filter(Boolean)
    .sort();
  const latestDay = datePool[datePool.length - 1] || '';
  const earliestDay = datePool[0] || '';
  const overallScore = average(repos.map((repo) => repo.scoreOverall));
  // 每仓各取前一个观测日，避免拿整个历史首日作为“变化”。
  const comparable = repos.flatMap((repo) => {
    const current = repo.scoreOverall;
    const previous = readScore(repo.repo, repo.days[repo.days.length - 2]);
    return current != null && previous != null ? [{ current, previous }] : [];
  });
  const snapshots = days.map((day) => {
    let covered = 0;
    const scores: number[] = [];
    for (const repo of repos) {
      const reportDay = [...repo.days].reverse().find((date) => date <= day);
      if (!reportDay) continue;
      covered++;
      const score = readScore(repo.repo, reportDay);
      if (score != null) scores.push(score);
    }
    return { covered, scores };
  });
  const trend: CiTrendItem = {
    title: '综合体验评分',
    meaning: '截至各观测日期，取各仓库最新报告中同口径的有效评分均值。',
    values: snapshots.map(({ scores }) => average(scores)),
    unit: '分',
    color: '#19a796',
    last: overallScore,
    delta: delta(
      average(comparable.map((x) => x.previous)),
      average(comparable.map((x) => x.current)),
      false
    ),
  };
  const topIssues: CiTopIssue[] = (pain?.reports ?? [])
    .flatMap((report) =>
      report.issues.map((issue) => ({
        ...issue,
        key: JSON.stringify([
          report.repo,
          report.workflow,
          report.day,
          issue.problemKey,
        ]),
        repo: report.repo,
        slug: report.slug,
        workflow: report.workflow,
        day: issue.lastSeenDay || report.day,
      }))
    )
    .sort(
      (a, b) =>
        a.pri.localeCompare(b.pri) || (b.impact.prs ?? 0) - (a.impact.prs ?? 0)
    );
  const progress = countPainProgress(topIssues);
  const scores = repos.flatMap((repo) =>
    repo.scoreOverall == null ? [] : [repo.scoreOverall]
  );
  const countKpi = (
    title: string,
    matches?: (score: number) => boolean,
    lowerBetter = false
  ): CiOverviewKpi => {
    const values = snapshots.map(({ covered, scores }) =>
      matches ? scores.filter(matches).length : covered
    );
    const last = values[values.length - 1] ?? 0;
    return {
      label: title,
      value: String(last),
      unit: '',
      trend: {
        title,
        values,
        last,
        unit: '仓',
        color: trend.color,
        meaning: matches
          ? '截至各观测日期，按各仓库最新报告中同口径的有效评分统计达成该条件的仓库数。'
          : '截至各观测日期，已有报告的仓库总数。',
        delta: delta(values[values.length - 2] ?? null, last, lowerBetter),
      },
    };
  };
  const kpis: CiOverviewKpi[] = [
    {
      label: '综合体验评分',
      value: overallScore == null ? '—' : String(overallScore),
      unit: overallScore == null ? '' : '分',
      trend,
    },
    countKpi('达成 90 分以上仓数', (score) => score >= 90),
    countKpi('80 分以下仓数', (score) => score < 80, true),
    countKpi('覆盖仓库数'),
  ];
  return {
    hasData: days.length > 0,
    overallScore,
    scoringVersion,
    scoringVersions: versions,
    repos,
    kpis,
    days,
    earliestDay,
    latestDay,
    topIssues,
    progress,
    scoredRepoCount: scores.length,
  };
};
