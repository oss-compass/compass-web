import React from 'react';
import type { RepairCheck } from './model';
import { STATUS_META, type TrackingStatus, type TrackingRecord } from './model';

type Progress = NonNullable<TrackingRecord['weeklyProgress']>;

export function weekEnd(start: string) {
  const date = new Date(start);
  date.setUTCDate(date.getUTCDate() + 6);
  return date.toISOString().slice(0, 10);
}

export function weekRange(start: string) {
  return start + ' 至 ' + weekEnd(start);
}

const chinaTime = (value: string) =>
  new Date(value).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour12: false,
  });

export function RepairNotice({
  check,
  repo,
  org,
  canReplace,
}: {
  check: RepairCheck;
  repo: string;
  org: string;
  canReplace: boolean;
}) {
  const failed = check.state === 'failed';
  const url = new URLSearchParams({ repo, org, week: check.week ?? '' });
  return (
    <div
      className={`mt-3 rounded-md px-3 py-2 text-xs leading-6 ${
        failed ? 'bg-orange-50 text-orange-800' : 'bg-blue-50 text-blue-800'
      }`}
    >
      <a
        href={check.url}
        target="_blank"
        rel="noreferrer"
        className="font-medium underline"
      >
        修复 PR #{check.url.split('/').pop()}
      </a>
      {check.state === 'unmerged' && ' 尚未合入，继续观测。'}
      {check.state === 'unknown' && ' 暂时无法获取合入时间，继续观测。'}
      {check.mergedAt && (
        <> 于 {chinaTime(check.mergedAt)} 合入（北京时间）。</>
      )}
      {!failed && check.detectedAt && (
        <p>再次检出时间　{chinaTime(check.detectedAt)}（北京时间）</p>
      )}
      {failed && check.week && (
        <p>
          {check.detectedAt
            ? chinaTime(check.detectedAt) + '（北京时间）'
            : weekRange(check.week) + ' 的周报中'}
          再次检出该痛点。
          {canReplace ? (
            '请在下方填写新的修复 PR 链接。'
          ) : (
            <a className="underline" href={'?' + url.toString()}>
              前往再次检出的周报填写新 PR
            </a>
          )}
        </p>
      )}
    </div>
  );
}

export default function WeeklyProgress({
  progress,
  status,
  repo,
  org,
}: {
  progress: Progress;
  status: TrackingStatus;
  repo: string;
  org: string;
}) {
  return (
    <section
      aria-label="周报跟踪记录"
      className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700"
    >
      <h4 className="font-semibold">
        周报跟踪记录 · 当前{STATUS_META[status].label}
      </h4>
      {status !== 'fixed' &&
        progress.selectedStatus &&
        progress.selectedStatus !== status && (
          <p className="mt-2 text-xs text-slate-600">
            所选周报当周为「{STATUS_META[progress.selectedStatus].label}
            」。下方审核按该周生效，保留后续人工决定。
          </p>
        )}
      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-xs">
        <span>首次检出　{weekRange(progress.firstSeen)}</span>
        <span>最近检出　{weekRange(progress.lastSeen)}</span>
      </div>
      {progress.repair && (
        <RepairNotice
          check={progress.repair}
          repo={repo}
          org={org}
          canReplace={progress.selectedStatus === 'pending_fix'}
        />
      )}
      {progress.events.length > 0 && (
        <ol className="mt-3 space-y-2 border-t border-slate-200 pt-3">
          {[...progress.events].reverse().map((event) => {
            const fixed = event.type === 'fixed';
            const url = new URLSearchParams({ repo, org, week: event.week });
            return (
              <li
                key={event.week}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs"
              >
                <strong
                  className={fixed ? 'text-emerald-700' : 'text-orange-700'}
                >
                  {fixed ? '系统自动修复' : '再次检出'}
                </strong>
                <span>{weekRange(event.week)}</span>
                <span>
                  {fixed ? '相关阶段已评估，未再次检出。修复前为' : '已恢复为'}
                  「{STATUS_META[event.status].label}」
                </span>
                <a
                  className="text-blue-600 hover:underline"
                  href={'?' + url.toString()}
                  target="_blank"
                  rel="noreferrer"
                >
                  {fixed ? '查看判定周报' : '查看检出周报'}
                </a>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

type Filter = TrackingStatus | 'open' | null;

export function WeeklySummary({
  ready,
  records,
  totalCount,
  count,
  filter,
  setFilter,
}: {
  ready: boolean;
  records: Record<string, TrackingRecord>;
  totalCount: number;
  count: (value: TrackingStatus) => number;
  filter: Filter;
  setFilter: (value: Filter) => void;
}) {
  const asOf = Object.values(records).find((item) => item.weeklyProgress)
    ?.weeklyProgress?.asOf;
  if (!ready || !asOf) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
      {(
        [
          ['all', '全部', totalCount],
          [
            'open',
            '待处理',
            count('pending') + count('pending_fix') + count('confirmed'),
          ],
          ['fixed', '已修复', count('fixed')],
          ['invalid', '非有效问题', count('invalid')],
        ] as const
      ).map(([value, label, total]) => {
        const active = (filter ?? 'all') === value;
        return (
          <button
            type="button"
            key={value}
            aria-pressed={active}
            className={
              'rounded-md px-3 py-1.5 font-medium ' +
              (active
                ? 'bg-blue-50 text-blue-700'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100')
            }
            onClick={() => setFilter(value === 'all' ? null : value)}
          >
            {label} {total}
          </button>
        );
      })}
      <span className="ml-auto text-slate-500">
        本周检出的痛点 · 处理状态截至 {weekEnd(asOf)}
      </span>
    </div>
  );
}
