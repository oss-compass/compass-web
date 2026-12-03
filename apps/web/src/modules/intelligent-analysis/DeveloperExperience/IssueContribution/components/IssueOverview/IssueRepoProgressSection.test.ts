import type { IssueOverviewRepo } from '../../types';
import {
  buildAggregateRow,
  matchesRepoFilters,
} from './IssueRepoProgressSection';

const repo = (
  name: string,
  values: Partial<IssueOverviewRepo>
): IssueOverviewRepo =>
  ({
    repoShort: name,
    idxTotal: 0,
    nTotal: 0,
    painTotal: 0,
    painPending: 0,
    painInProgress: 0,
    painResolved: 0,
    idxTrend: [],
    idxTrendPeriods: [],
    ...values,
  } as IssueOverviewRepo);

describe('community contribution repository filters', () => {
  it('combines an exact repository and team with case-insensitive name search', () => {
    const item = repo('hcomm', { community: 'cann/hcomm', teamName: '通信' });
    expect(matchesRepoFilters(item, '通信', 'cann/hcomm', 'HCOMM')).toBe(true);
    expect(matchesRepoFilters(item, '算子', 'cann/hcomm', 'HCOMM')).toBe(false);
    expect(matchesRepoFilters(item, '通信', 'other/hcomm', 'HCOMM')).toBe(
      false
    );
    expect(matchesRepoFilters(item, '通信', 'cann/hcomm', 'ops')).toBe(false);
  });

  it('matches a repository display name or a responsible team name', () => {
    const item = repo('display-name', {
      community: 'cann/hcomm',
      teamName: 'Runtime Team',
    });
    expect(matchesRepoFilters(item, '', '', 'DISPLAY')).toBe(true);
    expect(matchesRepoFilters(item, '', '', 'runtime')).toBe(true);
    expect(matchesRepoFilters(item, 'Other Team', '', 'runtime')).toBe(false);
  });
});

describe('community contribution category aggregation', () => {
  it('keeps historical pains in totals but excludes them from closure rates', () => {
    const result = buildAggregateRow('team', [
      repo('a', {
        painTotal: 5,
        painHistorical: 3,
        painPending: 1,
        painResolved: 1,
      }),
    ]);
    expect(result.painTotal).toBe(5);
    expect(result.closeRate).toBe(50);
  });
  it('averages repository scores equally and sums all-priority progress fields', () => {
    const result = buildAggregateRow('aal（领域加速库）', [
      repo('a', {
        idxTotal: 60,
        nTotal: 1,
        painTotal: 2,
        painPending: 1,
        painResolved: 1,
      }),
      repo('b', {
        idxTotal: 90,
        nTotal: 3,
        painTotal: 3,
        painInProgress: 1,
        painResolved: 2,
      }),
    ]);

    expect(result).toMatchObject({
      name: 'aal（领域加速库）',
      repoCount: 2,
      score: 75,
      painTotal: 5,
      painPending: 1,
      painInProgress: 1,
      painResolved: 3,
      closeRate: 60,
    });
  });

  it('averages repository scores for each period in chronological order', () => {
    const result = buildAggregateRow('算子', [
      repo('a', {
        idxTrend: [60, 80],
        idxTrendPeriods: [
          '2026-08-01_to_2026-08-07',
          '2026-08-08_to_2026-08-14',
        ],
      }),
      repo('b', {
        idxTrend: [100, 70],
        idxTrendPeriods: [
          '2026-08-08_to_2026-08-14',
          '2026-08-15_to_2026-08-21',
        ],
      }),
    ]);

    expect(result.scoreTrendPeriods).toEqual([
      '2026-08-01_to_2026-08-07',
      '2026-08-08_to_2026-08-14',
      '2026-08-15_to_2026-08-21',
    ]);
    expect(result.scoreTrend).toEqual([60, 90, 70]);
  });

  it('keeps an empty category visible with neutral aggregate values', () => {
    expect(buildAggregateRow('render（可微渲染）', [])).toMatchObject({
      repoCount: 0,
      score: null,
      painTotal: 0,
      closeRate: 100,
      scoreTrend: [],
      scoreTrendPeriods: [],
      repos: [],
    });
  });

  it('excludes unscored repositories from the denominator but keeps their issues', () => {
    const result = buildAggregateRow('team', [
      repo('valid', { idxTotal: 80, nTotal: 1 }),
      repo('excluded', { idxTotal: null, nTotal: 100, painTotal: 2 }),
    ]);
    expect(result.score).toBe(80);
    expect(result.repoCount).toBe(2);
    expect(result.painTotal).toBe(2);
    expect(
      buildAggregateRow('empty', [repo('excluded', { idxTotal: null })]).score
    ).toBeNull();
  });
});
