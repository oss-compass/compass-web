import { SeverityBadge } from '../../../../UserJourney/OverviewDashboard/Badges';
import { getSeverityLabel } from '../../../../UserJourney/OverviewDashboard/utils';
import {
  DownOutlined,
  FilterFilled,
  HistoryOutlined,
  ReloadOutlined,
  RightOutlined,
} from '@ant-design/icons';
import PainTrackingStatusButton from '../../../components/PainTrackingStatusButton';
import { getTrackingStatusMeta } from '../../../IssueContribution/components/PainTrackingModal/constants';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import toast from 'react-hot-toast';
import {
  Alert,
  Button,
  Dropdown,
  Modal,
  Steps,
  Table,
  Tag,
  Tooltip,
  type InputRef,
} from 'antd';
import type { CiDimKey, CiPri, CiProblem, CiRepoKey } from '../../types';
import { DIM_NAME, getProblemRecommendations } from '../../helpers';
import CiPainDetails from '../CiPainDetails';
import PainHandlingPanel, { OperatorField } from './PainHandlingPanel';
import RunReviewTable, { usePainRunReviews } from './RunReviewTable';
import PainModalSection from './PainModalSection';
import ResponsiblePartyField from './ResponsiblePartyField';
import { useTrackingOperator } from '../../../IssueContribution/components/PainTrackingModal/hooks';
import {
  formatTrackingTime,
  validateOperator,
} from '../../../IssueContribution/components/PainTrackingModal/utils';
import { fetchTrackings, saveTracking, TrackingApiError } from './api';
import WeeklyProgress, { WeeklySummary, weekRange } from './WeeklyProgress';
import { ACTION_LABELS, STATUS_META, trackingProblemKey } from './model';
import type {
  ResponsibleParty,
  TrackingAction,
  TrackingRecord,
  TrackingScope,
  TrackingStatus,
} from './model';

type TrackingContextValue = {
  records: Record<string, TrackingRecord>;
  ready: boolean;
  loading: boolean;
  open: (problem: CiProblem) => void;
};
const TrackingContext = createContext<TrackingContextValue | null>(null);
const PainListNavigationContext = createContext<
  ((priority: CiPri) => void) | null
>(null);
export const useCiPainListNavigation = () =>
  useContext(PainListNavigationContext);

const getResponsibleParty = (problem: CiProblem, record?: TrackingRecord) =>
  record?.responsibleParty || problem.responsible_party?.trim() || '—';

export const useCiResponsibleParty = () => {
  const context = useContext(TrackingContext);
  return (problem: CiProblem) =>
    getResponsibleParty(problem, context?.records[trackingProblemKey(problem)]);
};

const ACTION_SUCCESS_MESSAGES: Record<TrackingAction, string> = {
  submit_pr: '已提交修复 PR',
  confirm: '已确认有效问题',
  mark_invalid: '已判定为非有效问题',
  restore_valid: '已恢复为有效问题',
  reset: '已回退到「待确认」',
  change_responsible_party: '责任方已更新',
};

/** 放在可折叠按钮外，防止嵌套 button。所有入口共用报告级状态。 */
export const CiPainTrackingButton: React.FC<{ problem: CiProblem }> = ({
  problem,
}) => {
  const context = useContext(TrackingContext);
  if (!context) return null;
  const record = context.records[trackingProblemKey(problem)];
  const status = record?.status ?? 'pending';
  const events = record?.weeklyProgress?.events;
  const last = events?.[events.length - 1];
  const autoFixed = status === 'fixed' && last?.type === 'fixed';
  const hint =
    autoFixed && last
      ? weekRange(last.week) +
        ' 的已发布周报中，修复 PR 已合入，相关阶段已评估且未检出该痛点，系统自动标记为已修复。点击查看详情'
      : '点击状态管理该痛点';
  const reopened = status !== 'invalid' && last?.type === 'reopened';
  const meta = getTrackingStatusMeta(
    { pending: 1, pending_fix: 2, confirmed: 2, fixed: 5, invalid: 6 }[status],
    'fix',
    STATUS_META[status].label
  );
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <PainTrackingStatusButton
        label={
          context.ready
            ? autoFixed
              ? '已修复（自动）'
              : meta.label
            : context.loading
            ? '状态加载中'
            : '状态加载失败'
        }
        className={
          context.ready
            ? meta.className
            : 'border-dashed border-slate-300 bg-slate-50 text-slate-400'
        }
        pending={context.ready && status === 'pending'}
        disabled={!context.ready}
        actionLabel={null}
        title={
          context.ready
            ? hint
            : context.loading
            ? '正在加载痛点状态'
            : '请在痛点问题列表中重试加载'
        }
        onClick={() => context.open(problem)}
      />
      {context.ready && last && reopened && (
        <Tooltip title={weekRange(last.week) + ' 的周报再次检出该痛点。'}>
          <Tag className="!m-0" color="orange">
            再次检出
          </Tag>
        </Tooltip>
      )}
    </span>
  );
};

export const findStepTime = (
  record: TrackingRecord | undefined,
  state: TrackingStatus
) => {
  if (!record || record.status === 'pending') {
    return undefined;
  }
  if (
    state === 'pending_fix' &&
    record.weeklyProgress?.repair?.state === 'failed'
  )
    return record.weeklyProgress.repair.detectedAt ?? undefined;
  if (state === 'fixed') return record.observation?.fixedOn ?? undefined;
  const lastResetIndex = record.history
    .map((entry) => entry.action === 'reset' && entry.to === 'pending')
    .lastIndexOf(true);
  const history = record.history.slice(lastResetIndex + 1).reverse();
  if (state === 'pending') {
    return history.find(
      (entry) => entry.from === 'pending' && entry.to !== 'pending'
    )?.at;
  }
  if (state === 'confirmed' && !['confirmed', 'fixed'].includes(record.status))
    return undefined;
  if (state === 'invalid' && record.status !== 'invalid') return undefined;
  return history.find(
    (entry) =>
      entry.to === state &&
      entry.from !== entry.to &&
      entry.action !== 'undo_fixed'
  )?.at;
};

const CiTrackingSteps: React.FC<{
  status: TrackingStatus;
  record?: TrackingRecord;
}> = ({ status, record }) => (
  <div className="rounded-lg bg-slate-50 p-4 sm:p-3">
    <Steps
      size="small"
      className="pain-steps"
      current={
        { pending: 0, pending_fix: 1, invalid: 1, confirmed: 2, fixed: 3 }[
          status
        ]
      }
      items={(status === 'invalid'
        ? [
            { title: '待确认', state: 'pending' },
            { title: '非有效问题', state: 'invalid' },
          ]
        : [
            { title: '待确认', state: 'pending' },
            { title: STATUS_META.pending_fix.label, state: 'pending_fix' },
            { title: STATUS_META.confirmed.label, state: 'confirmed' },
            { title: STATUS_META.fixed.label, state: 'fixed' },
          ]
      ).map(({ state, ...item }) => {
        const at = findStepTime(record, state as TrackingStatus);
        return {
          ...item,
          description: at ? (
            <span
              aria-label={`${item.title}时间`}
              className="text-xs text-slate-500"
            >
              {state === 'fixed' ? at : formatTrackingTime(at)}
            </span>
          ) : null,
        };
      })}
    />
  </div>
);

const PainInformation: React.FC<{
  problem: CiProblem;
  responsiblePartyField: React.ReactNode;
}> = ({ problem, responsiblePartyField }) => (
  <PainModalSection title="痛点信息">
    <p className="break-words text-base font-semibold leading-6 text-slate-900">
      {problem.title}
    </p>
    {responsiblePartyField}
    <details open={!problem.runs?.length} className="group text-sm leading-6">
      <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg bg-slate-50 px-3 py-2 font-medium text-slate-700 hover:bg-slate-100 [&::-webkit-details-marker]:hidden">
        痛点详情
        <RightOutlined
          aria-hidden="true"
          className="text-xs text-slate-500 transition-transform group-open:rotate-90"
        />
      </summary>
      <div className="min-w-0 px-3 py-3 [overflow-wrap:anywhere]">
        <CiPainDetails problem={problem} />
      </div>
    </details>
  </PainModalSection>
);

type PainColumnFilter<Value extends string> = {
  value: Value | null;
  options: { value: Value; label: string }[];
  onChange: (value: Value | null) => void;
  allLabel?: string;
};

const painPriorities: CiPri[] = ['P0', 'P1', 'P2'];
const priorityOptions = painPriorities.map((value) => ({
  value,
  label: getSeverityLabel(value),
}));

const PainFilterHeader = <Value extends string>({
  title,
  filter: { value, options, onChange, allLabel = '全部' },
}: {
  title: string;
  filter: PainColumnFilter<Value>;
}) => (
  <span className="inline-flex items-center gap-1">
    {title}
    <Dropdown
      trigger={['click']}
      menu={{
        selectable: true,
        selectedKeys: [value ?? 'all'],
        items: [
          { key: 'all', label: allLabel },
          ...options.map((option) => ({
            key: option.value,
            label: option.label,
          })),
        ],
        onClick: ({ key, domEvent }) => {
          domEvent.stopPropagation();
          onChange(
            options.find((option) => option.value === key)?.value ?? null
          );
        },
      }}
    >
      <button
        type="button"
        aria-label={`筛选${title}`}
        aria-haspopup="menu"
        aria-pressed={value !== null}
        title={`筛选${title}`}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 aria-pressed:bg-blue-50 aria-pressed:text-blue-600"
      >
        <FilterFilled className="text-xs" />
      </button>
    </Dropdown>
  </span>
);

const CiPainProblemsTable: React.FC<{
  problems: CiProblem[];
  emptyText: string;
  onProblemOpen: (problem: CiProblem) => void;
  onProblemJump?: (problem: CiProblem) => void;
  priorityFilter: Omit<PainColumnFilter<CiPri>, 'options'>;
  statusFilter?: PainColumnFilter<TrackingStatus>;
  loading?: boolean;
}> = ({
  problems,
  emptyText,
  onProblemOpen,
  onProblemJump,
  priorityFilter,
  statusFilter,
  loading,
}) => {
  const responsibleParty = useCiResponsibleParty();
  return (
    <Table<CiProblem>
      rowKey={trackingProblemKey}
      loading={loading}
      size="middle"
      tableLayout="fixed"
      scroll={{ x: statusFilter ? 1300 : 1090 }}
      pagination={{
        pageSize: 10,
        hideOnSinglePage: true,
        showSizeChanger: false,
      }}
      dataSource={problems}
      locale={{ emptyText }}
      columns={[
        {
          title: (
            <PainFilterHeader
              title="优先级"
              filter={{ ...priorityFilter, options: priorityOptions }}
            />
          ),
          dataIndex: 'pri',
          width: 120,
          sorter: (a, b) => a.pri.localeCompare(b.pri),
          render: (value: string) => <SeverityBadge severity={value} />,
        },
        {
          title: '问题',
          dataIndex: 'title',
          render: (description: string, problem) => (
            <button
              type="button"
              onClick={() => onProblemOpen(problem)}
              className="block w-full rounded text-left text-sm leading-6 text-slate-800 hover:text-blue-600 focus-visible:outline-blue-600"
            >
              <span className="line-clamp-2 break-words font-medium">
                {description}
              </span>
              <span
                className="mt-1 block truncate text-xs leading-5 text-slate-500"
                title={problem.kb}
              >
                {problem.kb}
              </span>
            </button>
          ),
        },
        {
          title: '建议',
          key: 'advice',
          width: 360,
          render: (_, problem) => {
            const advice = getProblemRecommendations(problem).map(
              ({ action }) => action.trim()
            );
            return advice.length ? (
              <Tooltip
                title={
                  <ol className="list-decimal space-y-1 pl-5">
                    {advice.map((action, index) => (
                      <li
                        key={index}
                        className="whitespace-pre-wrap break-words"
                      >
                        {action}
                      </li>
                    ))}
                  </ol>
                }
                styles={{
                  root: { maxWidth: 'min(520px, calc(100vw - 32px))' },
                }}
                trigger={['hover', 'focus']}
              >
                <span
                  tabIndex={0}
                  className="block text-sm leading-5 text-slate-600"
                >
                  {advice.slice(0, 2).map((action, index) => (
                    <span key={index} className="flex min-w-0 gap-1">
                      <span className="shrink-0">{index + 1}.</span>
                      <span className="truncate">{action}</span>
                    </span>
                  ))}
                </span>
              </Tooltip>
            ) : (
              '—'
            );
          },
        },
        {
          title: '步骤',
          width: 150,
          render: (_, problem) => {
            const label =
              problem.seg_cross?.join('、') || problem.seg || '跨段/未映射';
            return onProblemJump ? (
              <button
                type="button"
                onClick={() => onProblemJump(problem)}
                aria-label={`定位步骤：${label}`}
                className="rounded text-left text-sm text-blue-600 hover:underline focus-visible:outline-blue-600"
              >
                {label}
              </button>
            ) : (
              label
            );
          },
        },
        {
          title: '责任方',
          width: 120,
          render: (_, problem) => responsibleParty(problem),
        },
        {
          title: '责任人',
          width: 120,
          render: (_, problem) => problem.responsible_person?.trim() || '—',
        },
        {
          title: statusFilter ? (
            <PainFilterHeader title="处理状态" filter={statusFilter} />
          ) : (
            '处理状态'
          ),
          hidden: !statusFilter,
          width: 210,
          render: (_, problem) => <CiPainTrackingButton problem={problem} />,
        },
      ]}
    />
  );
};

const painListClassName =
  'ci-pain-management scroll-mt-24 rounded-xl border border-slate-200 bg-white p-6 md:p-4';

export const CiReadOnlyPainList: React.FC<{
  problems: CiProblem[];
  onProblemJump: (problem: CiProblem) => void;
  weekly?: boolean;
  children: React.ReactNode;
}> = ({ problems, onProblemJump, children, weekly }) => {
  const [priority, setPriority] = useState<CiPri | null>(null);
  const listRef = useRef<HTMLElement>(null);
  const visibleProblems = priority
    ? problems.filter((problem) => problem.pri === priority)
    : problems;
  const showProblems = (next: CiPri) => {
    setPriority(next);
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <PainListNavigationContext.Provider value={showProblems}>
      {children}
      <section
        ref={listRef}
        id="ci-report-problems"
        aria-label="痛点问题"
        className={painListClassName}
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-slate-900">痛点问题</h2>
          <span aria-live="polite" className="text-sm text-slate-500">
            {visibleProblems.length} 项
          </span>
          {priority ? (
            <>
              <SeverityBadge severity={priority} />
              <button
                type="button"
                onClick={() => setPriority(null)}
                className="rounded text-sm text-blue-600 hover:underline focus-visible:outline-blue-600"
              >
                重置筛选
              </button>
            </>
          ) : null}
        </div>
        <CiPainProblemsTable
          key={priority ?? 'all'}
          problems={visibleProblems}
          emptyText={
            problems.length
              ? '没有符合筛选条件的问题'
              : weekly
              ? '本周暂无问题'
              : '当日暂无问题'
          }
          onProblemOpen={onProblemJump}
          onProblemJump={onProblemJump}
          priorityFilter={{ value: priority, onChange: setPriority }}
        />
      </section>
    </PainListNavigationContext.Provider>
  );
};

const TrackingObservation: React.FC<{
  observation: NonNullable<TrackingRecord['observation']>;
  status: TrackingStatus;
}> = ({ observation, status }) => {
  const progress =
    'cleanWeeks' in observation
      ? `${observation.cleanWeeks}/${observation.weeksRequired} 周`
      : `${observation.cleanDays}/${observation.daysRequired} 天`;
  return (
    <div className="rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700">
      <p className="font-medium">
        {status === 'fixed' ? '已达到修复条件' : `观测进度 ${progress}`}
      </p>
      <p className="mt-1 text-xs text-slate-500">
        {'lastSeenWeek' in observation
          ? `最近检出周始于 ${observation.lastSeenWeek}。修复 PR 合入后，后续已发布周报中相关阶段均已评估且未检出时自动标记为已修复。合入后再次检出须提交新 PR。`
          : `最近出现于 ${observation.lastSeenDay}。连续 ${observation.daysRequired} 天的完整日报未检出后自动标记为已修复，再次检出后恢复进行中。`}
      </p>
    </div>
  );
};

function handlingState(record?: TrackingRecord) {
  const status = record?.status ?? 'pending';
  return {
    status,
    autoFixed: Boolean(record?.weeklyProgress && status === 'fixed'),
    selectedStatus: record?.weeklyProgress?.selectedStatus ?? status,
  };
}

function TrackingProgress({
  record,
  status,
  scope,
}: {
  record?: TrackingRecord;
  status: TrackingStatus;
  scope: TrackingScope;
}) {
  return (
    <>
      {!handlingState(record).autoFixed && (
        <CiTrackingSteps status={status} record={record} />
      )}
      {record?.weeklyProgress ? (
        <WeeklyProgress
          progress={record.weeklyProgress}
          status={status}
          repo={scope.repo}
          org={scope.org}
        />
      ) : (
        record?.observation && (
          <TrackingObservation
            observation={record.observation}
            status={status}
          />
        )
      )}
    </>
  );
}

export const CiPainTrackingProvider: React.FC<{
  scope: TrackingScope;
  repo: CiRepoKey;
  problems: CiProblem[];
  activeDimension?: CiDimKey | null;
  activePriority?: CiPri | null;
  onResetFilters?: () => void;
  onProblemJump?: (problem: CiProblem) => void;
  onTrackingChanged?: () => void;
  children: React.ReactNode;
}> = ({
  scope,
  repo,
  problems,
  activeDimension = null,
  activePriority: externalPriority,
  onResetFilters,
  onProblemJump,
  onTrackingChanged,
  children,
}) => {
  const [records, setRecords] = useState<Record<string, TrackingRecord>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<CiProblem | null>(null);
  const [filter, setFilter] = useState<TrackingStatus | 'open' | null>(null);
  const [listPriority, setListPriority] = useState<CiPri | null>();
  const activePriority =
    listPriority === undefined ? externalPriority : listPriority;
  const hasFilters = [activeDimension, activePriority, filter].some(Boolean);
  const listRef = useRef<HTMLElement>(null);
  const [listJump, setListJump] = useState(0);
  const resetFilters = () => {
    onResetFilters?.();
    setListPriority(undefined);
    setFilter(null);
  };
  const showProblems = (priority: CiPri) => {
    resetFilters();
    setListPriority(priority);
    setListJump((value) => value + 1);
  };
  useEffect(() => {
    if (listJump === 0) return;
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [listJump]);
  const [retry, setRetry] = useState(0);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [partyError, setPartyError] = useState('');
  const [operatorError, setOperatorError] = useState('');
  const operatorInput = useRef<InputRef>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const mounted = useRef(true);
  const { operator, setOperator, rememberOperator, restoreOperator } =
    useTrackingOperator();
  // 父级按完整 scope 设 key；仓库/日期变化立即销毁弹窗与在途读取。
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const scopeString = JSON.stringify(scope);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    fetchTrackings(JSON.parse(scopeString) as TrackingScope, controller.signal)
      .then(({ items }) => {
        if (!controller.signal.aborted)
          setRecords(
            Object.fromEntries(items.map((item) => [item.problemKey, item]))
          );
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setLoadError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [scopeString, retry]);

  const ready = !loading && !loadError;
  const open = useCallback(
    (problem: CiProblem) => {
      restoreOperator();
      setSelected(problem);
      setHistoryOpen(false);
      setReason('');
      setActionError('');
      setPartyError('');
      setOperatorError('');
    },
    [restoreOperator]
  );
  const record = selected ? records[trackingProblemKey(selected)] : undefined;
  const { status, autoFixed, selectedStatus } = handlingState(record);
  const reviewState = usePainRunReviews(selected ?? undefined);
  const { context: reviewContext, rows: reviewRows } = reviewState;
  const operatorIssue = validateOperator(operator);
  const showOperatorError = (message: string) => {
    setOperatorError(message);
    if (message) operatorInput.current?.focus();
  };
  const performAction = async (
    nextAction: TrackingAction,
    nextReason = '',
    nextParty?: ResponsibleParty,
    fixPrUrl?: string
  ): Promise<boolean> => {
    if (!selected || !ready || savingRef.current) return false;
    const changingParty = nextAction === 'change_responsible_party';
    const updateError = changingParty ? setPartyError : setActionError;
    const invalidOperator = validateOperator(operator);
    const submittingPr = nextAction === 'submit_pr';
    if (!submittingPr && invalidOperator) {
      showOperatorError(
        invalidOperator === '请填写提交人'
          ? changingParty
            ? '请先填写提交人，再更改责任方'
            : '请先填写提交人，再进行痛点判定'
          : invalidOperator
      );
      return false;
    }
    if (nextAction === 'mark_invalid' && !nextReason.trim()) {
      setActionError('判为非有效问题时请填写判断依据');
      return false;
    }
    savingRef.current = true;
    setSaving(true);
    updateError('');
    try {
      const { data, scoring_refresh_pending } = await saveTracking({
        ...scope,
        problemKey: trackingProblemKey(selected),
        type: nextAction,
        operator: invalidOperator ? 'System' : operator.trim(),
        ...(submittingPr && { fixPrUrl }),
        reason: nextReason.trim(),
        revision: record?.revision ?? 0,
        ...(nextParty && { responsibleParty: nextParty }),
      });
      if (!invalidOperator) rememberOperator(operator);
      onTrackingChanged?.();
      if (!mounted.current) return;
      setRecords((current) => ({ ...current, [data.problemKey]: data }));
      if (!changingParty) setReason('');
      const message = ACTION_SUCCESS_MESSAGES[nextAction];
      toast.success(
        ['confirm', 'restore_valid', 'submit_pr'].includes(nextAction)
          ? `${message}，当前状态为「${STATUS_META[data.status].label}」`
          : message
      );
      if (scoring_refresh_pending) toast.error('状态已保存，周报评分暂未刷新');
      return true;
    } catch (error) {
      if (!mounted.current) return;
      const errorMessage =
        error instanceof Error ? error.message : '保存失败，请重试';
      updateError(errorMessage);
      toast.error(errorMessage);
      if (error instanceof TrackingApiError && error.status === 409) {
        setRetry((value) => value + 1);
        if (!changingParty) {
          setReason('');
          void reviewContext?.retry();
        }
      }
      return false;
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  };
  const scopedProblems = problems.filter(
    (problem) =>
      (!activeDimension || problem.dimkey === activeDimension) &&
      (!activePriority || problem.pri === activePriority)
  );
  const visibleProblems = scopedProblems.filter((problem) =>
    filter === 'open'
      ? ready &&
        !['fixed', 'invalid'].includes(
          records[trackingProblemKey(problem)]?.status ?? 'pending'
        )
      : !filter ||
        (ready &&
          (records[trackingProblemKey(problem)]?.status ?? 'pending') ===
            filter)
  );
  const count = (value: TrackingStatus) =>
    scopedProblems.filter(
      (problem) =>
        (records[trackingProblemKey(problem)]?.status ?? 'pending') === value
    ).length;
  const statusOptions = (Object.keys(STATUS_META) as TrackingStatus[]).map(
    (value) => ({
      value,
      label: `${STATUS_META[value].label}${ready ? `（${count(value)}）` : ''}`,
    })
  );

  return (
    <TrackingContext.Provider
      value={{ records, ready: Boolean(ready), loading, open }}
    >
      <PainListNavigationContext.Provider value={showProblems}>
        {children}
      </PainListNavigationContext.Provider>
      <section
        ref={listRef}
        id="ci-report-problems"
        aria-label="痛点问题"
        className={painListClassName}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">痛点问题</h2>
            <span aria-live="polite" className="text-sm text-slate-500">
              {visibleProblems.length} 项
            </span>
            {activeDimension ? <Tag>{DIM_NAME[activeDimension]}</Tag> : null}
            {activePriority ? (
              <SeverityBadge severity={activePriority} />
            ) : null}
            {hasFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded text-sm text-blue-600 hover:underline focus-visible:outline-blue-600"
              >
                重置筛选
              </button>
            ) : null}
          </div>
          <Button
            className="ci-pain-refresh !rounded-[10px]"
            loading={loading}
            disabled={saving}
            onClick={() => setRetry((value) => value + 1)}
          >
            刷新状态
          </Button>
        </div>
        <WeeklySummary
          ready={ready}
          records={records}
          totalCount={scopedProblems.length}
          count={count}
          filter={filter}
          setFilter={setFilter}
        />
        {loadError ? (
          <Alert
            type="error"
            showIcon
            message="痛点状态加载失败"
            description={loadError}
            action={
              <Button
                className="!rounded-[10px]"
                onClick={() => setRetry((value) => value + 1)}
              >
                重试
              </Button>
            }
          />
        ) : null}
        <CiPainProblemsTable
          key={`${activeDimension}:${activePriority}:${filter}:${listJump}`}
          problems={visibleProblems}
          emptyText={
            problems.length ? '没有符合筛选条件的问题' : '当日暂无问题'
          }
          onProblemOpen={open}
          onProblemJump={onProblemJump}
          loading={loading}
          priorityFilter={{
            value: activePriority ?? null,
            onChange: setListPriority,
          }}
          statusFilter={{
            value: filter === 'open' ? null : filter,
            options: statusOptions,
            onChange: setFilter,
            allLabel: `全部（${scopedProblems.length}）`,
          }}
        />
      </section>

      <Modal
        open={Boolean(selected)}
        className="ci-pain-management-modal"
        title={
          <span className="text-base font-semibold text-slate-800">
            痛点管理
          </span>
        }
        width="calc(100vw - 32px)"
        style={{ maxWidth: 1280 }}
        destroyOnHidden
        styles={{
          body: { height: '70vh', overflowY: 'auto', paddingRight: '8px' },
        }}
        footer={null}
        maskClosable={!saving}
        closable={!saving}
        keyboard={!saving}
        onCancel={() => {
          if (!savingRef.current) setSelected(null);
        }}
      >
        {selected ? (
          <div className="space-y-4">
            {ready && (
              <TrackingProgress record={record} status={status} scope={scope} />
            )}
            <PainInformation
              problem={selected}
              responsiblePartyField={
                <ResponsiblePartyField
                  key={trackingProblemKey(selected)}
                  current={getResponsibleParty(selected, record)}
                  disabled={autoFixed || saving || !ready}
                  operatorReady={!operatorIssue}
                  error={partyError}
                  clearError={() => setPartyError('')}
                  onSave={(party) =>
                    performAction('change_responsible_party', '', party)
                  }
                />
              }
            />
            {!ready && (
              <Alert
                type={loading ? 'info' : 'error'}
                showIcon
                message={loading ? '处理状态加载中' : '处理状态暂不可用'}
                description={loadError || undefined}
                action={
                  <Button
                    loading={loading}
                    onClick={() => setRetry((value) => value + 1)}
                  >
                    重新加载状态
                  </Button>
                }
              />
            )}
            {!autoFixed && (
              <PainHandlingPanel
                key={`handling:${trackingProblemKey(selected)}`}
                operatorReady={!operatorIssue}
                ready={ready}
                status={selectedStatus}
                reason={reason}
                saving={saving}
                error={actionError}
                operatorField={
                  <OperatorField
                    inputRef={operatorInput}
                    value={operator}
                    error={operatorError}
                    disabled={saving || !ready}
                    onChange={(value) => {
                      setOperator(value);
                      if (operatorError)
                        setOperatorError(validateOperator(value) || '');
                    }}
                    onBlur={() => {
                      if (operator.trim())
                        setOperatorError(operatorIssue || '');
                    }}
                  />
                }
                onReasonChange={(value) => {
                  setReason(value);
                  if (actionError) setActionError('');
                }}
                onAction={performAction}
                onSubmitPr={(url) =>
                  performAction('submit_pr', '', undefined, url)
                }
                runReview={
                  reviewRows.length ? (
                    <RunReviewTable
                      key={trackingProblemKey(selected)}
                      problem={selected}
                      reviewState={reviewState}
                      scope={scope}
                      operator={operator}
                      busy={saving || !ready || Boolean(operatorIssue)}
                      onBusy={(value) => {
                        savingRef.current = value;
                        if (mounted.current) setSaving(value);
                      }}
                      onOperatorInvalid={showOperatorError}
                      rememberOperator={rememberOperator}
                    />
                  ) : null
                }
              />
            )}
            {record?.history.length ? (
              <div>
                <button
                  type="button"
                  aria-expanded={historyOpen}
                  onClick={() => setHistoryOpen((value) => !value)}
                  className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100"
                >
                  <HistoryOutlined className="text-slate-500" />
                  <span>操作记录</span>
                  <span className="font-normal text-slate-400">
                    共 {record.history.length} 条
                  </span>
                  <DownOutlined
                    className={`ml-auto text-[11px] text-slate-400 transition-transform ${
                      historyOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {historyOpen ? (
                  <div className="mt-2 overflow-hidden rounded-xl border border-slate-200">
                    <Table
                      size="small"
                      rowKey={(_, index) => String(index)}
                      dataSource={[...(record?.history ?? [])].reverse()}
                      pagination={{
                        pageSize: 5,
                        hideOnSinglePage: true,
                        showSizeChanger: false,
                      }}
                      scroll={{ x: 650 }}
                      columns={[
                        {
                          title: '操作时间',
                          dataIndex: 'at',
                          render: formatTrackingTime,
                          width: 150,
                        },
                        { title: '提交人', dataIndex: 'operator', width: 110 },
                        {
                          title: '操作',
                          dataIndex: 'action',
                          render: (value: keyof typeof ACTION_LABELS) =>
                            ACTION_LABELS[value],
                          width: 140,
                        },
                        {
                          title: '变更后状态',
                          dataIndex: 'to',
                          render: (value: TrackingStatus) =>
                            STATUS_META[value].label,
                          width: 170,
                        },
                        {
                          title: '依据 / 说明',
                          dataIndex: 'reason',
                          render: (
                            value: string,
                            entry: TrackingRecord['history'][number]
                          ) =>
                            entry.toParty ? (
                              `${entry.fromParty || '未指定'} → ${
                                entry.toParty
                              }`
                            ) : entry.replacedPr ? (
                              <span>
                                {entry.fixPrUrl}
                                <br />原 PR 合入后仍检出痛点，已更换修复链接。
                              </span>
                            ) : (
                              entry.fixPrUrl || value
                            ),
                        },
                      ]}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
      <style jsx global>{`
        .ci-pain-management-modal .ci-optional-reviews > .ant-collapse-item {
          padding: 0 !important;
        }
        .ci-pain-management-modal
          .ci-optional-reviews
          > .ant-collapse-item
          > .ant-collapse-header {
          align-items: center;
          padding: 8px 12px;
          border-radius: 8px;
          background: #f8fafc;
          color: #64748b;
        }
        .ci-pain-management-modal
          .ci-optional-reviews
          > .ant-collapse-item
          > .ant-collapse-header:hover {
          background: #f1f5f9;
          color: #2563eb;
        }
        .ci-pain-management-modal
          .ci-optional-reviews
          > .ant-collapse-item
          > .ant-collapse-content
          > .ant-collapse-content-box {
          padding: 12px 0 0;
        }
        .ci-pain-management .ci-pain-refresh.ant-btn,
        :is(.ci-pain-management-modal, .ci-pain-invalid-modal)
          :is(
            .ant-btn,
            .ant-input,
            .ant-input-affix-wrapper,
            .ant-select-selector
          ),
        .ci-pain-management-modal .ant-pagination-options-quick-jumper input {
          border-radius: 8px !important;
          box-shadow: none !important;
        }
        .ci-pain-management-modal .ant-input:focus-visible,
        .ci-pain-invalid-modal .ant-input:focus-visible {
          outline: 2px solid #60a5fa;
          outline-offset: 2px;
        }
        .ci-pain-management-modal
          .pain-steps.ant-steps.ant-steps-vertical
          .ant-steps-item-content {
          min-height: 36px;
        }
        .ci-pain-management-modal
          .pain-steps.ant-steps.ant-steps-vertical.ant-steps-small
          .ant-steps-item-tail {
          padding-block: 26px 2px;
        }
      `}</style>
    </TrackingContext.Provider>
  );
};
