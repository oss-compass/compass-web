export type IssueReportMetric = {
  code: string;
  name_cn: string;
  display_name: string;
  mean: number | null;
  median: number | null;
  cover: number;
  evidence?: string;
  main_reason?: string;
};

export type IssueReportBriefMetric = {
  code: string;
  display_name: string;
  score: number | null;
  reason: string;
  expected: string;
};

export type IssueReportStage = {
  id: string;
  name: string;
  icon: string;
  is_lens: boolean;
  weight: number;
  /** v4：本阶段无样本/未评估时可能为 null，消费方需兼容 */
  mixed: number | null;
  obj: number | null;
  subj: number | null;
  stars: string;
  grade: string;
  pain_count: number;
  pain_pct: number;
  delta: string;
  confidence: string;
  best_metric: {
    code: string;
    name_cn: string;
    display_name: string;
    value: number;
  } | null;
  worst_metric: {
    code: string;
    name_cn: string;
    display_name: string;
    value: number;
  } | null;
  distribution: string;
  metrics_obj: IssueReportMetric[];
  metrics_sub: IssueReportMetric[];
  low_issues: Array<{
    no: string;
    url: string;
    score: number;
    title: string;
    desc: string;
  }>;
  pain_issues?: Array<{
    no: string;
    url: string;
    score: number;
    title: string;
    state: string;
  }>;
  root_cause: string;
  judgment: string;
  core_problem: string;
  brief_metrics: IssueReportBriefMetric[];
  intro: string;
};

export type IssueReportPainIssueEvidence = {
  type: string;
  actor: string | { login?: string; name?: string } | null;
  text: string;
  url: string;
  time: string;
};

export type IssueReportPainIssue = {
  number: string;
  /** 报告采集时的责任人账号；无法确认时为空数组。 */
  assignees?: string[];
  issue_state?: 'open' | 'closed' | null;
  issue_state_updated_at?: string | null;
  /** slim 模式（首屏全量拉取）下不下发，弹窗明细按需拉取完整数据 */
  title?: string;
  /** slim 模式下不下发 */
  url?: string;
  score: number | null;
  /** 后端按低分样本均分计算；旧报告由前端根据 score 兼容回算。 */
  priority?: 'P0' | 'P1' | 'P2' | 'P3' | null;
  metric_code: string;
  /** slim 模式下不下发 */
  reason?: string;
  advice?: string;
  /** slim 模式下不下发 */
  evidence?: IssueReportPainIssueEvidence[];
  /** 总览跨周期合并后，该 Issue 最后出现的报告来源。 */
  report_period?: string;
  report_version?: string;
  report_pain_id?: string;
};

export type IssueReportPain = {
  prio: string;
  id: string;
  title: string;
  /** 当前报告为痛点显式指定的指标；标题展示应优先使用该字段。 */
  metric_code?: string;
  metric_name?: string;
  metric_codes?: string[];
  stage_id: string;
  stage_name: string;
  evidence: string;
  impact: string;
  action: string;
  rec_id: string;
  state: string;
  low_score_issues?: IssueReportPainIssue[];
};

export type IssueScoreRowMetric = {
  code: string;
  name_cn: string;
  score: string;
  reason: string;
};

export type IssueScoreRowStageDetail = {
  stage_id: string;
  stage_name: string;
  is_lens: boolean;
  stage_score: string;
  metrics: IssueScoreRowMetric[];
};

/** issue_score_rows 单行：一个 Issue 的总分与各阶段得分明细。
 *  v4 新增 issue_type / scope / created_at / closed_at / is_internal /
 *  narrative 字段，旧版报告（v1–v3）无这些字段，前端需按可选处理。 */
export type IssueScoreRow = {
  number: string;
  /** 报告采集时的责任人账号；无法确认时为空数组。 */
  assignees?: string[];
  url: string;
  title: string;
  state: string;
  overall: number | string;
  grade: string;
  cells: string[];
  pain_stages: string;
  stage_details: IssueScoreRowStageDetail[];
  /** v4：Issue 分类（缺陷/文档/需求/咨询/任务等） */
  issue_type?: string;
  /** v4：范围（内部/外部/无效） */
  scope?: string;
  /** v4：是否内部提交，与 scope 配套 */
  is_internal?: boolean;
  /** v4：创建时间（MM-DD HH:mm） */
  created_at?: string;
  /** v4：关闭时间（MM-DD HH:mm，未关闭为「—」） */
  closed_at?: string;
  /** v4：关键事件时间线叙事 */
  narrative?: {
    timeline?: string[];
  };
};

export type IssueReportRecommendation = {
  id: string;
  title: string;
  action_title: string;
  prio: string;
  stage_name: string;
  pp_id: string;
  stage_key: string;
  owner_team: string;
  owner_candidate: string;
  trigger: string;
  action: string;
  goal: string;
  action_short: string;
  metric_evidence: string;
  improvement_basis: IssueReportBriefMetric[];
  baseline_score: number | null;
  baseline_value: string;
};

export type IssueReportTrend = {
  period: string;
  n: number;
  idx: number | null;
  period_label: string;
  delta: string;
  stage_scores: Array<number | null>;
  incomparable: boolean;
};

export type IssueExperienceReportData = {
  schema_version: string;
  generated_at: string;
  community_name: string;
  platform: string;
  period: string;
  since: string;
  until: string;
  report_md_file: string;
  report_context: {
    project: {
      org: string;
      repo: string;
      platform: string;
    };
    period: string;
    period_label: string;
    report_id: string;
    n_total: number;
    /** v4：纳入评分样本中的内部 Issue 数 */
    scope_internal?: number;
    /** v4：纳入评分样本中的外部 Issue 数 */
    scope_external?: number;
    n_open: number;
    n_closed: number;
    close_rate: number;
    confidence: string;
    idx_total: number | null;
    scoring?: {
      algorithm_version: string;
      source_revision: string;
      decision_revision: string;
      excluded_observations: number;
      n_scored: number;
      narrative_notice: string;
      unresolved_decisions: Array<{ tracking_key: string; number: string }>;
    };
    grade: string;
    delta_total: string;
    cadence: string;
    rubric_version: string;
    data_completeness: number;
    platform_limitations: string;
    type_breakdown: string;
    short_stage_rows: Array<{
      prio: string;
      stage: string;
      score: number;
      problem: string;
    }>;
    trend: IssueReportTrend[];
    trend_summary: string;
    top_pains: IssueReportPain[];
    top_recs: IssueReportRecommendation[];
    ref_metrics: Array<{
      name_cn: string;
      median: string;
      mean: string;
      caliber_note: string;
    }>;
    stages: IssueReportStage[];
    stage_ids: string[];
    issue_score_rows?: IssueScoreRow[];
    participants: {
      summary: string;
      responder_count: number;
      response_count: number;
      top_responders: Array<{ name: string; count: number }>;
      top1_concentration: number;
    };
  };
};

export type IssueReportRecord = {
  key: string;
  org: string;
  platform: string;
  community: string;
  period: string;
  periodLabel: string;
  version: string;
  data: IssueExperienceReportData;
};

export type IssueReportCatalogRecord = Omit<IssueReportRecord, 'data'>;

export type IssueReportFilters = {
  org?: string;
  platform?: string;
  community?: string;
  period?: string;
  version?: string;
};

export type IssueReportApiResponse = {
  catalog: IssueReportCatalogRecord[];
  report: IssueReportRecord | null;
};

export enum IssuePainTrackingStatus {
  PENDING = 1,
  TRACKING = 2,
  FIXED_PENDING_RETEST = 3,
  PASSED = 5,
  INVALID = 6,
  RETEST_FAILED = 7,
}

export type IssuePainTrackingType = 'fix' | 'observe';

export type IssuePainTrackingIssue = {
  number: string;
  assignees?: string[];
  issue_state?: 'open' | 'closed' | null;
  issue_state_updated_at?: string | null;
  title: string;
  url: string;
  score: number | null;
  metric_code?: string;
  fixed: boolean;
  fixed_by?: string | null;
  fixed_at?: string | null;
  first_seen_period: string;
  last_seen_period: string;
  synthetic?: boolean;
  valid?: boolean | null;
  decision_reason?: string | null;
  invalid_review?: {
    id: string;
    status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
    reason: string;
    submitted_by: string;
    submitted_at: string;
    period?: string;
    reviewed_by?: string;
    reviewed_at?: string;
    review_reason?: string | null;
  };
  decided_by?: string | null;
  decided_at?: string | null;
  fixed_source?: 'manual' | 'rerun' | null;
  retest_status?: 'pending' | 'passed' | 'failed' | null;
  retested_by?: string | null;
  retested_at?: string | null;
  last_rerun_job_id?: string | null;
  last_rerun_result?: 'resolved' | 'still_present' | 'excluded' | null;
};

export type IssuePainTrackingHistory = {
  at: string;
  by: string;
  action: string;
  from: number;
  to: number;
  reason: string;
  round?: number;
  job_id?: string;
};

export type IssuePainTracking = {
  trackingKey: string;
  community: string;
  stageId: string;
  stageName?: string;
  trackingType: IssuePainTrackingType;
  status: IssuePainTrackingStatus;
  statusLabel: string;
  pendingReviewCount?: number;
  unconfirmedIssueCount?: number;
  validIssuesRetestPassed?: boolean;
  anchorType: 'metric' | 'title';
  metricCode?: string | null;
  metricCodes?: string[];
  firstTitle: string;
  latestTitle: string;
  prioLatest?: string;
  round: number;
  confirmedBy?: string | null;
  confirmedAt?: string | null;
  invalidReason?: string | null;
  activeIssues: IssuePainTrackingIssue[];
  archivedIssues: IssuePainTrackingIssue[];
  painLevelOnly: boolean;
  archivedFixedCount: number;
  fixedCount: number;
  activeTotal: number;
  issueCountTrend: Array<{ period: string; count: number }>;
  sightings: Array<{
    period: string;
    pain_id: string;
    title: string;
    issue_count: number;
    metric_code?: string | null;
  }>;
  retest?: {
    decision: 'passed' | 'failed';
    auto: boolean;
    based_period?: string;
    based_periods?: string[];
    matched_pain_id?: string;
    recurred_issues?: string[];
    at?: string;
  } | null;
  missCount: number;
  passMissPeriods: number;
  lastSeenPeriod: string;
  history: IssuePainTrackingHistory[];
  repairScopePeriod?: string | null;
  repairScopeIssueNumbers?: string[];
  retestScopeIssueNumbers?: string[];
};

export type IssuePainRerunResult = {
  resultExplanation?: string;
  metricResults?: Array<{
    code: string;
    name: string;
    beforeScore: number | null;
    afterScore: number | null;
    beforeReason?: string | null;
    afterReason?: string | null;
  }>;
  trackingKey: string;
  issueNumber: string;
  stageId: string;
  stageName?: string;
  painTitle?: string;
  metricCodes: string[];
  metricLabels?: string[];
  mode?: 'repair_check' | 'retest';
  result: 'resolved' | 'still_present' | 'excluded' | 'missing_tracking_issue';
  stateChanged?: boolean;
  status?: IssuePainTrackingStatus;
  beforeFinalScore?: number | null;
  afterFinalScore?: number | null;
  excluded?: boolean;
  metrics?: Array<{
    stage_id?: string;
    stage_name?: string;
    before_blended?: number | null;
    after_blended?: number | null;
    delta_blended?: number | null;
    before_subjective?: number | null;
    after_subjective?: number | null;
    delta_subjective?: number | null;
    before_objective?: number | null;
    after_objective?: number | null;
    delta_objective?: number | null;
  }>;
};

export type IssuePainRerunJob = {
  jobId: string;
  taskId?: string | null;
  org?: string | null;
  community: string;
  platform: string;
  period: string;
  reportKey: string;
  reportId?: string | null;
  version?: string | null;
  trackingKey: string;
  affectedTrackingKeys: string[];
  mode: 'repair_check' | 'retest';
  issueNumbers: string[];
  taskStatus:
    | 'queued'
    | 'dispatching'
    | 'pending'
    | 'running'
    | 'succeeded'
    | 'failed'
    | 'cancelled';
  attempt?: number;
  maxAttempts?: number;
  applyStatus:
    | 'waiting_task'
    | 'waiting_report'
    | 'applying'
    | 'applied'
    | 'apply_failed';
  phase?: string | null;
  progress: number;
  queuedPosition?: number | null;
  operator: string;
  createdAt: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  appliedAt?: string | null;
  eta: {
    minMinutes: number;
    maxMinutes: number;
    earliestAt: string;
    latestAt: string;
  };
  results: IssuePainRerunResult[];
  error?: string | null;
};

export type IssuePainTrackingResponse = {
  items: IssuePainTracking[];
  closedPains?: IssueReportPain[];
  reportBindings: Array<{
    painId: string;
    stageId: string;
    trackingKey: string;
  }>;
};

export type IssuePainTrackingActionType =
  | 'revise_issue_validity'
  | 'withdraw_invalid_decision'
  | 'confirm_issues'
  | 'decide_issue'
  | 'decide_issues'
  | 'rollback_to_pending'
  | 'mark_issue_fixed'
  | 'undo_issue_fixed'
  | 'mark_issues_fixed'
  | 'undo_issues_fixed';

export type IssuePainTrackingActionPayload = {
  community: string;
  trackingKey: string;
  reportKey?: string;
  type: IssuePainTrackingActionType;
  operator: string;
  issueNumber?: string;
  reviewId?: string;
  issueNumbers?: string[];
  reason?: string;
  valid?: boolean;
  decisions?: Array<{
    issueNumber: string;
    valid: boolean;
    reason?: string;
  }>;
};

// ─────────────────────────────────────────────────────────────
// Issue 贡献总览（跨仓聚合）—— 服务端裁剪为紧凑视图模型后经 API 下发，
// 原始报告体量巨大且仅存于服务端，不进入浏览器包。
// ─────────────────────────────────────────────────────────────

export type IssueOverviewLevel = 'crit' | 'warn' | 'good' | 'unscored';

/** 单仓单周期的阶段概览 */
export type IssueOverviewStage = {
  id: string;
  name: string;
  icon: string;
  score: number | null;
  grade: string;
  painCount: number;
  painPriorityCounts: { p0: number; p1: number; p2: number; p3: number };
};

/** 单仓单周期概览 */
export type IssueOverviewRepo = {
  community: string; // 例：cann/cann-samples（报告页 repo 查询值）
  repoShort: string; // 例：cann-samples（展示用短名）
  org: string;
  teamName: string; // 仓库管理中配置的责任团队
  repoCategory?: string; // 算子二次分类
  period: string;
  periodLabel: string;
  idxTotal: number | null;
  grade: string;
  deltaTotal: string;
  nTotal: number;
  reportIssueCount?: number;
  nOpen: number;
  nClosed: number;
  closeRate: number;
  painTotal: number;
  painPending: number;
  painInProgress: number;
  painResolved: number;
  painHistorical?: number;
  painCloseRate: number;
  painCount?: number;
  /** 后端提供的 P0 子集统计；各仓库对比使用上方全优先级 pain 字段。 */
  p0PainTotal: number;
  p0PainPending: number;
  p0PainInProgress: number;
  p0PainResolved: number;
  p0PainHistorical?: number;
  p0PainCloseRate: number;
  confidence: string;
  responderCount: number;
  responseCount: number;
  level: IssueOverviewLevel;
  stages: IssueOverviewStage[];
  metrics?: Array<{
    stageId: string;
    stageName: string;
    code: string;
    name: string;
    axis: 'objective' | 'subjective';
    score: number;
  }>;
  idxTrend: Array<number | null>; // 无有效样本的周期保留空值
  idxTrendPeriods: string[]; // 与 idxTrend 对齐的周期标签（时间升序）
};

/** 重点待办痛点（跨仓汇总，P0/P1 优先） */
export type IssueOverviewTopPain = {
  key: string;
  painId?: string;
  stageId?: string;
  community: string;
  repoShort: string;
  /** 责任团队，由 v2 读模型按仓库补齐。 */
  teamName?: string;
  period: string;
  periodLabel: string;
  prio: string;
  stageName: string;
  metricCodes?: string[];
  metricLabels?: string[];
  title: string;
  evidence: string;
  impact: string;
  action: string;
  state: string;
  lowScoreIssues?: IssueReportPainIssue[];
  /** 当前报告已清零、但跟踪记录中保留的已修复 Issue。 */
  resolvedIssues?: IssueReportPainIssue[];
  /** 新读模型只下发计数，不再随总览下发 Issue 正文。 */
  issueCount?: number;
  openIssueCount?: number;
  resolvedIssueCount?: number;
  issuePriorityCounts?: Partial<Record<'P0' | 'P1' | 'P2' | 'P3', number>>;
  trackingKey?: string;
  trackingStatus?: number;
  trackingStatusLabel?: string;
  trackingType?: IssuePainTrackingType;
};

/** v2 总览：得分首屏只依赖最新报告的聚合字段。 */
export type IssueOverviewV2Summary = {
  score: number | null;
  repoCount: number;
  scoredRepoCount: number;
  score90PlusRepoCount: number;
  below80RepoCount: number;
  updatedAt?: string | null;
};

export type IssueOverviewV2Trend = {
  periods: string[];
  values: Array<number | null>;
  repos?: Record<string, Array<number | null>>;
  periodsReady?: boolean;
  /** 覆盖数按自然月快照统计；闭环率汇总当月各周分子、分母后计算。 */
  monthly?: { periods: string[]; values: Array<number | null> };
  unknownOnlineDateRepoCount?: number;
};

export type IssueOverviewV2ReposResponse = {
  items: IssueOverviewRepo[];
  total: number;
  page: number;
  pageSize: number;
};

export type IssueOverviewV2PainPeriod = {
  period: string;
  total: number;
  counts: Record<string, number>;
  closeRate: number;
  priorities: Array<{
    priority: string;
    total: number;
    counts: Record<string, number>;
  }>;
};

export type IssueOverviewV2PainSummary = {
  /** 各仓库最新报告的痛点进展。weekStart 仅标识统计周，不用于筛选。 */
  current?: Omit<IssueOverviewV2PainPeriod, 'period'> & { weekStart: string };
  total: number;
  counts: Record<string, number>;
  closeRate: number;
  priorities: IssueOverviewV2PainPeriod['priorities'];
  periods: IssueOverviewV2PainPeriod[];
  /** 各自然周实际闭环的轮次，独立于报告周末的状态快照。 */
  weeklyClosures?: Array<{ period: string; count: number }>;
  undatedClosures?: number;
  /** 老读模型后台补齐周度快照期间不展示不完整的历史曲线。 */
  periodsReady?: boolean;
  repoOptions: string[];
  stageOptions: string[];
};

export type IssueOverviewV2FrequentPain = IssueOverviewTopPain & {
  group: string;
  total: number;
  open: number;
  done: number;
  repoCount: number;
  trend: number[];
  openTrend: number[];
  doneTrend: number[];
  trendPeriods: string[];
};

export type IssueOverviewV2Team = {
  name: string;
  repoCount: number;
  score: number | null;
  painTotal: number;
  painPending: number;
  painInProgress: number;
  painResolved: number;
  painHistorical: number;
  closeRate: number;
  scoreTrend: Array<number | null>;
  scoreTrendPeriods: string[];
};

export type IssueOverviewV2PainDetail = {
  pain: IssueOverviewTopPain;
  items: IssueReportPainIssue[];
  total: number;
  page: number;
  pageSize: number;
};

/** 跨仓逐周聚合序列（用于顶部 KPI 缩略图） */
export type IssueOverviewAggSeries = {
  periods: string[];
  idx: Array<number | null>; // 每仓最新报告中有效综合分的简单平均
  nTotal: number[]; // 各周问题总数
  closeRate: number[]; // 各周关闭率
};

export type IssueOverviewData = {
  generatedAt: string;
  repos: IssueOverviewRepo[];
  /** 阶段展示顺序（各仓阶段并集，保持报告内出现顺序） */
  stageOrder: Array<{ id: string; name: string; icon: string }>;
  /** 全部仓库、全部报告周期的 top_pains 合计 */
  topPainTotal: number;
  /** 全部仓库、全部报告周期的 top_pains 按优先级汇总 */
  topPainPriorityCounts: { p0: number; p1: number; p2: number; p3: number };
  agg: IssueOverviewAggSeries;
};

export type IssueOverviewApiResponse = {
  overview: IssueOverviewData;
};

/** 重点待办痛点分页查询参数（服务端分页 + 过滤） */
export type IssueTopPainsQuery = {
  org?: string;
  /** 仓库短名（repoShort） */
  repo?: string;
  period?: string;
  team?: string;
  latest?: boolean;
  repoPeriods?: string;
  /** 优先级 P0/P1/P2/P3 */
  prio?: string;
  /** 生命周期阶段名称 */
  stage?: string;
  /** 痛点跟踪状态 */
  state?: string | number;
  /** 报告周期排序 */
  periodOrder?: 'asc' | 'desc';
  /** 精简模式：剔除 issue 明细大字段（evidence/reason/url/title），首屏全量拉取时使用 */
  slim?: boolean;
  /** 按痛点 id（painId，回退 key）精确过滤，逗号分隔，返回完整字段 */
  painIds?: string;
  page?: number;
  pageSize?: number;
};

export type IssueTopPainsApiResponse = {
  items: IssueOverviewTopPain[];
  total: number;
  page: number;
  pageSize: number;
  /** 过滤前的仓库短名候选（供表头筛选器） */
  repoOptions: string[];
  /** 过滤前存在的优先级档位（供表头筛选器） */
  prioOptions: string[];
  /** 按生命周期排列的阶段候选项 */
  stageOptions: string[];
};
