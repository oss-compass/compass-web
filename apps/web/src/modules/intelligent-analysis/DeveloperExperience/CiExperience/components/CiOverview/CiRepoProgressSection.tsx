import OverviewRepoComparison, {
  OverviewToolbarSearch,
  OverviewToolbarSelect,
  overviewToolbarLabels,
} from '../../../../UserJourney/OverviewDashboard/OverviewRepoComparison';
import RepoManagementEntry from '../../../../UserJourney/OverviewDashboard/RepoManagementEntry';
import {
  hasSparklineTrend,
  ScoreSparkline,
} from '../../../../UserJourney/OverviewDashboard/CloseRateTrendChart';
import { useCiRepoComparisonQuery } from '../../queries';
import type { CiReportWeek } from '../../api';
import React from 'react';
import Link from 'next/link';
import { buildCiRepoManagementHref } from '../../../routes';
import { useDebounce } from 'ahooks';
import { RightOutlined } from '@ant-design/icons';
import { Alert, Table, Tooltip } from 'antd';
import type { TableProps } from 'antd';
import {
  countPainProgress,
  progressStatus,
  TRACKING_STATES,
  type CiRepoSummary,
  type CiTopIssue,
} from './communityMetrics';
import dynamic from 'next/dynamic';
import type { CiReportHref } from './CiIssueTable';
import {
  CI_OVERVIEW_STATUS_META,
  REPAIR_RATE_NOTE,
  WEEKLY_REPAIR_RATE_NOTE,
} from './statusPresentation';
import { IssueProgressBar } from '../../../../UserJourney/OverviewDashboard/ProgressComponents';

const CiIssueListModal = dynamic(() =>
  import('./CiIssueTable').then((module) => module.CiIssueListModal)
);

const TEAM_COLUMN_WIDTHS = [64, 210, 110, 138, 230, 110, 100, 110] as const;
const TEAM_TABLE_WIDTH = TEAM_COLUMN_WIDTHS.reduce(
  (total, width) => total + width,
  0
);
const EMPTY_CELL = '-';

export type RepoRow = CiRepoSummary & {
  teamName: string;
  repoCategory?: string;
  issues: CiTopIssue[];
};
export const buildCiAggregateRow = (name: string, repos: RepoRow[]) => {
  const issues = repos.flatMap((repo) => repo.issues);
  const scores = repos
    .map((repo) => repo.scoreOverall)
    .filter((score): score is number => score != null);
  const progress = countPainProgress(issues);
  const scoresByDay = new Map<string, { total: number; count: number }>();
  repos.forEach((repo) => {
    repo.scoreHistory.forEach(({ date, score }) => {
      if (score === null) return;
      const current = scoresByDay.get(date) ?? { total: 0, count: 0 };
      scoresByDay.set(date, {
        total: current.total + score,
        count: current.count + 1,
      });
    });
  });
  const scoreHistory = Array.from(scoresByDay)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, { total, count }]) => ({ date, score: total / count }));
  return {
    id: name,
    name,
    repoCount: repos.length,
    score: scores.length
      ? scores.reduce((a, b) => a + b, 0) / scores.length
      : null,
    ...progress,
    closeRate: progress.rate,
    scoreHistory,
    issues,
    repos,
  };
};

export const groupCiRepoCategories = (repos: RepoRow[]) => {
  const groups = new Map<string, RepoRow[]>();
  repos.forEach((repo) => {
    const key = repo.repoCategory || '未分类';
    groups.set(key, [...(groups.get(key) || []), repo]);
  });
  return Array.from(groups, ([key, items]) => ({
    key,
    label: key,
    repos: items,
    showHeading:
      key !== '未分类' && (items.length > 1 || key !== items[0].slug),
  }));
};

type TeamRow = ReturnType<typeof buildCiAggregateRow>;
type Props = {
  org?: string;
  repos: CiRepoSummary[];
  issues: CiTopIssue[];
  trackingReady: boolean;
  reportHref: CiReportHref;
  reportWeeks?: Record<string, CiReportWeek>;
};

const CiRepoProgressSection: React.FC<Props> = ({
  org,
  repos,
  issues,
  trackingReady,
  reportHref,
  reportWeeks,
}) => {
  const [view, setView] = React.useState<'team' | 'repo'>('team');
  const [filters, setFilters] = React.useState({
    repo: '',
    team: '',
    keyword: '',
  });
  const keyword = useDebounce(filters.keyword.trim(), { wait: 250 });
  const repoQuery = useCiRepoComparisonQuery({
    ...filters,
    keyword,
    ...(reportWeeks ? { period: 'week' } : {}),
  });
  const keywordPending = keyword !== filters.keyword.trim();
  const filtering = repoQuery.isFetching || keywordPending;
  const setFilter = (key: keyof typeof filters, value: string) =>
    setFilters((previous) => ({ ...previous, [key]: value }));
  const [expandedKeys, setExpandedKeys] = React.useState<React.Key[]>([]);
  const [detail, setDetail] = React.useState<{
    title: string;
    issues: CiTopIssue[];
  } | null>(null);
  const [collapsed, setCollapsed] = React.useState<string[]>([]);
  const [sort, setSort] = React.useState<{
    key: string;
    order: 'ascend' | 'descend';
  }>({ key: 'score', order: 'ascend' });
  const reposByKey = new Map(repos.map((repo) => [repo.repo, repo]));
  const matchingRepos =
    repoQuery.isError || repoQuery.isPreviousData || keywordPending
      ? []
      : repoQuery.data?.items ?? [];
  const rows: RepoRow[] = matchingRepos.flatMap(
    ({ repo, teamName, repoCategory }) => {
      const summary = reposByKey.get(repo);
      return summary
        ? [
            {
              ...summary,
              teamName,
              repoCategory,
              issues: issues.filter(
                (issue) => issue.repo === repo && issue.status !== 'invalid'
              ),
            },
          ]
        : [];
    }
  );
  const repoOptions = repoQuery.data?.options.repos ?? [];
  const teamOptions = (repoQuery.data?.options.teams ?? []).map((team) => ({
    value: team,
    label: team,
  }));
  const groups = new Map<string, RepoRow[]>();
  rows.forEach((repo) =>
    groups.set(repo.teamName, [...(groups.get(repo.teamName) || []), repo])
  );
  const teamRows = Array.from(groups, ([name, values]) =>
    buildCiAggregateRow(name, values)
  );
  const latestReport = (items: RepoRow[]) =>
    [...items].sort((a, b) => b.latestDay.localeCompare(a.latestDay))[0];
  const openIssues = (title: string, values: CiTopIssue[]) =>
    setDetail({ title, issues: values });
  const progressCell = (title: string, values: CiTopIssue[]) => {
    if (!trackingReady) return EMPTY_CELL;
    const counts = countPainProgress(values);
    return (
      <div onClick={(event) => event.stopPropagation()}>
        <IssueProgressBar
          states={TRACKING_STATES.map((status) => ({
            key: status,
            label: CI_OVERVIEW_STATUS_META[status].label,
            value: counts[status],
            color: CI_OVERVIEW_STATUS_META[status].fill,
          }))}
          onStateClick={(status) => {
            const bucket = TRACKING_STATES.find((state) => state === status);
            if (!bucket) return;
            openIssues(
              `${title} · ${CI_OVERVIEW_STATUS_META[bucket].label}`,
              values.filter((issue) => progressStatus(issue.status) === bucket)
            );
          }}
        />
      </div>
    );
  };
  const totalCell = (title: string, values: CiTopIssue[]) =>
    trackingReady ? (
      <button
        type="button"
        className="overview-table-link overview-table-link-strong"
        onClick={(event) => {
          event.stopPropagation();
          openIssues(title, values);
        }}
      >
        {values.length}
      </button>
    ) : (
      EMPTY_CELL
    );
  const scoreCell = (
    score: number | null,
    history: Array<{ score: number | null }> = []
  ) => {
    const values = history.slice(-7).map((point) => point.score);
    return (
      <div className="overview-close-rate-cell">
        {hasSparklineTrend(values) ? <ScoreSparkline values={values} /> : null}
        <span className="text-sm font-semibold text-[var(--overview-slateDark)]">
          {score?.toFixed(1) ?? EMPTY_CELL}
        </span>
      </div>
    );
  };
  const rateCell = (values: CiTopIssue[]) => {
    const counts = countPainProgress(values);
    return trackingReady && (!reportWeeks || counts.effective) ? (
      <Tooltip title={reportWeeks ? WEEKLY_REPAIR_RATE_NOTE : REPAIR_RATE_NOTE}>
        <span className="tabular-nums text-slate-700">
          {counts.rate.toFixed(0)}%
        </span>
      </Tooltip>
    ) : (
      EMPTY_CELL
    );
  };
  const reportCell = (repo?: RepoRow) => {
    if (!repo?.latestDay) return EMPTY_CELL;
    const week = reportWeeks?.[repo.repo];
    return (
      <Link
        href={reportHref(repo.repo, repo.latestDay)}
        onClick={(event) => event.stopPropagation()}
        className="overview-table-link"
      >
        {week ? `${week.week_start} 至 ${week.week_end}` : repo.latestDay}
      </Link>
    );
  };
  const indexColumn = {
    title: '序号',
    width: TEAM_COLUMN_WIDTHS[0],
    align: 'center' as const,
    render: (_value: unknown, _row: unknown, index: number) => (
      <span className="row-num">{index + 1}</span>
    ),
  };
  const repoColumns: TableProps<RepoRow>['columns'] = [
    indexColumn,
    {
      title: '仓库',
      dataIndex: 'slug',
      key: 'name',
      width: 210,
      sorter: (a, b) => a.slug.localeCompare(b.slug),
    },
    {
      title: '责任团队',
      dataIndex: 'teamName',
      width: 110,
      ellipsis: true,
    },
    {
      title: '综合体验评分',
      dataIndex: 'scoreOverall',
      key: 'score',
      width: 138,
      sorter: (a, b) => (a.scoreOverall ?? -1) - (b.scoreOverall ?? -1),
      render: (score: number | null, repo) =>
        scoreCell(score, repo.scoreHistory),
    },
    {
      title: '问题处理进展',
      width: 230,
      render: (_value, repo) => progressCell(repo.slug, repo.issues),
    },
    {
      title: '总问题数',
      key: 'total',
      width: 110,
      sorter: (a, b) => a.issues.length - b.issues.length,
      render: (_value, repo) => totalCell(repo.slug, repo.issues),
    },
    {
      title: '闭环率',
      key: 'rate',
      width: 100,
      sorter: (a, b) =>
        countPainProgress(a.issues).rate - countPainProgress(b.issues).rate,
      render: (_value, repo) => rateCell(repo.issues),
    },
    {
      title: '最新报告',
      key: 'day',
      width: 110,
      sorter: (a, b) => a.latestDay.localeCompare(b.latestDay),
      render: (_value, repo) => reportCell(repo),
    },
  ];
  const teamColumns: TableProps<TeamRow>['columns'] = [
    indexColumn,
    {
      title: '责任团队',
      dataIndex: 'name',
      key: 'name',
      width: TEAM_COLUMN_WIDTHS[1],
      align: 'left',
      sorter: (a, b) => a.name.localeCompare(b.name, 'zh-CN'),
      render: (name: string, team) => (
        <button
          type="button"
          className="overview-expand-label"
          aria-label={`${
            expandedKeys.includes(team.id) ? '收起' : '展开'
          }${name}`}
          aria-expanded={expandedKeys.includes(team.id)}
          onClick={(event) => {
            event.stopPropagation();
            setExpandedKeys((previous) =>
              previous.includes(team.id)
                ? previous.filter((key) => key !== team.id)
                : [...previous, team.id]
            );
          }}
        >
          <RightOutlined
            className={`overview-expand-icon ${
              expandedKeys.includes(team.id) ? 'is-expanded' : ''
            }`}
          />
          {name}
        </button>
      ),
    },
    {
      title: '负责仓库',
      dataIndex: 'repoCount',
      key: 'repoCount',
      width: TEAM_COLUMN_WIDTHS[2],
      sorter: (a, b) => a.repoCount - b.repoCount,
      render: (count: number) => `${count} 个`,
    },
    {
      title: '综合体验评分',
      dataIndex: 'score',
      key: 'score',
      width: TEAM_COLUMN_WIDTHS[3],
      sorter: (a, b) => (a.score ?? -1) - (b.score ?? -1),
      render: (score: number | null, team) =>
        scoreCell(score, team.scoreHistory),
    },
    {
      title: '问题处理进展',
      width: TEAM_COLUMN_WIDTHS[4],
      render: (_value, team) => progressCell(team.name, team.issues),
    },
    {
      title: '问题数',
      key: 'total',
      width: TEAM_COLUMN_WIDTHS[5],
      sorter: (a, b) => a.total - b.total,
      render: (_value, team) => totalCell(team.name, team.issues),
    },
    {
      title: '闭环率',
      key: 'rate',
      width: TEAM_COLUMN_WIDTHS[6],
      sorter: (a, b) => a.rate - b.rate,
      render: (_value, team) => rateCell(team.issues),
    },
    {
      title: '最新报告',
      key: 'day',
      width: TEAM_COLUMN_WIDTHS[7],
      render: () => (
        <span className="text-[var(--overview-slateLight)]">{EMPTY_CELL}</span>
      ),
    },
  ];
  const sortRepos = (values: RepoRow[]) =>
    [...values].sort((a, b) => {
      const value = (repo: RepoRow): string | number => {
        if (sort.key === 'score') return repo.scoreOverall ?? -1;
        if (sort.key === 'total') return repo.issues.length;
        if (sort.key === 'rate') return countPainProgress(repo.issues).rate;
        if (sort.key === 'day') return repo.latestDay;
        return repo.slug;
      };
      const left = value(a),
        right = value(b);
      return (
        (typeof left === 'string' && typeof right === 'string'
          ? left.localeCompare(right)
          : Number(left) - Number(right)) * (sort.order === 'ascend' ? 1 : -1)
      );
    });
  const repoTable = (items: RepoRow[]) => (
    <Table<RepoRow>
      className="overview-ant-table"
      rowKey="repo"
      columns={repoColumns}
      dataSource={sortRepos(items)}
      pagination={false}
      loading={filtering}
      locale={{
        emptyText: filtering || repoQuery.isError ? '' : '暂无匹配仓库',
      }}
      tableLayout="fixed"
      scroll={{ x: 1172 }}
    />
  );
  const renderExpandedTeam = (team: TeamRow) => (
    <div className="overview-expanded-rows">
      <table
        aria-label={`${team.name}负责仓库`}
        className="overview-expanded-table"
        style={{ minWidth: TEAM_TABLE_WIDTH }}
      >
        <colgroup>
          {TEAM_COLUMN_WIDTHS.map((width, index) => (
            <col key={index} style={{ width }} />
          ))}
        </colgroup>
        <tbody>
          {groupCiRepoCategories(sortRepos(team.repos)).map((category) => {
            const key = `${team.id}:${category.key}`;
            const grouped = category.showHeading;
            const hidden = collapsed.includes(key);
            const aggregate = buildCiAggregateRow(
              category.label,
              category.repos
            );
            return (
              <React.Fragment key={key}>
                {grouped && (
                  <tr className="overview-category-row">
                    <td className="overview-expanded-cell" />
                    <td className="overview-expanded-cell overview-expanded-cell-name">
                      <button
                        type="button"
                        className="overview-expand-label w-full text-left text-sm text-[var(--overview-slateDark)]"
                        aria-expanded={!hidden}
                        onClick={() =>
                          setCollapsed((previous) =>
                            hidden
                              ? previous.filter((item) => item !== key)
                              : [...previous, key]
                          )
                        }
                      >
                        <RightOutlined
                          className={`overview-expand-icon ${
                            hidden ? '' : 'is-expanded'
                          }`}
                        />
                        {category.label}
                      </button>
                    </td>
                    <td className="overview-expanded-cell">
                      {category.repos.length} 个
                    </td>
                    <td className="overview-expanded-cell">
                      {scoreCell(aggregate.score, aggregate.scoreHistory)}
                    </td>
                    <td className="overview-expanded-cell">
                      {progressCell(category.label, aggregate.issues)}
                    </td>
                    <td className="overview-expanded-cell">
                      {totalCell(category.label, aggregate.issues)}
                    </td>
                    <td className="overview-expanded-cell">
                      {rateCell(aggregate.issues)}
                    </td>
                    <td className="overview-expanded-cell">
                      {reportCell(latestReport(category.repos))}
                    </td>
                  </tr>
                )}
                {(!grouped || !hidden) &&
                  category.repos.map((repo, index) => (
                    <tr
                      key={repo.repo}
                      className="overview-expanded-row"
                      style={{ animationDelay: `${index * 50}ms` }}
                    >
                      <td className="overview-expanded-cell overview-expanded-cell-index" />
                      <td className="overview-expanded-cell overview-expanded-cell-name">
                        <span
                          className="overview-expanded-repo-name"
                          style={grouped ? { paddingLeft: 20 } : undefined}
                        >
                          {repo.slug}
                        </span>
                      </td>
                      <td className="overview-expanded-cell overview-expanded-cell-empty">
                        {EMPTY_CELL}
                      </td>
                      <td className="overview-expanded-cell">
                        {scoreCell(repo.scoreOverall, repo.scoreHistory)}
                      </td>
                      <td className="overview-expanded-cell">
                        {progressCell(repo.slug, repo.issues)}
                      </td>
                      <td className="overview-expanded-cell">
                        {totalCell(repo.slug, repo.issues)}
                      </td>
                      <td className="overview-expanded-cell">
                        {rateCell(repo.issues)}
                      </td>
                      <td className="overview-expanded-cell">
                        {reportCell(repo)}
                      </td>
                    </tr>
                  ))}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
  return (
    <OverviewRepoComparison
      view={view}
      onViewChange={setView}
      actions={
        <RepoManagementEntry href={buildCiRepoManagementHref({ org })} />
      }
      filters={
        <>
          <OverviewToolbarSelect
            {...overviewToolbarLabels.repo}
            options={repoOptions}
            value={filters.repo}
            onChange={(value) => setFilter('repo', value)}
          />
          <OverviewToolbarSelect
            {...overviewToolbarLabels.team}
            options={teamOptions}
            value={filters.team}
            onChange={(value) => setFilter('team', value)}
          />
          <OverviewToolbarSearch
            value={filters.keyword}
            onChange={(value) => setFilter('keyword', value)}
          />
        </>
      }
    >
      {repoQuery.isError && (
        <Alert
          className="mb-3"
          type="warning"
          message="仓库筛选结果加载失败"
          action={
            <button
              type="button"
              className="rounded-lg"
              onClick={() => void repoQuery.refetch()}
            >
              重试
            </button>
          }
        />
      )}
      {view === 'repo' ? (
        repoTable(rows)
      ) : (
        <Table<TeamRow>
          className="overview-ant-table"
          rowKey="id"
          columns={teamColumns}
          dataSource={teamRows}
          pagination={false}
          loading={filtering}
          locale={{
            emptyText: filtering || repoQuery.isError ? '' : '暂无匹配责任团队',
          }}
          scroll={{ x: TEAM_TABLE_WIDTH }}
          onChange={(_pagination, _filters, sorter) => {
            const item = Array.isArray(sorter) ? sorter[0] : sorter;
            setSort({
              key: String(item.columnKey || 'score'),
              order: item.order || 'ascend',
            });
          }}
          tableLayout="fixed"
          expandable={{
            expandedRowKeys: expandedKeys,
            onExpandedRowsChange: (keys) => setExpandedKeys([...keys]),
            showExpandColumn: false,
            expandRowByClick: true,
            expandedRowRender: renderExpandedTeam,
          }}
        />
      )}
      <CiIssueListModal
        title={
          detail
            ? `${detail.title} · 痛点问题（${detail.issues.length}）`
            : undefined
        }
        issues={detail?.issues}
        reportHref={reportHref}
        onClose={() => setDetail(null)}
      />
    </OverviewRepoComparison>
  );
};
export default CiRepoProgressSection;
