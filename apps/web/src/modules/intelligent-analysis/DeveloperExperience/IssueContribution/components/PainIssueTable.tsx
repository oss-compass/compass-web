import { getEvidenceActorName } from '../evidenceActor';
import {
  getIssueProcessingStatus,
  isIssueAwaitingReview,
  isIssueUndecided,
  isIssueValidityActionable,
  isIssueRepairActionable,
} from '../issueTracking';
import { resolveIssueUrl } from '../issueUrl';
import React from 'react';
import {
  CheckOutlined,
  CloseOutlined,
  ExclamationCircleFilled,
  InfoCircleOutlined,
  LinkOutlined,
  ReloadOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Button,
  Checkbox,
  Input,
  Modal,
  Pagination,
  Popconfirm,
  Tooltip,
} from 'antd';
import toast from 'react-hot-toast';
import { getScoreTone } from '../presentation';
import {
  getPainIssuePriorityMeta,
  resolvePainIssuePriority,
} from '../issuePriority';
import type {
  IssuePainTracking,
  IssuePainTrackingActionPayload,
  IssueReportPainIssue,
} from '../types';
import { IssuePainTrackingStatus } from '../types';
import { IssueFixButton } from './PainTrackingModal/components';
import IssueValidityButton from './IssueValidityButton';
import { useTrackingOperator } from './PainTrackingModal/hooks';
import {
  formatTrackingTime,
  validateOperator,
} from './PainTrackingModal/utils';

const EVIDENCE_TYPE_META: Record<string, { label: string; cls: string }> = {
  open: { label: '创建', cls: 'bg-sky-50 text-sky-600' },
  comment: { label: '评论', cls: 'bg-slate-100 text-slate-600' },
  assign: { label: '指派', cls: 'bg-violet-50 text-violet-600' },
  label: { label: '打标', cls: 'bg-amber-50 text-amber-600' },
  close: { label: '关闭', cls: 'bg-rose-50 text-rose-600' },
  reopen: { label: '重开', cls: 'bg-emerald-50 text-emerald-600' },
  pr: { label: '关联 PR', cls: 'bg-indigo-50 text-indigo-600' },
};

const getEvidenceMeta = (type: string) =>
  EVIDENCE_TYPE_META[type] ?? {
    label: type || '动作',
    cls: 'bg-slate-100 text-slate-500',
  };

const formatEvidenceTime = (value: string, compact = false) => {
  const normalized = String(value || '')
    .trim()
    .replace('T', ' ');
  if (!normalized) return '';
  return compact ? normalized.slice(5, 16) : normalized.slice(0, 19);
};

const sortEvidenceByTime = (evidence: IssueReportPainIssue['evidence']) =>
  [...(evidence ?? [])].sort((left, right) => {
    if (!left.time) return 1;
    if (!right.time) return -1;
    return left.time.localeCompare(right.time);
  });

// 与后端单次提交上限一致，服务端内部拆批的大小不在界面展示。
const MAX_RERUN_ISSUES = 2000;

const getRerunLimitMessage = (count: number) =>
  count > MAX_RERUN_ISSUES
    ? `已选 ${count.toLocaleString(
        'en-US'
      )} 条可复测 Issue，单次最多 ${MAX_RERUN_ISSUES.toLocaleString(
        'en-US'
      )} 条。请减少勾选后再提交。`
    : null;

const RerunLimitHint: React.FC<{ count: number }> = ({ count }) => {
  const message = getRerunLimitMessage(count);
  return message ? (
    <p role="status" className="w-full text-xs text-amber-700">
      {message}
    </p>
  ) : null;
};

const PAIN_ISSUE_TABLE_LAYOUTS = {
  default: {
    table: 'min-w-[1320px]',
    issue: 'w-[210px]',
    assignee: 'w-[100px]',
    issueState: 'w-[84px]',
    priority: 'w-[110px]',
    score: 'w-[68px]',
    reason: 'w-[170px]',
    evidence: 'w-[206px]',
    decision: 'w-[150px]',
    status: 'w-[150px]',
    action: 'w-[140px]',
    selection: 'w-[44px]',
    report: 'w-[130px]',
  },
  responsive: {
    table: 'issue-pain-table-responsive min-w-0',
    issue: 'w-[15%]',
    assignee: 'w-[10%]',
    issueState: 'w-[8%]',
    priority: 'w-[9%]',
    score: 'w-[6%]',
    reason: 'w-[10%]',
    evidence: 'w-[13%]',
    decision: 'w-[16%]',
    status: 'w-[11%]',
    action: 'w-[14%]',
    selection: 'w-[4%]',
    report: 'w-[12%]',
  },
  reportResponsive: {
    table: 'issue-pain-table-responsive min-w-0',
    issue: 'w-[20%]',
    assignee: 'w-[11%]',
    issueState: 'w-[8%]',
    priority: 'w-[10%]',
    score: 'w-[7%]',
    reason: 'w-[16%]',
    evidence: 'w-[13%]',
    decision: 'w-0',
    status: 'w-0',
    action: 'w-0',
    selection: 'w-0',
    report: 'w-[15%]',
  },
} as const;

const getPainIssueTableLayout = (responsive: boolean, showReportLink = false) =>
  responsive && showReportLink
    ? PAIN_ISSUE_TABLE_LAYOUTS.reportResponsive
    : responsive
    ? PAIN_ISSUE_TABLE_LAYOUTS.responsive
    : PAIN_ISSUE_TABLE_LAYOUTS.default;

const PAIN_MODAL_BUTTON_STYLE: React.CSSProperties = {
  height: 36,
  paddingInline: 20,
  borderRadius: 10,
  boxShadow: 'none',
};

type FinalIssueConfirmType = 'decision' | 'fix';

const useFinalIssueTransitionConfirm = (type: FinalIssueConfirmType) => {
  const [open, setOpen] = React.useState(false);
  const [remainingIssueCount, setRemainingIssueCount] = React.useState(1);
  const resolverRef = React.useRef<((confirmed: boolean) => void) | null>(null);

  const settle = React.useCallback((confirmed: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setOpen(false);
    resolve?.(confirmed);
  }, []);

  React.useEffect(
    () => () => {
      resolverRef.current?.(false);
      resolverRef.current = null;
    },
    []
  );

  const confirm = React.useCallback(
    (count = 1): Promise<boolean> =>
      new Promise((resolve) => {
        resolverRef.current?.(false);
        resolverRef.current = resolve;
        setRemainingIssueCount(count);
        setOpen(true);
      }),
    []
  );

  const modal = (
    <Modal
      open={open}
      className="issue-pain-confirm-modal"
      title={type === 'decision' ? '确认完成痛点判定？' : '确认修复完成？'}
      width={520}
      centered
      destroyOnHidden
      okText={type === 'decision' ? '确认并完成判定' : '确认并进入待复测'}
      cancelText="继续检查"
      okButtonProps={{ style: PAIN_MODAL_BUTTON_STYLE }}
      cancelButtonProps={{ style: PAIN_MODAL_BUTTON_STYLE }}
      onOk={() => settle(true)}
      onCancel={() => settle(false)}
    >
      <div className="py-2 text-sm leading-6 text-slate-600">
        {type === 'decision' ? (
          <>
            本次将完成
            {remainingIssueCount > 1
              ? `最后 ${remainingIssueCount} 个 Issue`
              : '最后一个 Issue'}
            的判定。提交后，本痛点将结束待确认阶段：存在有效 Issue 后，有效
            Issue 可继续修复和复测；判定为否需由
            <strong className="mx-0.5 font-semibold">开源能力组</strong>
            审核通过后生效。请确认已核对全部 Issue。
          </>
        ) : (
          <>
            本次将完成
            {remainingIssueCount > 1
              ? `最后 ${remainingIssueCount} 个 Issue`
              : '最后一个 Issue'}
            的修复。提交后，所有有效 Issue
            均已修复，痛点将自动进入“已修复待复测”。提交后可单个或批量发起复测，也可等待后续报告自动复测。请确认修复情况无误。
          </>
        )}
      </div>
      <style jsx global>{`
        .issue-pain-confirm-modal .ant-modal-content {
          overflow: hidden;
          border-radius: 16px !important;
        }
        .issue-pain-confirm-modal .ant-modal-footer .ant-btn {
          border-radius: 10px !important;
          box-shadow: none !important;
        }
      `}</style>
    </Modal>
  );

  return { confirm, modal };
};

export const useFinalIssueDecisionConfirm = () =>
  useFinalIssueTransitionConfirm('decision');

const useFinalIssueFixConfirm = () => useFinalIssueTransitionConfirm('fix');

/** antd 的 disabled 按钮不触发鼠标事件，用 span 包裹让 Tooltip 正常显示置灰原因。 */
const withDisabledTooltip = (node: React.ReactNode, reason?: string | null) =>
  reason ? (
    <Tooltip title={reason}>
      <span className="inline-flex">{node}</span>
    </Tooltip>
  ) : (
    node
  );

/** 单个 Issue 被重跑锁定时，行内重跑与人工修复入口的置灰原因。 */
const LOCKED_ISSUE_RERUN_REASON = '该 Issue 已有重跑任务，完成后可再次发起';
const LOCKED_ISSUE_MANUAL_REASON =
  '该 Issue 已有重跑任务，完成前不能人工修改修复状态';

const getUndecidedIssueNumbers = (tracking?: IssuePainTracking): string[] =>
  (tracking?.activeIssues ?? [])
    .filter(isIssueUndecided)
    .map((issue) => issue.number);

const selectionCompletesDecision = (
  undecidedNumbers: string[],
  selectedNumbers: Set<string>
): boolean =>
  undecidedNumbers.length > 0 &&
  undecidedNumbers.every((number) => selectedNumbers.has(number));

const getBatchDecisionConfirmation = (
  valid: boolean,
  selectedCount: number,
  completesDecision: boolean
) => ({
  title: completesDecision ? '确认完成痛点判定？' : '批量判定确认',
  description: completesDecision
    ? '本次提交将完成全部 Issue 判定，痛点会立即根据判定结果进入下一状态。请确认已核对全部 Issue。'
    : `将把已选的 ${selectedCount} 个 Issue 判定为“${
        valid ? '是（有效问题）' : '否（非有效问题）'
      }”，确认提交吗？`,
});

export const InvalidDecisionReasonModal: React.FC<{
  open: boolean;
  subject: string;
  initialReason?: string;
  completesDecision: boolean;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => Promise<boolean>;
}> = ({
  open,
  subject,
  initialReason = '',
  completesDecision,
  submitting,
  onCancel,
  onConfirm,
}) => {
  const [reason, setReason] = React.useState(initialReason);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    if (open) {
      setReason(initialReason);
      setError('');
    }
  }, [initialReason, open]);

  const submit = async () => {
    const normalizedReason = reason.trim();
    if (!normalizedReason) {
      setError('请输入判断原因');
      return;
    }
    await onConfirm(normalizedReason);
  };

  return (
    <Modal
      open={open}
      className="issue-pain-decision-modal"
      title="判定为非有效问题"
      width={480}
      centered
      destroyOnClose
      okText="提交审核"
      cancelText="取消"
      confirmLoading={submitting}
      styles={{
        content: { borderRadius: 16, overflow: 'hidden' },
      }}
      okButtonProps={{ style: PAIN_MODAL_BUTTON_STYLE }}
      cancelButtonProps={{ style: PAIN_MODAL_BUTTON_STYLE }}
      onOk={() => void submit()}
      onCancel={onCancel}
    >
      <div className="space-y-3 pt-2">
        <div className="text-sm text-slate-600">{subject}</div>
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-700">
          {completesDecision ? '本次提交将完成当前痛点的 Issue 判定。' : ''}
          非有效判定需由
          <strong className="mx-0.5 font-semibold">开源能力组</strong>
          审核通过后生效，审核期间痛点保留在待确认状态。
        </div>
        <div>
          <div className="mb-2 text-sm font-medium text-slate-700">
            判断原因 <span className="text-rose-500">*</span>
          </div>
          <div className="pb-5">
            <Input.TextArea
              value={reason}
              rows={4}
              maxLength={200}
              showCount
              autoFocus
              className="issue-pain-decision-modal-reason !border-slate-200"
              placeholder="请输入判断原因"
              onChange={(event) => {
                setReason(event.target.value);
                if (error) setError('');
              }}
            />
          </div>
          {error ? (
            <div className="mt-1 text-xs text-rose-500">{error}</div>
          ) : null}
        </div>
      </div>
      <style jsx global>{`
        .issue-pain-decision-modal .ant-modal-content {
          overflow: hidden;
          border-radius: 16px !important;
        }
        .issue-pain-decision-modal
          .issue-pain-decision-modal-reason.ant-input-affix-wrapper,
        .issue-pain-decision-modal .issue-pain-decision-modal-reason.ant-input {
          border-radius: 10px !important;
        }
        .issue-pain-decision-modal
          .issue-pain-decision-modal-reason.ant-input-affix-wrapper
          > textarea.ant-input {
          border-radius: 10px !important;
        }
        .issue-pain-decision-modal .ant-modal-footer .ant-btn {
          border-radius: 10px !important;
          box-shadow: none !important;
        }
      `}</style>
    </Modal>
  );
};

export type PainIssueDecisionDraft = {
  valid?: boolean;
  reason?: string;
};

type PainIssueTableProps = {
  issues: IssueReportPainIssue[];
  tracking?: IssuePainTracking;
  pagination?: boolean;
  responsive?: boolean;
  operationsOnly?: boolean;
  renderReportLink?: (issue: IssueReportPainIssue) => React.ReactNode;
  decisions?: Record<string, PainIssueDecisionDraft>;
  onDecisionsChange?: (
    decisions: Record<string, PainIssueDecisionDraft>
  ) => void;
  onTrackingAction?: (
    payload: Omit<IssuePainTrackingActionPayload, 'community'>
  ) => Promise<IssuePainTracking>;
  onRerun?: (issueNumbers: string[], operator: string) => Promise<void>;
  /** 重跑入口置灰的具体原因；为空表示可发起。悬停时通过 Tooltip 展示。 */
  rerunDisabledReason?: string | null;
  lockedIssueNumbers?: string[];
  /** 点击“该 Issue 重跑中”标签时打开重跑记录弹窗。 */
  onOpenRerunRecords?: () => void;
};

/**
 * 待确认阶段的行内即时判定控件：普通判定直接提交，最后一个未判定 Issue
 * 提交前进行二次确认；
 * 判定为"否"后展示判断原因输入框，可随时补充，回车或失焦自动保存。
 * 每次提交前统一校验表格右上角的共享提交人输入框。
 */
const IssueDecisionControl: React.FC<{
  decided: {
    valid: boolean | null;
    reason?: string | null;
    decidedBy?: string | null;
    decidedAt?: string | null;
  };
  issueNumber: string;
  operator: string;
  requiresCompletionConfirm?: boolean;
  onOperatorInvalid: (message: string) => void;
  onSubmit: (valid: boolean, reason?: string) => Promise<unknown>;
}> = ({
  decided,
  issueNumber,
  operator,
  requiresCompletionConfirm = false,
  onOperatorInvalid,
  onSubmit,
}) => {
  const [reasonDraft, setReasonDraft] = React.useState(decided.reason ?? '');
  const [submitting, setSubmitting] = React.useState(false);
  const [invalidReasonOpen, setInvalidReasonOpen] = React.useState(false);
  const finalDecisionConfirm = useFinalIssueDecisionConfirm();

  React.useEffect(() => {
    setReasonDraft(decided.reason ?? '');
  }, [decided.reason]);

  const validateCurrentOperator = () => {
    const validation = validateOperator(operator);
    if (validation) {
      onOperatorInvalid(validation);
      return false;
    }
    return true;
  };

  const submitDecision = async (valid: boolean, reason?: string) => {
    if (requiresCompletionConfirm && !(await finalDecisionConfirm.confirm())) {
      return false;
    }
    setSubmitting(true);
    try {
      await onSubmit(valid, reason?.trim() || undefined);
      return true;
    } catch {
      return false; // 页面级 action handler 已展示错误信息
    } finally {
      setSubmitting(false);
    }
  };

  const decideValid = async () => {
    if (!validateCurrentOperator()) return false;
    return submitDecision(true);
  };

  const requestInvalidDecision = () => {
    if (!validateCurrentOperator()) return;
    setInvalidReasonOpen(true);
  };

  // 判定为"否"后补充/修改判断原因：值发生变化时才提交。
  const saveReason = async () => {
    const next = reasonDraft.trim();
    if (next === (decided.reason ?? '').trim()) return;
    if (!validateCurrentOperator()) return;
    await submitDecision(false, next);
  };

  const segmentClass = (active: boolean, tone: 'emerald' | 'rose') =>
    `inline-flex h-6 min-w-12 cursor-pointer items-center justify-center gap-1 rounded-md border px-2 py-0 text-[11px] font-medium leading-5 transition-colors disabled:cursor-not-allowed ${
      active
        ? tone === 'emerald'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
          : 'border-rose-200 bg-rose-50 text-rose-600'
        : 'border-transparent bg-transparent text-slate-500 hover:bg-white hover:text-slate-700'
    }`;

  const decidedTooltip =
    decided.valid === null ? null : (
      <div className="space-y-1 text-[12px] leading-5 text-slate-600">
        <div>
          判定人：
          <span className="font-medium">{decided.decidedBy || '—'}</span>
        </div>
        <div>
          判定时间：
          <span className="font-medium">
            {formatTrackingTime(decided.decidedAt) || '—'}
          </span>
        </div>
        {decided.valid === false && decided.reason ? (
          <div>
            判断原因：<span className="font-medium">{decided.reason}</span>
          </div>
        ) : null}
      </div>
    );

  const segments = (
    <div className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100/80 p-0.5">
      <button
        type="button"
        disabled={submitting}
        className={segmentClass(decided.valid === true, 'emerald')}
        onClick={() => void decideValid()}
      >
        <CheckOutlined className="text-[10px]" />是
      </button>
      <button
        type="button"
        disabled={submitting}
        className={segmentClass(decided.valid === false, 'rose')}
        onClick={requestInvalidDecision}
      >
        <CloseOutlined className="text-[10px]" />否
      </button>
    </div>
  );

  return (
    <>
      <div className="flex w-full flex-col items-start gap-1">
        {decidedTooltip ? (
          <Tooltip
            title={decidedTooltip}
            placement="topLeft"
            color="#ffffff"
            overlayInnerStyle={{ padding: 10 }}
          >
            {segments}
          </Tooltip>
        ) : (
          segments
        )}
        {decided.valid === false ? (
          <Input
            size="small"
            className="issue-pain-decision-reason !h-6 !w-full !border-slate-200 !bg-white !px-2 !text-[11px] focus:!border-sky-300 focus:!shadow-none"
            value={reasonDraft}
            maxLength={200}
            placeholder="判断原因"
            disabled={submitting}
            onChange={(event) => setReasonDraft(event.target.value)}
            onPressEnter={() => void saveReason()}
            onBlur={() => void saveReason()}
          />
        ) : null}
      </div>
      <InvalidDecisionReasonModal
        open={invalidReasonOpen}
        subject={`Issue #${issueNumber}`}
        initialReason={reasonDraft}
        completesDecision={requiresCompletionConfirm}
        submitting={submitting}
        onCancel={() => setInvalidReasonOpen(false)}
        onConfirm={async (reason) => {
          const success = await submitDecision(false, reason);
          if (success) {
            setReasonDraft(reason);
            setInvalidReasonOpen(false);
          }
          return success;
        }}
      />
      {finalDecisionConfirm.modal}
    </>
  );
};

/**
 * 状态流转后的判断原因补充输入：放在状态列"非有效问题"标签下方，
 * 回车或失焦保存（值变化才提交），提交前校验共享提交人。
 */
const PostDecisionReasonInput: React.FC<{
  reason?: string | null;
  operator: string;
  onOperatorInvalid: (message: string) => void;
  onSubmit: (reason?: string) => Promise<unknown>;
}> = ({ reason, operator, onOperatorInvalid, onSubmit }) => {
  const [draft, setDraft] = React.useState(reason ?? '');
  const [error, setError] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    setDraft(reason ?? '');
  }, [reason]);

  const save = async () => {
    const validation = validateOperator(operator);
    if (validation) {
      onOperatorInvalid(validation);
      setError(validation);
      return;
    }
    const next = draft.trim();
    if (next === (reason ?? '').trim()) return;
    setSubmitting(true);
    setError('');
    try {
      await onSubmit(next || undefined);
    } catch {
      // 页面级 action handler 已展示错误信息
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <Input
        size="small"
        className="issue-pain-decision-reason !h-6 !w-full !border-slate-200 !bg-white !px-2 !text-[11px] focus:!border-sky-300 focus:!shadow-none"
        value={draft}
        maxLength={200}
        placeholder="判断原因"
        disabled={submitting}
        onChange={(event) => {
          setDraft(event.target.value);
          if (error) setError('');
        }}
        onPressEnter={() => void save()}
        onBlur={() => void save()}
      />
      {error ? (
        <div className="mt-1 text-[10px] text-rose-500">{error}</div>
      ) : null}
    </div>
  );
};

type ActiveTrackingIssue = IssuePainTracking['activeIssues'][number];

const InvalidReviewInfo: React.FC<{ issue: ActiveTrackingIssue }> = ({
  issue,
}) => {
  const review = issue.invalid_review;
  if (!review) return null;
  return (
    <Tooltip
      title={
        <div>
          判断理由：{review.reason}
          <br />
          审核人：{review.reviewed_by || '—'}
          <br />
          审核意见：{review.review_reason || '—'}
        </div>
      }
    >
      <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-700">
        {review.status === 'pending'
          ? '非有效判定待审核'
          : review.status === 'rejected'
          ? '审核未通过，请重新判定'
          : '审核通过'}
      </span>
    </Tooltip>
  );
};
type TrackingActionHandler = NonNullable<
  PainIssueTableProps['onTrackingAction']
>;

const IssueAssigneeCell: React.FC<{ assignees?: string[] }> = ({
  assignees,
}) => {
  const text = assignees?.join('、') || '—';
  return (
    <td className="border-b border-slate-100 px-3 py-2.5 text-[11px] leading-5 text-slate-600">
      <Tooltip
        title={text === '—' ? '报告未提供可确认的责任人' : text}
        placement="topLeft"
      >
        <div className="line-clamp-2 break-all">{text}</div>
      </Tooltip>
    </td>
  );
};

const IssueSummaryCells: React.FC<{ issue: IssueReportPainIssue }> = ({
  issue,
}) => {
  const rawIssueScore: unknown = issue.score;
  const hasIssueScore =
    rawIssueScore !== null &&
    rawIssueScore !== undefined &&
    rawIssueScore !== '' &&
    Number.isFinite(Number(rawIssueScore));
  const issueTone = hasIssueScore ? getScoreTone(Number(rawIssueScore)) : null;
  const issuePriority = resolvePainIssuePriority(issue.priority, rawIssueScore);
  const priorityMeta = getPainIssuePriorityMeta(issuePriority);
  const sortedEvidence = sortEvidenceByTime(issue.evidence);
  const advice = issue.advice?.trim();
  return (
    <>
      <td className="border-b border-slate-100 px-3 py-2.5">
        <a
          href={resolveIssueUrl(issue.url)}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1 font-semibold ${
            resolveIssueUrl(issue.url)
              ? 'text-blue-600 hover:underline'
              : 'text-slate-600'
          }`}
        >
          <LinkOutlined className="text-[11px]" />#{issue.number}
        </a>
        <Tooltip title={issue.title} placement="topLeft">
          <div className="mt-1 line-clamp-2 break-words leading-5 text-slate-600">
            {issue.title}
          </div>
        </Tooltip>
      </td>
      <IssueAssigneeCell assignees={issue.assignees} />
      <td className="border-b border-slate-100 px-2 py-2.5 text-center">
        {issue.issue_state ? (
          <span
            className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] ${
              issue.issue_state === 'closed'
                ? 'border-slate-200 bg-slate-50 text-slate-500'
                : 'border-green-200 bg-green-50 text-green-700'
            }`}
          >
            {issue.issue_state === 'closed' ? '已关闭' : '开启中'}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        )}
        <Tooltip
          title={
            <div>
              <div>
                状态更新时间：
                {issue.issue_state_updated_at
                  ? new Date(issue.issue_state_updated_at).toLocaleString(
                      'zh-CN',
                      { hour12: false }
                    )
                  : '暂无上传时间'}
              </div>
              <div>
                以上状态来自报告上传时的数据，并非实时状态；后续 Issue
                状态可能变化，页面不会实时同步，请以平台最新状态为准。
              </div>
            </div>
          }
        >
          <InfoCircleOutlined
            aria-label="Issue 状态更新时间说明"
            className="ml-1 cursor-help text-[12px] text-slate-400"
          />
        </Tooltip>
      </td>
      <td className="border-b border-slate-100 px-2 py-2.5 text-center">
        {priorityMeta ? (
          <Tooltip
            title={`${priorityMeta.description}（${priorityMeta.minScore}–${priorityMeta.maxScore} 分）`}
          >
            <span
              className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${priorityMeta.badgeClass}`}
            >
              {priorityMeta.label}
            </span>
          </Tooltip>
        ) : (
          <span className="text-slate-400">—</span>
        )}
      </td>
      <td className="border-b border-slate-100 px-3 py-2.5 text-center">
        {issueTone ? (
          <span
            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${issueTone.badge}`}
          >
            {Number(rawIssueScore)}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        )}
      </td>
      <td className="border-b border-slate-100 px-3 py-2.5 align-top leading-5 text-slate-600">
        <Tooltip
          title={
            <div className="w-[420px] max-w-[72vw] space-y-2">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                  低分原因
                </span>
                <div className="min-w-0 whitespace-pre-wrap break-words text-[12px] leading-5 text-slate-700">
                  {issue.reason || '—'}
                </div>
              </div>
              {advice ? (
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 shrink-0 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                    改进建议
                  </span>
                  <div className="min-w-0 whitespace-pre-wrap break-words text-[12px] leading-5 text-slate-700">
                    {advice}
                  </div>
                </div>
              ) : null}
            </div>
          }
          placement="topLeft"
          trigger={['hover', 'focus']}
          color="#ffffff"
          overlayStyle={{ maxWidth: 480 }}
          overlayInnerStyle={{ padding: 12 }}
        >
          <div className="line-clamp-2 break-words" tabIndex={0}>
            {issue.reason || '—'}
          </div>
        </Tooltip>
      </td>
      <td className="border-b border-slate-100 px-3 py-2.5 align-top">
        {sortedEvidence.length ? (
          <Tooltip
            title={
              <div className="w-[620px] max-w-[80vw] space-y-2">
                {sortedEvidence.map((ev, index) => {
                  const meta = getEvidenceMeta(ev.type);
                  return (
                    <div
                      key={`${ev.type}-tooltip-${index}`}
                      className="grid grid-cols-[120px_58px_100px_minmax(0,1fr)] items-start gap-2"
                    >
                      <span className="inline-flex h-5 items-center justify-end whitespace-nowrap text-right font-mono text-[10px] tabular-nums leading-5 text-slate-400">
                        {formatEvidenceTime(ev.time)}
                      </span>
                      <span
                        className={`mt-0.5 inline-flex w-full justify-center rounded px-1.5 py-0.5 text-center text-[10px] font-semibold ${meta.cls}`}
                      >
                        {meta.label}
                      </span>
                      <span className="min-w-0 truncate whitespace-nowrap text-[12px] font-semibold leading-5 text-slate-500">
                        {getEvidenceActorName(ev.actor)
                          ? `${getEvidenceActorName(ev.actor)}：`
                          : '—'}
                      </span>
                      <div className="min-w-0 break-words text-[12px] leading-5 text-slate-700">
                        {ev.text}
                      </div>
                    </div>
                  );
                })}
              </div>
            }
            placement="topLeft"
            color="#ffffff"
            overlayStyle={{ maxWidth: 680 }}
            overlayInnerStyle={{ padding: 12 }}
          >
            <div className="h-11 overflow-hidden">
              <ul className="space-y-1">
                {sortedEvidence.slice(0, 2).map((ev, index) => {
                  const meta = getEvidenceMeta(ev.type);
                  return (
                    <li
                      key={`${ev.type}-${index}`}
                      className="flex h-5 min-w-0 items-start gap-1.5 overflow-hidden"
                    >
                      <span className="mt-0.5 w-[72px] shrink-0 whitespace-nowrap text-right font-mono text-[9px] tabular-nums leading-5 text-slate-400">
                        {formatEvidenceTime(ev.time, true)}
                      </span>
                      <span
                        className={`mt-0.5 inline-flex w-[44px] shrink-0 justify-center rounded px-1 py-0.5 text-center text-[10px] font-semibold ${meta.cls}`}
                      >
                        {meta.label}
                      </span>
                      <span className="min-w-0 flex-1 truncate leading-5 text-slate-600">
                        {getEvidenceActorName(ev.actor) ? (
                          <span className="font-medium text-slate-500">
                            {getEvidenceActorName(ev.actor)}：
                          </span>
                        ) : null}
                        {ev.url ? (
                          <a
                            href={ev.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline"
                          >
                            {ev.text}
                          </a>
                        ) : (
                          ev.text
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Tooltip>
        ) : (
          <span className="text-slate-400">—</span>
        )}
      </td>
    </>
  );
};

const DecisionTooltipContent: React.FC<{ issue: ActiveTrackingIssue }> = ({
  issue,
}) => (
  <div className="space-y-1 text-[12px] leading-5 text-slate-600">
    <div>
      操作人：<span className="font-medium">{issue.decided_by || '—'}</span>
    </div>
    <div>
      操作时间：
      <span className="font-medium">
        {formatTrackingTime(issue.decided_at)}
      </span>
    </div>
    {issue.valid === false && issue.invalid_review?.status === 'approved' && (
      <>
        <div className="text-emerald-600">审核通过</div>
        <div>审核人：{issue.invalid_review.reviewed_by || '—'}</div>
        <div>
          审核时间：{formatTrackingTime(issue.invalid_review.reviewed_at)}
        </div>
        {issue.invalid_review.review_reason && (
          <div>审核意见：{issue.invalid_review.review_reason}</div>
        )}
      </>
    )}
  </div>
);

const InvalidDecisionWithdrawal: React.FC<{
  issue?: ActiveTrackingIssue;
  tracking?: IssuePainTracking;
  onAction?: TrackingActionHandler;
  operator: string;
  disabled?: boolean;
}> = ({ issue, tracking, onAction, operator, disabled }) => {
  if (
    !issue ||
    issue.synthetic ||
    tracking?.trackingType !== 'fix' ||
    !onAction
  )
    return null;
  if (issue.valid !== false && !isIssueAwaitingReview(issue)) return null;
  return (
    <IssueValidityButton
      tracking={tracking}
      issueNumbers={[issue.number]}
      valid={false}
      onAction={onAction}
      operator={operator}
      disabled={disabled}
      withdrawal={{
        reviewId: issue.invalid_review?.id,
        wasEffective: issue.valid === false,
      }}
    />
  );
};

type DecisionCellProps = {
  issue: IssueReportPainIssue;
  activeIssue?: ActiveTrackingIssue;
  show: boolean;
  draftMode: boolean;
  decisions?: Record<string, PainIssueDecisionDraft>;
  onDecisionsChange?: PainIssueTableProps['onDecisionsChange'];
  updateDecisions: (numbers: string[], update: PainIssueDecisionDraft) => void;
  tracking?: IssuePainTracking;
  onTrackingAction?: TrackingActionHandler;
  operator: string;
  requiresCompletionConfirm: boolean;
  onOperatorInvalid: (message: string) => void;
  manualDisabledReason?: string | null;
};

const IssueDecisionCell: React.FC<DecisionCellProps> = ({
  issue,
  activeIssue,
  show,
  draftMode,
  decisions,
  onDecisionsChange,
  updateDecisions,
  tracking,
  onTrackingAction,
  operator,
  requiresCompletionConfirm,
  onOperatorInvalid,
  manualDisabledReason,
}) => {
  if (!show) return null;
  const withdrawal = (
    <InvalidDecisionWithdrawal
      issue={activeIssue}
      tracking={tracking}
      onAction={onTrackingAction}
      operator={operator}
      disabled={Boolean(manualDisabledReason)}
    />
  );
  if (activeIssue?.invalid_review?.status === 'pending') {
    return (
      <td className="border-b border-slate-100 px-3 py-2.5">
        <div className="flex flex-col items-start gap-1">
          <InvalidReviewInfo issue={activeIssue} />
          {withdrawal}
        </div>
      </td>
    );
  }
  if (!draftMode && tracking && onTrackingAction) {
    return (
      <td className="border-b border-slate-100 px-3 py-2.5">
        {activeIssue ? (
          <IssueDecisionControl
            issueNumber={issue.number}
            decided={{
              valid: activeIssue.valid ?? null,
              reason: activeIssue.decision_reason,
              decidedBy: activeIssue.decided_by,
              decidedAt: activeIssue.decided_at,
            }}
            operator={operator}
            requiresCompletionConfirm={requiresCompletionConfirm}
            onOperatorInvalid={onOperatorInvalid}
            onSubmit={(valid, reason) =>
              onTrackingAction({
                trackingKey: tracking.trackingKey,
                type: 'decide_issue',
                operator: operator.trim(),
                issueNumber: issue.number,
                valid,
                reason,
              })
            }
          />
        ) : (
          <span className="text-[11px] text-slate-300">—</span>
        )}
        {activeIssue?.valid == null &&
          activeIssue?.invalid_review?.status === 'rejected' && (
            <div className="mt-2 leading-4">
              <InvalidReviewInfo issue={activeIssue} />
            </div>
          )}
        {withdrawal}
      </td>
    );
  }
  if (!decisions || !onDecisionsChange) return null;
  const decision = decisions[issue.number];
  return (
    <td className="border-b border-slate-100 px-3 py-2.5">
      <div className="space-y-2">
        <div className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100/80 p-0.5">
          <button
            type="button"
            className={`inline-flex h-6 min-w-12 items-center justify-center gap-1 rounded-md border px-2 py-0 text-[11px] font-medium leading-5 transition-colors ${
              decision?.valid === true
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-transparent bg-transparent text-slate-500 hover:bg-white hover:text-slate-700'
            }`}
            onClick={() => updateDecisions([issue.number], { valid: true })}
          >
            <CheckOutlined className="text-[10px]" />是
          </button>
          <button
            type="button"
            className={`inline-flex h-6 min-w-12 items-center justify-center gap-1 rounded-md border px-2 py-0 text-[11px] font-medium leading-5 transition-colors ${
              decision?.valid === false
                ? 'border-rose-200 bg-rose-50 text-rose-600'
                : 'border-transparent bg-transparent text-slate-500 hover:bg-white hover:text-slate-700'
            }`}
            onClick={() => updateDecisions([issue.number], { valid: false })}
          >
            <CloseOutlined className="text-[10px]" />否
          </button>
        </div>
        {decision?.valid === false ? (
          <Input
            size="small"
            className="issue-pain-decision-reason !h-7 !w-full !border-slate-200 !bg-slate-50/60 !px-2.5 focus:!border-sky-300 focus:!shadow-none"
            maxLength={200}
            value={decision.reason ?? ''}
            placeholder="判断原因"
            onChange={(event) =>
              updateDecisions([issue.number], {
                valid: false,
                reason: event.target.value,
              })
            }
          />
        ) : null}
      </div>
    </td>
  );
};

const IssueStatusCell: React.FC<{
  show: boolean;
  activeIssue?: ActiveTrackingIssue;
  tracking?: IssuePainTracking;
  onTrackingAction?: TrackingActionHandler;
  operator: string;
  issueNumber: string;
  onOperatorInvalid: (message: string) => void;
}> = ({
  show,
  activeIssue,
  tracking,
  onTrackingAction,
  operator,
  issueNumber,
  onOperatorInvalid,
}) => {
  if (!show) return null;
  if (!activeIssue) {
    return (
      <td className="border-b border-slate-100 px-3 py-2.5">
        <span className="text-[11px] text-slate-400">历史 Issue</span>
      </td>
    );
  }
  if (activeIssue.invalid_review?.status === 'pending') {
    return (
      <td className="border-b border-slate-100 px-3 py-2.5">
        <InvalidReviewInfo issue={activeIssue} />
      </td>
    );
  }
  if (activeIssue.valid === false) {
    return (
      <td className="border-b border-slate-100 px-3 py-2.5">
        <div className="space-y-1 text-[11px]">
          <Tooltip
            title={<DecisionTooltipContent issue={activeIssue} />}
            placement="topLeft"
            color="#ffffff"
            overlayInnerStyle={{ padding: 10 }}
          >
            <span className="inline-flex shrink-0 cursor-help items-center whitespace-nowrap rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-semibold leading-4 text-rose-600">
              非有效问题
            </span>
          </Tooltip>
          {tracking && onTrackingAction ? (
            <PostDecisionReasonInput
              reason={activeIssue.decision_reason}
              operator={operator}
              onOperatorInvalid={onOperatorInvalid}
              onSubmit={(reason) =>
                onTrackingAction({
                  trackingKey: tracking.trackingKey,
                  type: 'decide_issue',
                  operator: operator.trim(),
                  issueNumber,
                  valid: false,
                  reason,
                })
              }
            />
          ) : activeIssue.decision_reason ? (
            <Tooltip title={activeIssue.decision_reason}>
              <div className="line-clamp-2 text-slate-500">
                {activeIssue.decision_reason}
              </div>
            </Tooltip>
          ) : null}
        </div>
      </td>
    );
  }
  return (
    <td className="border-b border-slate-100 px-3 py-2.5">
      {activeIssue.valid === true ? (
        <Tooltip
          title={<DecisionTooltipContent issue={activeIssue} />}
          placement="topLeft"
          color="#ffffff"
          overlayInnerStyle={{ padding: 10 }}
        >
          <span className="inline-flex cursor-help rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-600">
            有效问题
          </span>
        </Tooltip>
      ) : (
        <span className="text-[11px] text-slate-400">未判定</span>
      )}
    </td>
  );
};

/**
 * Issue 是否可发起复测：
 * - 质量类痛点完成修复后可发起复测；效率类无管理操作。
 * - 状态 3（已修复待复测）：复测尚未通过的 Issue 可再次发起复测。
 */
const isRerunEligible = (
  tracking: IssuePainTracking | undefined,
  issue: ActiveTrackingIssue
) => {
  if (
    tracking?.trackingType !== 'fix' ||
    issue.valid !== true ||
    isIssueAwaitingReview(issue) ||
    issue.retest_status === 'passed'
  )
    return false;
  if (getIssueProcessingStatus(tracking) === IssuePainTrackingStatus.TRACKING) {
    return issue.fixed === true;
  }
  return (
    getIssueProcessingStatus(tracking) ===
    IssuePainTrackingStatus.FIXED_PENDING_RETEST
  );
};

/** 复测结果的轻量状态标识（状态点 + 文字），与操作按钮保持视觉层级差异。 */
const RetestStatusBadge: React.FC<{ issue?: ActiveTrackingIssue }> = ({
  issue,
}) => {
  if (
    !issue ||
    (issue.retest_status !== 'passed' && issue.retest_status !== 'failed')
  )
    return null;
  const passed = issue.retest_status === 'passed';
  return (
    <Tooltip
      title={`操作人：${
        issue.retested_by || 'system'
      }；时间：${formatTrackingTime(issue.retested_at)}`}
    >
      <span
        className={`inline-flex shrink-0 cursor-default items-center gap-1 whitespace-nowrap py-1.5 text-[11px] font-medium ${
          passed ? 'text-emerald-600' : 'text-rose-500'
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            passed ? 'bg-emerald-500' : 'bg-rose-500'
          }`}
        />
        {passed ? '复测通过' : '复测未通过'}
      </span>
    </Tooltip>
  );
};

const IssueActionCell: React.FC<{
  show: boolean;
  activeIssue?: ActiveTrackingIssue;
  displayIssue?: ActiveTrackingIssue;
  tracking?: IssuePainTracking;
  onTrackingAction?: TrackingActionHandler;
  operator: string;
  requiresCompletionConfirm: boolean;
  onConfirmCompletion: () => Promise<boolean>;
  onOperatorInvalid: (message: string) => void;
  onRerun?: PainIssueTableProps['onRerun'];
  rerunDisabledReason?: string | null;
  manualDisabledReason?: string | null;
  onOpenRerunRecords?: () => void;
}> = ({
  show,
  activeIssue,
  displayIssue,
  tracking,
  onTrackingAction,
  operator,
  requiresCompletionConfirm,
  onConfirmCompletion,
  onOperatorInvalid,
  onRerun,
  rerunDisabledReason,
  manualDisabledReason,
  onOpenRerunRecords,
}) => {
  if (!show) return null;
  // 已复测通过的 Issue 流程已闭环，不再提供有效性改判入口。
  const validityAction =
    activeIssue &&
    isIssueValidityActionable(activeIssue) &&
    tracking &&
    onTrackingAction ? (
      <IssueValidityButton
        tracking={tracking}
        issueNumbers={[activeIssue.number]}
        valid={activeIssue.valid === false}
        operator={operator}
        onAction={onTrackingAction}
        disabled={Boolean(manualDisabledReason)}
      />
    ) : null;
  const fixActionable =
    activeIssue &&
    isIssueRepairActionable(activeIssue) &&
    tracking &&
    onTrackingAction &&
    [
      IssuePainTrackingStatus.TRACKING,
      IssuePainTrackingStatus.FIXED_PENDING_RETEST,
    ].includes(getIssueProcessingStatus(tracking) ?? tracking.status);
  const rerunEligible = Boolean(
    activeIssue &&
      activeIssue.valid === true &&
      tracking &&
      onRerun &&
      isRerunEligible(tracking, activeIssue)
  );
  const hasRetestResult =
    displayIssue?.retest_status === 'passed' ||
    displayIssue?.retest_status === 'failed';
  const run = () => {
    const validation = validateOperator(operator);
    if (validation) {
      onOperatorInvalid(validation);
      return;
    }
    if (activeIssue && onRerun) {
      void onRerun([activeIssue.number], operator.trim()).catch(
        () => undefined
      );
    }
  };
  const rerunButton = (
    <button
      type="button"
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-700 transition-colors hover:border-sky-300 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
      disabled={Boolean(rerunDisabledReason)}
      onClick={run}
    >
      <ReloadOutlined />
      发起复测
    </button>
  );
  return (
    <td className="border-b border-slate-100 px-3 py-2.5">
      {fixActionable || rerunEligible || hasRetestResult ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {manualDisabledReason ? (
            <Tooltip
              title={
                onOpenRerunRecords
                  ? `${manualDisabledReason}（点击查看重跑记录）`
                  : manualDisabledReason
              }
            >
              <button
                type="button"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-[11px] font-semibold text-violet-700 transition-colors hover:border-violet-300 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={!onOpenRerunRecords}
                onClick={onOpenRerunRecords}
              >
                <ReloadOutlined />该 Issue 已加入重跑
              </button>
            </Tooltip>
          ) : null}
          <RetestStatusBadge issue={displayIssue} />
          {fixActionable &&
          tracking.trackingType === 'fix' &&
          !manualDisabledReason
            ? withDisabledTooltip(
                <IssueFixButton
                  tracking={tracking}
                  issue={activeIssue}
                  onAction={onTrackingAction}
                  compact
                  operator={operator}
                  onOperatorInvalid={onOperatorInvalid}
                  beforeMarkFixed={
                    requiresCompletionConfirm ? onConfirmCompletion : undefined
                  }
                  disabled={Boolean(manualDisabledReason)}
                />,
                manualDisabledReason
              )
            : null}
          {rerunEligible && !manualDisabledReason
            ? withDisabledTooltip(rerunButton, rerunDisabledReason)
            : null}
        </div>
      ) : validityAction || isIssueAwaitingReview(activeIssue) ? null : (
        <span className="text-[11px] text-slate-300">—</span>
      )}
      {validityAction}
      <InvalidDecisionWithdrawal
        issue={activeIssue}
        tracking={tracking}
        onAction={onTrackingAction}
        operator={operator}
        disabled={Boolean(manualDisabledReason)}
      />
    </td>
  );
};

const IssueSelectionCell: React.FC<{
  show: boolean;
  disabled: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ show, disabled, checked, onChange }) => {
  if (!show) return null;
  return (
    <td className="border-b border-slate-100 px-3 py-2.5 text-center">
      <Checkbox
        disabled={disabled}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </td>
  );
};

type PainIssueTableRowProps = {
  issue: IssueReportPainIssue;
  activeIssue?: ActiveTrackingIssue;
  actionIssue?: ActiveTrackingIssue;
  showDecisionColumn: boolean;
  draftMode: boolean;
  showStatus: boolean;
  showAction: boolean;
  showSelection: boolean;
  renderReportLink?: PainIssueTableProps['renderReportLink'];
  pendingDecisionMode: boolean;
  requiresCompletionConfirm: boolean;
  requiresFixCompletionConfirm: boolean;
  onConfirmFinalFix: () => Promise<boolean>;
  decisions?: Record<string, PainIssueDecisionDraft>;
  onDecisionsChange?: PainIssueTableProps['onDecisionsChange'];
  updateDecisions: DecisionCellProps['updateDecisions'];
  tracking?: IssuePainTracking;
  onTrackingAction?: TrackingActionHandler;
  operator: string;
  selected: boolean;
  onOperatorInvalid: (message: string) => void;
  onSelectionChange: (number: string, checked: boolean) => void;
  onRerun?: PainIssueTableProps['onRerun'];
  rerunDisabledReason?: string | null;
  selectionDisabled?: boolean;
  manualDisabledReason?: string | null;
  onOpenRerunRecords?: () => void;
};

const PainIssueTableRow: React.FC<PainIssueTableRowProps> = (props) => {
  const { issue, activeIssue, actionIssue } = props;
  return (
    <tr className="align-top">
      <IssueSummaryCells issue={issue} />
      <IssueDecisionCell
        issue={issue}
        activeIssue={props.pendingDecisionMode ? actionIssue : activeIssue}
        show={props.showDecisionColumn}
        draftMode={props.draftMode}
        decisions={props.decisions}
        onDecisionsChange={props.onDecisionsChange}
        updateDecisions={props.updateDecisions}
        tracking={props.tracking}
        onTrackingAction={props.onTrackingAction}
        operator={props.operator}
        requiresCompletionConfirm={props.requiresCompletionConfirm}
        onOperatorInvalid={props.onOperatorInvalid}
        manualDisabledReason={props.manualDisabledReason}
      />
      <IssueStatusCell
        show={props.showStatus}
        activeIssue={activeIssue}
        tracking={props.tracking}
        onTrackingAction={props.onTrackingAction}
        operator={props.operator}
        issueNumber={issue.number}
        onOperatorInvalid={props.onOperatorInvalid}
      />
      <IssueActionCell
        show={props.showAction}
        activeIssue={actionIssue}
        displayIssue={activeIssue}
        tracking={props.tracking}
        onTrackingAction={props.onTrackingAction}
        operator={props.operator}
        requiresCompletionConfirm={props.requiresFixCompletionConfirm}
        onConfirmCompletion={props.onConfirmFinalFix}
        onOperatorInvalid={props.onOperatorInvalid}
        onRerun={props.onRerun}
        rerunDisabledReason={props.rerunDisabledReason}
        manualDisabledReason={props.manualDisabledReason}
        onOpenRerunRecords={props.onOpenRerunRecords}
      />
      <IssueSelectionCell
        show={props.showSelection}
        disabled={
          activeIssue?.invalid_review?.status === 'pending' ||
          (!props.draftMode &&
            (props.pendingDecisionMode
              ? !actionIssue
              : props.selectionDisabled))
        }
        checked={props.selected}
        onChange={(checked) => props.onSelectionChange(issue.number, checked)}
      />
      {props.renderReportLink ? (
        <td className="border-b border-slate-100 px-3 py-2.5 text-center">
          {props.renderReportLink(issue)}
        </td>
      ) : null}
    </tr>
  );
};

type PainIssueTableToolbarProps = {
  decisionMode: boolean;
  operationMode: boolean;
  pendingDecisionMode: boolean;
  decisions?: Record<string, PainIssueDecisionDraft>;
  issueCount: number;
  activeIssueCount: number;
  decidedCount: number;
  selectedNumbers: string[];
  operatorInputId: string;
  operator: string;
  operatorError: string;
  submitting: boolean;
  canBatchFix: boolean;
  canBatchUndo: boolean;
  showManualFixActions: boolean;
  canBatchRerun: boolean;
  rerunIssueCount: number;
  rerunLabel: string;
  /** 全局重跑置灰原因（同周期锁定/提交中）；为空表示可发起。 */
  rerunDisabledReason?: string | null;
  /** 当前选中的 Issue 里处于重跑锁定中的数量，用于提示自动跳过。 */
  lockedSelectedCount: number;
  completesPendingDecision: boolean;
  onOperatorChange: (value: string) => void;
  onUpdateDecisions: (
    numbers: string[],
    update: PainIssueDecisionDraft
  ) => void;
  onBatchAction: (type: 'mark_issues_fixed' | 'undo_issues_fixed') => void;
  onBatchDecision: (valid: boolean) => void;
  onRequestBatchInvalid: () => void;
  onBatchRerun: () => void;
};

const PainIssueTableToolbar: React.FC<PainIssueTableToolbarProps> = (props) => {
  const selectedCount = props.selectedNumbers.length;
  if (props.decisionMode) {
    const draftDecidedCount = Object.values(props.decisions ?? {}).filter(
      (item) => item.valid !== undefined
    ).length;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-3 py-2.5">
        <span className="text-xs text-slate-500">
          已判定 {draftDecidedCount}/{props.issueCount}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">
            已选 {selectedCount} 项
          </span>
          <Button
            size="small"
            className="issue-pain-bulk-button !border-emerald-200 !bg-emerald-50 !px-3 !font-medium !text-emerald-700 !shadow-none hover:!border-emerald-300 hover:!bg-emerald-100"
            disabled={!selectedCount}
            onClick={() =>
              props.onUpdateDecisions(props.selectedNumbers, { valid: true })
            }
          >
            批量设为是
          </Button>
          <Button
            size="small"
            className="issue-pain-bulk-button !border-rose-200 !bg-rose-50 !px-3 !font-medium !text-rose-600 !shadow-none hover:!border-rose-300 hover:!bg-rose-100"
            disabled={!selectedCount}
            onClick={() =>
              props.onUpdateDecisions(props.selectedNumbers, { valid: false })
            }
          >
            批量设为否
          </Button>
        </div>
      </div>
    );
  }

  const operatorField = (
    <div className="shrink-0">
      <div className="flex h-7 items-center gap-2">
        <UserOutlined
          className={props.operatorError ? 'text-rose-500' : 'text-slate-400'}
        />
        <label
          htmlFor={props.operatorInputId}
          className="shrink-0 text-xs font-medium text-slate-600"
        >
          提交人<span className="ml-0.5 text-rose-500">*</span>
        </label>
        <Input
          id={props.operatorInputId}
          size="small"
          status={props.operatorError ? 'error' : undefined}
          className={`issue-pain-batch-operator !h-7 !w-36 !bg-white !px-2.5 ${
            props.operatorError ? '!border-rose-400' : '!border-slate-200'
          }`}
          value={props.operator}
          placeholder="请输入提交人"
          maxLength={20}
          autoComplete="off"
          aria-label="提交人"
          onChange={(event) => props.onOperatorChange(event.target.value)}
        />
      </div>
      {props.operatorError ? (
        <div
          role="alert"
          className="mt-1 flex items-center justify-end gap-1 text-[11px] leading-4 text-rose-500"
        >
          <ExclamationCircleFilled className="shrink-0" />
          <span>{props.operatorError}</span>
        </div>
      ) : null}
    </div>
  );

  if (props.operationMode) {
    const allLocked =
      selectedCount > 0 && props.lockedSelectedCount === selectedCount;
    const batchFixReason = props.canBatchFix
      ? null
      : !selectedCount
      ? '请先勾选需要操作的 Issue'
      : allLocked
      ? '所选 Issue 均在重跑中，报告应用完成前不能人工修改修复状态'
      : '所选 Issue 均已标记修复，无需再次操作';
    const batchUndoReason = props.canBatchUndo
      ? null
      : !selectedCount
      ? '请先勾选需要操作的 Issue'
      : allLocked
      ? '所选 Issue 均在重跑中，报告应用完成前不能人工修改修复状态'
      : '所选 Issue 均未标记修复，无可撤销项';
    const batchRerunReason =
      props.rerunDisabledReason ??
      (!props.canBatchRerun
        ? !selectedCount
          ? '请先勾选需要操作的 Issue'
          : allLocked
          ? '所选 Issue 均在重跑中，报告应用完成后才能再次发起'
          : '所选 Issue 中没有可发起重跑的对象（I2/I3 需先完成修复；已通过复测的 Issue 不会重跑）'
        : null);
    return (
      <div className="flex flex-wrap items-center justify-end gap-3 border-b border-slate-200 bg-slate-50/70 px-3 py-2">
        <span className="mr-auto text-xs text-slate-500">
          已选 {selectedCount} 项
          {props.lockedSelectedCount
            ? `（其中 ${props.lockedSelectedCount} 项重跑中，批量操作将自动跳过）`
            : ''}
        </span>
        {operatorField}
        <div className="flex h-7 items-center gap-2">
          {props.showManualFixActions ? (
            <>
              {withDisabledTooltip(
                <Button
                  size="small"
                  className="issue-pain-bulk-button !border-sky-200 !bg-sky-50 !text-sky-700"
                  disabled={!props.canBatchFix || props.submitting}
                  loading={props.submitting}
                  onClick={() => props.onBatchAction('mark_issues_fixed')}
                >
                  批量完成修复
                </Button>,
                batchFixReason
              )}
              {withDisabledTooltip(
                <Button
                  size="small"
                  className="issue-pain-bulk-button !border-slate-200 !bg-white !text-slate-600"
                  disabled={!props.canBatchUndo || props.submitting}
                  onClick={() => props.onBatchAction('undo_issues_fixed')}
                >
                  批量撤销
                </Button>,
                batchUndoReason
              )}
            </>
          ) : null}
          {withDisabledTooltip(
            <Button
              size="small"
              icon={<ReloadOutlined />}
              className="issue-pain-bulk-button !border-violet-200 !bg-violet-50 !text-violet-700"
              disabled={
                !props.canBatchRerun ||
                Boolean(props.rerunDisabledReason) ||
                props.submitting
              }
              onClick={props.onBatchRerun}
            >
              {props.rerunLabel}
            </Button>,
            batchRerunReason
          )}
        </div>
        <RerunLimitHint count={props.rerunIssueCount} />
      </div>
    );
  }
  if (!props.pendingDecisionMode) return null;
  const validConfirmation = getBatchDecisionConfirmation(
    true,
    selectedCount,
    props.completesPendingDecision
  );
  const invalidConfirmation = getBatchDecisionConfirmation(
    false,
    selectedCount,
    props.completesPendingDecision
  );
  const validBatchButton = (
    <Button
      size="small"
      className="issue-pain-bulk-button !border-emerald-200 !bg-emerald-50 !px-3 !font-medium !text-emerald-700 !shadow-none hover:!border-emerald-300 hover:!bg-emerald-100"
      disabled={!selectedCount || props.submitting}
      loading={props.submitting}
      onClick={
        props.completesPendingDecision
          ? () => props.onBatchDecision(true)
          : undefined
      }
    >
      批量判为是
    </Button>
  );
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 border-b border-slate-200 bg-slate-50/70 px-3 py-2">
      <span className="mr-auto text-xs text-slate-500">
        已判定 {props.decidedCount}/{props.activeIssueCount} 项 · 已选{' '}
        {selectedCount} 项
      </span>
      {operatorField}
      <div className="flex h-7 items-center gap-2">
        {props.completesPendingDecision ? (
          validBatchButton
        ) : (
          <Popconfirm
            title={validConfirmation.title}
            description={validConfirmation.description}
            okText="确认"
            cancelText="取消"
            onConfirm={() => props.onBatchDecision(true)}
          >
            {validBatchButton}
          </Popconfirm>
        )}
        <Button
          size="small"
          className="issue-pain-bulk-button !border-rose-200 !bg-rose-50 !px-3 !font-medium !text-rose-600 !shadow-none hover:!border-rose-300 hover:!bg-rose-100"
          disabled={!selectedCount || props.submitting}
          loading={props.submitting}
          title={invalidConfirmation.title}
          onClick={props.onRequestBatchInvalid}
        >
          批量判为否
        </Button>
      </div>
    </div>
  );
};

const PainIssueTableHead: React.FC<{
  layout: ReturnType<typeof getPainIssueTableLayout>;
  showDecisionColumn: boolean;
  pendingDecisionMode: boolean;
  showStatus: boolean;
  showAction: boolean;
  showSelection: boolean;
  showReportLink: boolean;
  allNumbers: string[];
  allLockedCount: number;
  allSelected: boolean;
  someSelected: boolean;
  onToggleAll: (checked: boolean) => void;
}> = ({
  layout,
  showDecisionColumn,
  pendingDecisionMode,
  showStatus,
  showAction,
  showSelection,
  showReportLink,
  allNumbers,
  allLockedCount,
  allSelected,
  someSelected,
  onToggleAll,
}) => (
  <thead className="bg-slate-50/80">
    <tr>
      <th
        className={`border-b border-slate-200 px-3 py-2 text-left text-[11px] font-semibold text-slate-500 ${layout.issue}`}
      >
        Issue
      </th>
      <th
        className={`border-b border-slate-200 px-3 py-2 text-left text-[11px] font-semibold text-slate-500 ${layout.assignee}`}
      >
        <Tooltip title="报告采集时的 Issue 责任人；未提供或无法确认时显示 —">
          责任人
        </Tooltip>
      </th>
      <th
        className={`border-b border-slate-200 px-2 py-2 text-center text-[11px] font-semibold text-slate-500 ${layout.issueState}`}
      >
        <Tooltip title="报告采集时的平台状态，与痛点修复、复测状态独立">
          Issue 状态
        </Tooltip>
      </th>
      <th
        className={`border-b border-slate-200 px-2 py-2 text-center text-[11px] font-semibold text-slate-500 ${layout.priority}`}
      >
        优先级
      </th>
      <th
        className={`border-b border-slate-200 px-2 py-2 text-center text-[11px] font-semibold text-slate-500 ${layout.score}`}
      >
        得分
      </th>
      <th
        className={`border-b border-slate-200 px-3 py-2 text-left text-[11px] font-semibold text-slate-500 ${layout.reason}`}
      >
        低分原因/改进建议
      </th>
      <th
        className={`border-b border-slate-200 px-3 py-2 text-left text-[11px] font-semibold text-slate-500 ${layout.evidence}`}
      >
        原文依据
      </th>
      {showDecisionColumn ? (
        <th
          className={`border-b border-slate-200 px-3 py-2 text-left text-[11px] font-semibold text-slate-500 ${layout.decision}`}
        >
          <div className="flex items-center gap-1.5">
            <span className="text-slate-600">是否为有效问题</span>
            {pendingDecisionMode ? (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-amber-600">
                必填
              </span>
            ) : null}
          </div>
        </th>
      ) : null}
      {showStatus ? (
        <th
          className={`border-b border-slate-200 px-3 py-2 text-left text-[11px] font-semibold text-slate-500 ${layout.status}`}
        >
          确认状态
        </th>
      ) : null}
      {showAction ? (
        <th
          className={`border-b border-slate-200 px-3 py-2 text-left text-[11px] font-semibold text-slate-500 ${layout.action}`}
        >
          操作
        </th>
      ) : null}
      {showSelection ? (
        <th
          className={`border-b border-slate-200 px-2 py-2 text-center ${layout.selection}`}
        >
          <Tooltip
            title={`全选所有页，共 ${allNumbers.length} 项${
              allLockedCount
                ? `（其中 ${allLockedCount} 项重跑中，批量操作将自动跳过）`
                : ''
            }`}
            placement="top"
          >
            <Checkbox
              checked={allSelected}
              indeterminate={!allSelected && someSelected}
              onChange={(event) => onToggleAll(event.target.checked)}
            />
          </Tooltip>
        </th>
      ) : null}
      {showReportLink ? (
        <th
          className={`border-b border-slate-200 px-3 py-2 text-center text-[11px] font-semibold text-slate-500 ${layout.report}`}
        >
          报告链接
        </th>
      ) : null}
    </tr>
  </thead>
);

const hasTrackingOperations = (
  decisionMode: boolean,
  tracking: IssuePainTracking | undefined,
  onTrackingAction: PainIssueTableProps['onTrackingAction'],
  onRerun: PainIssueTableProps['onRerun']
) =>
  !decisionMode &&
  Boolean(onTrackingAction || onRerun) &&
  Boolean(
    tracking &&
      tracking.trackingType === 'fix' &&
      [
        IssuePainTrackingStatus.TRACKING,
        IssuePainTrackingStatus.FIXED_PENDING_RETEST,
        IssuePainTrackingStatus.PENDING,
        IssuePainTrackingStatus.PASSED,
        IssuePainTrackingStatus.INVALID,
      ].includes(tracking.status)
  );

const getRerunNumbers = (
  tracking: IssuePainTracking | undefined,
  issues: ActiveTrackingIssue[]
) =>
  issues
    .filter((issue) => issue.valid === true && isRerunEligible(tracking, issue))
    .map((issue) => issue.number);

const canUseManualFix = (
  tracking: IssuePainTracking | undefined,
  issues: ActiveTrackingIssue[],
  desired: boolean
) =>
  Boolean(
    tracking?.trackingType === 'fix' &&
      [
        IssuePainTrackingStatus.TRACKING,
        IssuePainTrackingStatus.FIXED_PENDING_RETEST,
      ].includes(getIssueProcessingStatus(tracking) ?? tracking.status) &&
      issues.some(
        (issue) =>
          issue.valid === true &&
          !isIssueAwaitingReview(issue) &&
          issue.retest_status !== 'passed' &&
          Boolean(issue.fixed) !== desired
      )
  );

const getBatchRerunLabel = (_tracking?: IssuePainTracking) => '批量发起复测';

// 选择框不再因重跑锁定而置灰：锁定中的 Issue 仍可勾选参与批量判定等操作，
// 批量修复/撤销/重跑会自动跳过锁定项并在工具栏提示数量。
const isOperationIssueSelectable = (
  tracking: IssuePainTracking | undefined,
  issue: ActiveTrackingIssue | undefined
) =>
  typeof issue?.valid === 'boolean' &&
  (tracking?.trackingType === 'fix' ||
    (Boolean(issue) && isRerunEligible(tracking, issue)));

// 优先展示需要处理的记录，同状态内再按 Issue 编号排序。
const getIssueStatusSortRank = (issue: ActiveTrackingIssue | undefined) => {
  if (issue?.valid === false) return 6;
  if (issue?.retest_status === 'failed') return 0;
  if (issue?.invalid_review?.status === 'pending') return 4;
  if (issue?.valid !== true) return 1;
  if (issue.retest_status === 'passed') return 5;
  return issue.fixed ? 3 : 2;
};

const PainIssueTable: React.FC<PainIssueTableProps> = ({
  issues,
  tracking,
  pagination = true,
  responsive = false,
  operationsOnly = false,
  renderReportLink,
  decisions,
  onDecisionsChange,
  onTrackingAction,
  onRerun,
  rerunDisabledReason = null,
  lockedIssueNumbers = [],
  onOpenRerunRecords,
}) => {
  const pageSize = 10;
  const batchOperatorInputId = React.useId();
  const [currentPage, setCurrentPage] = React.useState(1);
  const [selectedNumbers, setSelectedNumbers] = React.useState<string[]>([]);
  const [batchSubmitting, setBatchSubmitting] = React.useState(false);
  const [batchOperatorError, setBatchOperatorError] = React.useState('');
  const [batchInvalidReasonOpen, setBatchInvalidReasonOpen] =
    React.useState(false);
  const finalDecisionConfirm = useFinalIssueDecisionConfirm();
  const finalFixConfirm = useFinalIssueFixConfirm();
  const { operator, setOperator, rememberOperator } = useTrackingOperator();
  const notifyOperatorInvalid = React.useCallback(
    (message: string) => {
      const prompt =
        message === '请填写提交人'
          ? '请先填写提交人，再进行判定、修复或重跑操作'
          : message;
      setBatchOperatorError(prompt);
      document.getElementById(batchOperatorInputId)?.focus();
      toast.error(prompt, {
        id: `issue-pain-operator-${batchOperatorInputId}`,
      });
    },
    [batchOperatorInputId]
  );
  const issueListKey = issues.map((issue) => issue.number).join(',');
  const lockedIssueKey = lockedIssueNumbers.join(',');
  React.useEffect(() => {
    setCurrentPage(1);
    setSelectedNumbers([]);
    setBatchInvalidReasonOpen(false);
  }, [issueListKey, lockedIssueKey]);
  const maxPage = Math.max(1, Math.ceil(issues.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, maxPage);
  const activeIssueMap = new Map(
    (tracking?.activeIssues ?? []).map((issue) => [issue.number, issue])
  );
  const trackingIssueMap = new Map(
    [
      ...(tracking?.activeIssues ?? []),
      ...(tracking?.archivedIssues ?? []),
    ].map((issue) => [issue.number, issue])
  );
  const decisionMode = Boolean(decisions && onDecisionsChange);
  const operationMode =
    (tracking?.status !== IssuePainTrackingStatus.PENDING || operationsOnly) &&
    hasTrackingOperations(decisionMode, tracking, onTrackingAction, onRerun);
  // 待确认阶段的即时判定模式：与修复阶段一致，逐条提交并校验共享提交人。
  const pendingDecisionMode = Boolean(
    !decisionMode &&
      !operationsOnly &&
      tracking &&
      tracking.status === IssuePainTrackingStatus.PENDING &&
      onTrackingAction
  );
  // 弹窗按状态和编号排序，排序在分页前完成。
  const sortedIssues = [...issues].sort((a, b) => {
    if (decisionMode || pendingDecisionMode || operationMode) {
      const aTracking = trackingIssueMap.get(a.number);
      const bTracking = trackingIssueMap.get(b.number);
      const rankDifference =
        getIssueStatusSortRank(aTracking) - getIssueStatusSortRank(bTracking);
      const retestTimeDifference =
        aTracking?.retest_status === 'passed' &&
        bTracking?.retest_status === 'passed'
          ? (Date.parse(bTracking.retested_at || '') || 0) -
            (Date.parse(aTracking.retested_at || '') || 0)
          : 0;
      return (
        rankDifference ||
        retestTimeDifference ||
        String(a.number).localeCompare(String(b.number), 'en', {
          numeric: true,
        })
      );
    }
    const aInvalid = trackingIssueMap.get(a.number)?.valid === false;
    const bInvalid = trackingIssueMap.get(b.number)?.valid === false;
    if (aInvalid !== bInvalid) return aInvalid ? 1 : -1;
    return 0;
  });
  const pagedIssues = pagination
    ? sortedIssues.slice(
        (safeCurrentPage - 1) * pageSize,
        safeCurrentPage * pageSize
      )
    : sortedIssues;
  const showDecisionColumn = decisionMode || pendingDecisionMode;
  const displayedTrackingIssues = issues.flatMap((issue) => {
    const trackingIssue = trackingIssueMap.get(issue.number);
    return trackingIssue ? [trackingIssue] : [];
  });
  const decidedCount = displayedTrackingIssues.filter(
    (item) => !isIssueUndecided(item)
  ).length;
  const showSelection = decisionMode || operationMode || pendingDecisionMode;
  const showStatus = Boolean(tracking) && !decisionMode && !pendingDecisionMode;
  const showAction = operationMode;
  const tableLayout = getPainIssueTableLayout(
    responsive,
    Boolean(renderReportLink)
  );
  const selectedSet = new Set(selectedNumbers);
  const undecidedIssueNumbers = getUndecidedIssueNumbers(tracking);
  const finalUndecidedIssueNumber =
    undecidedIssueNumbers.length === 1 ? undecidedIssueNumbers[0] : null;
  const completesPendingDecision = selectionCompletesDecision(
    undecidedIssueNumbers,
    selectedSet
  );
  const unresolvedFixIssueNumbers = (tracking?.activeIssues ?? [])
    .filter((issue) => issue.valid === true && !issue.fixed)
    .map((issue) => issue.number);
  const finalUnfixedIssueNumber =
    unresolvedFixIssueNumbers.length === 1
      ? unresolvedFixIssueNumbers[0]
      : null;
  const completesFix = selectionCompletesDecision(
    unresolvedFixIssueNumbers,
    selectedSet
  );
  // 选择框解锁后锁定 Issue 可被勾选，批量修复/撤销/重跑统一过滤并提示数量。
  const lockedSelectedCount = selectedNumbers.filter((number) =>
    lockedIssueNumbers.includes(number)
  ).length;
  const selectedTrackingIssues = selectedNumbers.flatMap((number) => {
    if (lockedIssueNumbers.includes(number)) return [];
    const issue = activeIssueMap.get(number);
    return issue ? [issue] : [];
  });
  const canBatchFix = canUseManualFix(tracking, selectedTrackingIssues, true);
  const canBatchUndo = canUseManualFix(tracking, selectedTrackingIssues, false);
  const rerunIssueNumbers = getRerunNumbers(tracking, selectedTrackingIssues);
  const canBatchRerun = Boolean(onRerun && rerunIssueNumbers.length);
  // 全选跨页生效：基于全部可选 Issue（而非当前页）计算选中状态。
  const allNumbers = sortedIssues
    .filter(
      (issue) =>
        activeIssueMap.get(issue.number)?.invalid_review?.status !== 'pending'
    )
    .filter(
      (issue) =>
        decisionMode ||
        (pendingDecisionMode && activeIssueMap.has(issue.number)) ||
        isOperationIssueSelectable(tracking, activeIssueMap.get(issue.number))
    )
    .map((issue) => issue.number);
  const allSelected =
    allNumbers.length > 0 &&
    allNumbers.every((number) => selectedSet.has(number));
  const someSelected = allNumbers.some((number) => selectedSet.has(number));
  const updateDecisions = (
    numbers: string[],
    update: PainIssueDecisionDraft
  ) => {
    if (!decisions || !onDecisionsChange) return;
    const next = { ...decisions };
    numbers.forEach((number) => {
      next[number] = { ...next[number], ...update };
      if (update.valid) next[number].reason = '';
    });
    onDecisionsChange(next);
  };
  const applyBatchAction = async (
    type: 'mark_issues_fixed' | 'undo_issues_fixed'
  ) => {
    if (!tracking || !onTrackingAction || !selectedNumbers.length) return;
    const validation = validateOperator(operator);
    if (validation) {
      notifyOperatorInvalid(validation);
      return;
    }
    if (
      type === 'mark_issues_fixed' &&
      completesFix &&
      !(await finalFixConfirm.confirm(unresolvedFixIssueNumbers.length))
    ) {
      return;
    }
    setBatchSubmitting(true);
    setBatchOperatorError('');
    try {
      const normalizedOperator = rememberOperator(operator);
      await onTrackingAction({
        trackingKey: tracking.trackingKey,
        type,
        operator: normalizedOperator,
        issueNumbers: selectedTrackingIssues
          .filter(
            (issue) =>
              issue.valid === true &&
              !isIssueAwaitingReview(issue) &&
              issue.retest_status !== 'passed' &&
              Boolean(issue.fixed) !== (type === 'mark_issues_fixed')
          )
          .map((issue) => issue.number),
      });
      setSelectedNumbers([]);
    } catch {
      // 页面级 action handler 已展示错误信息，保留选择便于重试。
    } finally {
      setBatchSubmitting(false);
    }
  };
  const applyBatchDecision = async (valid: boolean, reason?: string) => {
    if (!tracking || !onTrackingAction || !selectedNumbers.length) return false;
    const validation = validateOperator(operator);
    if (validation) {
      notifyOperatorInvalid(validation);
      return false;
    }
    if (
      completesPendingDecision &&
      !(await finalDecisionConfirm.confirm(undecidedIssueNumbers.length))
    ) {
      return false;
    }
    setBatchSubmitting(true);
    setBatchOperatorError('');
    try {
      const normalizedOperator = rememberOperator(operator);
      await onTrackingAction({
        trackingKey: tracking.trackingKey,
        type: 'decide_issues',
        operator: normalizedOperator,
        issueNumbers: selectedNumbers,
        valid,
        reason,
      });
      setSelectedNumbers([]);
      return true;
    } catch {
      // 页面级 action handler 已展示错误信息，保留选择便于重试。
      return false;
    } finally {
      setBatchSubmitting(false);
    }
  };
  const requestBatchInvalidDecision = () => {
    const validation = validateOperator(operator);
    if (validation) {
      notifyOperatorInvalid(validation);
      return;
    }
    setBatchInvalidReasonOpen(true);
  };
  const applyBatchRerun = async () => {
    if (
      !onRerun ||
      !rerunIssueNumbers.length ||
      rerunIssueNumbers.length > MAX_RERUN_ISSUES
    )
      return;
    const validation = validateOperator(operator);
    if (validation) {
      notifyOperatorInvalid(validation);
      return;
    }
    setBatchSubmitting(true);
    setBatchOperatorError('');
    try {
      await onRerun(rerunIssueNumbers, rememberOperator(operator));
      setSelectedNumbers([]);
    } catch {
      // 上层已提示失败，保留选择便于重试。
    } finally {
      setBatchSubmitting(false);
    }
  };

  if (!issues.length) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
        当前痛点没有关联到具体 Issue，将按痛点整体进行跟踪。
      </div>
    );
  }

  // 批量判定有效性属于低频操作，入口暂时隐藏；如需恢复，可在此重新渲染
  // 一组 batch 形态的 IssueValidityButton（valid 分别为 false/true）。
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <PainIssueTableToolbar
        decisionMode={decisionMode}
        operationMode={operationMode}
        pendingDecisionMode={pendingDecisionMode}
        decisions={decisions}
        issueCount={issues.length}
        activeIssueCount={displayedTrackingIssues.length}
        decidedCount={decidedCount}
        selectedNumbers={selectedNumbers}
        operatorInputId={batchOperatorInputId}
        operator={operator}
        operatorError={batchOperatorError}
        submitting={batchSubmitting}
        canBatchFix={canBatchFix}
        canBatchUndo={canBatchUndo}
        showManualFixActions={tracking?.trackingType === 'fix'}
        canBatchRerun={canBatchRerun}
        rerunIssueCount={rerunIssueNumbers.length}
        rerunLabel={getBatchRerunLabel(tracking)}
        rerunDisabledReason={
          getRerunLimitMessage(rerunIssueNumbers.length) ?? rerunDisabledReason
        }
        lockedSelectedCount={lockedSelectedCount}
        completesPendingDecision={completesPendingDecision}
        onOperatorChange={(value) => {
          setOperator(value);
          if (batchOperatorError) setBatchOperatorError('');
        }}
        onUpdateDecisions={updateDecisions}
        onBatchAction={(type) => void applyBatchAction(type)}
        onBatchDecision={(valid) => void applyBatchDecision(valid)}
        onRequestBatchInvalid={requestBatchInvalidDecision}
        onBatchRerun={() => void applyBatchRerun()}
      />
      <div className="overflow-x-auto">
        <table
          className={`w-full table-fixed border-collapse text-[12px] ${tableLayout.table}`}
        >
          <PainIssueTableHead
            layout={tableLayout}
            showDecisionColumn={showDecisionColumn}
            pendingDecisionMode={pendingDecisionMode}
            showStatus={showStatus}
            showAction={showAction}
            showSelection={showSelection}
            showReportLink={Boolean(renderReportLink)}
            allNumbers={allNumbers}
            allLockedCount={
              allNumbers.filter((number) => lockedIssueNumbers.includes(number))
                .length
            }
            allSelected={allSelected}
            someSelected={someSelected}
            onToggleAll={(checked) => {
              setSelectedNumbers((current) => {
                const next = new Set(current);
                allNumbers.forEach((number) =>
                  checked ? next.add(number) : next.delete(number)
                );
                return Array.from(next);
              });
            }}
          />
          <tbody>
            {pagedIssues.map((issue) => (
              <PainIssueTableRow
                key={issue.number}
                issue={issue}
                activeIssue={trackingIssueMap.get(issue.number)}
                actionIssue={activeIssueMap.get(issue.number)}
                showDecisionColumn={showDecisionColumn}
                draftMode={decisionMode}
                showStatus={showStatus}
                showAction={showAction}
                showSelection={showSelection}
                renderReportLink={renderReportLink}
                pendingDecisionMode={pendingDecisionMode}
                requiresCompletionConfirm={
                  issue.number === finalUndecidedIssueNumber
                }
                requiresFixCompletionConfirm={
                  issue.number === finalUnfixedIssueNumber
                }
                onConfirmFinalFix={() => finalFixConfirm.confirm()}
                decisions={decisions}
                onDecisionsChange={onDecisionsChange}
                updateDecisions={updateDecisions}
                tracking={tracking}
                onTrackingAction={onTrackingAction}
                operator={operator}
                selected={selectedSet.has(issue.number)}
                onOperatorInvalid={notifyOperatorInvalid}
                onRerun={
                  onRerun
                    ? (numbers, operatorValue) =>
                        onRerun(numbers, rememberOperator(operatorValue))
                    : undefined
                }
                rerunDisabledReason={
                  lockedIssueNumbers.includes(issue.number)
                    ? LOCKED_ISSUE_RERUN_REASON
                    : rerunDisabledReason
                }
                manualDisabledReason={
                  lockedIssueNumbers.includes(issue.number)
                    ? LOCKED_ISSUE_MANUAL_REASON
                    : null
                }
                onOpenRerunRecords={onOpenRerunRecords}
                selectionDisabled={
                  activeIssueMap.get(issue.number)?.invalid_review?.status ===
                    'pending' ||
                  !isOperationIssueSelectable(
                    tracking,
                    activeIssueMap.get(issue.number)
                  )
                }
                onSelectionChange={(number, checked) =>
                  setSelectedNumbers((current) =>
                    checked
                      ? Array.from(new Set([...current, number]))
                      : current.filter((item) => item !== number)
                  )
                }
              />
            ))}
          </tbody>
        </table>
      </div>
      {pagination && issues.length > pageSize ? (
        <div className="flex justify-end border-t border-slate-100 bg-white px-3 py-3">
          <Pagination
            size="small"
            current={safeCurrentPage}
            pageSize={pageSize}
            total={issues.length}
            showSizeChanger={false}
            hideOnSinglePage
            onChange={setCurrentPage}
          />
        </div>
      ) : null}
      <InvalidDecisionReasonModal
        open={batchInvalidReasonOpen}
        subject={`已选择 ${selectedNumbers.length} 个 Issue`}
        completesDecision={completesPendingDecision}
        submitting={batchSubmitting}
        onCancel={() => setBatchInvalidReasonOpen(false)}
        onConfirm={async (reason) => {
          const success = await applyBatchDecision(false, reason);
          if (success) setBatchInvalidReasonOpen(false);
          return success;
        }}
      />
      {finalDecisionConfirm.modal}
      {finalFixConfirm.modal}
      <style jsx global>{`
        .issue-pain-bulk-button.ant-btn {
          border-radius: 10px !important;
        }
        .issue-pain-bulk-button.ant-btn:disabled {
          border-color: #e2e8f0 !important;
          background: #f8fafc !important;
          color: #94a3b8 !important;
          box-shadow: none !important;
          opacity: 1 !important;
        }
        .issue-pain-decision-reason.ant-input {
          border-radius: 8px !important;
        }
        .issue-pain-batch-operator.ant-input {
          border-radius: 8px !important;
        }
        .issue-pain-table-responsive th,
        .issue-pain-table-responsive td {
          padding-left: 8px !important;
          padding-right: 8px !important;
        }
        .issue-pain-confirm-modal .ant-modal-content {
          overflow: hidden;
          border-radius: 16px !important;
        }
        .issue-pain-confirm-modal .ant-modal-confirm-btns .ant-btn {
          border-radius: 10px !important;
          box-shadow: none !important;
        }
      `}</style>
    </div>
  );
};

export default PainIssueTable;
