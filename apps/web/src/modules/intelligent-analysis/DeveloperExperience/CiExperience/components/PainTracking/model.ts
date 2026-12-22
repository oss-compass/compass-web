import type { CiProblem } from '../../types';

export type TrackingStatus =
  | 'pending'
  | 'pending_fix'
  | 'confirmed'
  | 'fixed'
  | 'invalid';
export const RESPONSIBLE_PARTIES = [
  '开发者',
  '业务团队',
  '平台',
  '基础设施团队',
] as const;
export type ResponsibleParty = (typeof RESPONSIBLE_PARTIES)[number];

export type TrackingAction =
  | 'confirm'
  | 'submit_pr'
  | 'mark_invalid'
  | 'restore_valid'
  | 'reset'
  | 'change_responsible_party';

type HistoricalTrackingAction = TrackingAction | 'mark_fixed' | 'undo_fixed';

export type TrackingScope = {
  org: string;
  repo: string;
  workflow: string;
} & (
  | { day: string; period?: 'day' }
  | { week: string; period: 'week'; report_revision: string }
);

export type RepairCheck = {
  url: string;
  state: 'unmerged' | 'unknown' | 'merged' | 'failed';
  mergedAt: string | null;
  week?: string;
  detectedAt?: string | null;
};

export type TrackingRecord = {
  problemKey: string;
  status: TrackingStatus;
  revision: number;
  updatedAt: string;
  manualDecision?: boolean;
  responsibleParty?: ResponsibleParty | null;
  weeklyProgress?: {
    selectedStatus?: TrackingStatus;
    repair?: RepairCheck;
    firstSeen: string;
    lastSeen: string;
    asOf: string;
    events: Array<{
      week: string;
      type: 'fixed' | 'reopened';
      status: TrackingStatus;
    }>;
  };
  observation?:
    | ((
        | {
            daysRequired: number;
            cleanDays: number;
            lastSeenDay: string;
          }
        | {
            weeksRequired: number;
            cleanWeeks: number;
            lastSeenWeek: string;
          }
      ) & {
        fixedOn: string | null;
      })
    | null;
  history: Array<{
    action: HistoricalTrackingAction;
    from: TrackingStatus;
    to: TrackingStatus;
    operator: string;
    reason: string;
    fixPrUrl?: string;
    replacedPr?: RepairCheck;
    fromParty?: string | null;
    toParty?: ResponsibleParty;
    at: string;
    week_start?: string;
  }>;
};

export const STATUS_META: Record<
  TrackingStatus,
  { label: string; color: string }
> = {
  pending: { label: '待确认', color: 'gold' },
  pending_fix: { label: '待修复', color: 'orange' },
  confirmed: { label: '进行中（观测中）', color: 'blue' },
  fixed: { label: '已修复', color: 'green' },
  invalid: { label: '非有效问题', color: 'default' },
};

export const ACTION_LABELS: Record<HistoricalTrackingAction, string> = {
  submit_pr: '提交修复 PR',
  confirm: '确认有效问题',
  mark_invalid: '判为非有效问题',
  restore_valid: '改判为有效问题',
  mark_fixed: '人工记录修复（旧流程）',
  undo_fixed: '撤销人工修复（旧流程）',
  reset: '回退待确认',
  change_responsible_party: '更改责任方',
};

export const ACTIONS: Record<TrackingStatus, TrackingAction[]> = {
  pending: ['confirm', 'mark_invalid'],
  pending_fix: ['submit_pr', 'mark_invalid', 'reset'],
  confirmed: ['mark_invalid', 'reset'],
  fixed: ['mark_invalid', 'reset'],
  invalid: ['restore_valid', 'reset'],
};

// 不包含步骤：同一痛点在多个步骤、维度详情中的入口必须共享判读。
// 已审核周报使用持久标识，旧报告和日报兼容原有记录。
export const trackingProblemKey = (problem: CiProblem): string =>
  problem.tracking_key ||
  JSON.stringify([problem.dimkey, problem.kb, problem.title]);

export const uniqueProblems = (problems: CiProblem[]): CiProblem[] =>
  Array.from(
    new Map(
      problems.map((problem) => [trackingProblemKey(problem), problem])
    ).values()
  );
