import { SeverityBadge } from '../../../../UserJourney/OverviewDashboard/Badges';
import { useCiRepositoryUrl } from '../../repository';
import { getCiMetricDefinition } from '../../metricDescriptions';
import CiMetricPopover from '../CiMetricPopover';
import CiPainDetails from '../CiPainDetails';
import {
  getPainGuideItem,
  getPainLevelFromScore,
} from '../../../../UserJourney/helpers';
import UnevaluatedStepContent from '../../../../UserJourney/components/UnevaluatedStepContent';
import PainGuidePopoverContent from '../../../../UserJourney/components/PainGuidePopoverContent';
import React, { useEffect, useId, useState } from 'react';
import { CiPainTrackingButton, useCiResponsibleParty } from '../PainTracking';
import { trackingProblemKey } from '../PainTracking/model';
import {
  AppstoreOutlined,
  ArrowRightOutlined,
  CheckCircleFilled,
  CloseOutlined,
  CodeOutlined,
  CommentOutlined,
  DownOutlined,
  ExclamationCircleFilled,
  ExperimentOutlined,
  FlagOutlined,
  MessageOutlined,
  RedoOutlined,
  RocketOutlined,
  SmileFilled,
  ToolOutlined,
} from '@ant-design/icons';
import { Card, Modal, Popover, Tooltip } from 'antd';
import type {
  CiJourneyFocus,
  CiJourneyProblem,
  CiJourneyStage,
  CiRepoKey,
  CiJourney,
} from '../../types';
import {
  formatRunLabel,
  isCiScore,
  problemKey,
  prURL,
  runURL,
} from '../../helpers';
import {
  getStageProblems,
  getStageObservations,
  reportStageMetrics,
  getStageRecommendations,
} from './journeySummary';

import { metricWeek, type WeeklyStages } from '../../weeklyMetrics';
import type { CiReportScoring } from '../../reportContext';
import { formatGeneratedAt } from '../../../IssueContribution/presentation';

const runFieldText = (value: unknown): string => {
  if (typeof value === 'string') return value.trim();
  return typeof value === 'number' && Number.isFinite(value)
    ? String(value)
    : '';
};

type CiJourneyPanoramaProps = {
  weeklyStages?: WeeklyStages;
  scoring?: CiReportScoring;
  currentScoring?: boolean;
  journey: CiJourney;
  repo: CiRepoKey;
  day: string;
  weekly?: boolean;
  /** 外部跳转请求（报告概览问题行点击）：切段 + 滚动定位 + 高亮同一问题 */
  focus?: CiJourneyFocus | null;
};

type EvaluatedStage = CiJourneyStage & { segscore: number };
type StageGrade = ReturnType<typeof getPainGuideItem>;

/** 段元信息（图标 / 主题色 / 英文眉标 / 简介），按段名索引（仓无关，家族同构） */
const SEG_META: Record<
  string,
  { icon: React.ReactNode; color: string; code: string }
> = {
  触发确认: {
    icon: <CommentOutlined />,
    color: '#2563eb',
    code: 'TRIGGER',
  },
  构建准备: {
    icon: <AppstoreOutlined />,
    color: '#7c3aed',
    code: 'BUILD',
  },
  静态检查: {
    icon: <CodeOutlined />,
    color: '#0891b2',
    code: 'LINT',
  },
  编译: {
    icon: <CodeOutlined />,
    color: '#ea580c',
    code: 'COMPILE',
  },
  测试验证: {
    icon: <ExperimentOutlined />,
    color: '#0d9488',
    code: 'VERIFY',
  },
  反馈与修复: {
    icon: <ToolOutlined />,
    color: '#d97706',
    code: 'FEEDBACK & FIX',
  },
  单元测试: {
    icon: <ExperimentOutlined />,
    color: '#0d9488',
    code: 'UNIT',
  },
  系统测试: {
    icon: <RocketOutlined />,
    color: '#e11d48',
    code: 'SYSTEM',
  },
  结果反馈: {
    icon: <MessageOutlined />,
    color: '#d97706',
    code: 'FEEDBACK',
  },
  修复重试: {
    icon: <RedoOutlined />,
    color: '#64748b',
    code: 'RETRY',
  },
};

const segMeta = (seg: string) =>
  SEG_META[seg] ?? {
    icon: <FlagOutlined />,
    color: '#64748b',
    code: '',
  };

const stageGrade = (score: number) =>
  getPainGuideItem(getPainLevelFromScore(score));
const isHighRisk = (level: StageGrade['level']) =>
  level === 'P0_BLOCKER' || level === 'P1_CRITICAL';

const StageScoreStatus: React.FC<{
  grade: StageGrade;
  stageColor: string;
}> = ({ grade, stageColor }) => {
  const Icon =
    grade.iconType === 'check'
      ? CheckCircleFilled
      : grade.iconType === 'smile'
      ? SmileFilled
      : ExclamationCircleFilled;
  return (
    <div className="flex items-center justify-center gap-1.5 text-sm font-semibold text-slate-600">
      <Icon style={{ color: grade.accentColor }} />
      <Popover
        title={
          <div className="text-sm font-semibold text-slate-900">等级说明</div>
        }
        trigger={['hover', 'focus']}
        placement="bottom"
        overlayStyle={{ maxWidth: 'min(760px, calc(100vw - 32px))' }}
        content={
          <PainGuidePopoverContent
            currentPainLevel={grade.level}
            currentColor={stageColor}
          />
        }
      >
        <span
          tabIndex={0}
          className="cursor-help decoration-dotted underline-offset-2 hover:underline"
        >
          {grade.label}
        </span>
      </Popover>
    </div>
  );
};

const getStarText = (stars: number) => {
  const filled = Math.max(0, Math.min(5, Math.round(stars)));
  return `${'★'.repeat(filled)}${'☆'.repeat(5 - filled)}`;
};

/** 段内问题总数（用于左菜单红点） */
const stageProblemCount = (stage: CiJourneyStage) =>
  getStageProblems(stage).length;

const painPartyGroup = (responsibleParty: string) =>
  responsibleParty.trim() === '业务团队' ? 'business' : 'other';

type PainPartyGroup = ReturnType<typeof painPartyGroup>;

/** 单张旅程段卡（借鉴社区入门体验旅程全景图 StepNode 样式） */
const StageCard: React.FC<{
  stage: CiJourneyStage;
  active: boolean;
  onClick: () => void;
}> = ({ stage, active, onClick }) => {
  const meta = segMeta(stage.seg);
  const grade = isCiScore(stage.segscore) ? stageGrade(stage.segscore) : null;
  const attention = grade && isHighRisk(grade.level);
  const stars = isCiScore(stage.segscore)
    ? Math.round(stage.segscore / 20)
    : null;
  const problems = getStageProblems(stage);
  const getResponsibleParty = useCiResponsibleParty();
  const businessCount = problems.filter(
    (problem) => painPartyGroup(getResponsibleParty(problem)) === 'business'
  ).length;
  const observations = getStageObservations(stage);
  const recommendations = getStageRecommendations(problems);
  return (
    <div className="flex w-[208px] flex-none flex-col items-center">
      <div
        role="button"
        tabIndex={0}
        aria-pressed={active}
        onClick={onClick}
        onKeyDown={(e) => {
          if (
            e.target === e.currentTarget &&
            (e.key === 'Enter' || e.key === ' ')
          ) {
            e.preventDefault();
            onClick();
          }
        }}
        title={`${stage.seg} · ${grade?.label ?? '未评估'}`}
        className={`flex h-[260px] w-full cursor-pointer flex-col rounded-[20px] border px-4 pb-3 pt-4 shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all duration-200 ${
          grade?.cardClassName ??
          getPainGuideItem(getPainLevelFromScore(null)).cardClassName
        } ${grade && stage.parallel ? 'border-dashed' : ''} ${
          active
            ? 'ring-2 ring-violet-400'
            : attention
            ? 'ring-1 ring-rose-300 hover:shadow-[0_8px_20px_rgba(15,23,42,0.10)]'
            : 'hover:shadow-[0_8px_20px_rgba(15,23,42,0.10)]'
        }`}
      >
        <div className="flex min-h-[40px] items-center justify-center gap-3">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-xl text-base"
            style={{ color: meta.color, background: `${meta.color}14` }}
          >
            {meta.icon}
          </span>
          <div className="min-w-0 text-left">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {meta.code}
            </div>
            <div className="truncate text-[17px] font-semibold text-slate-900">
              {stage.seg}
            </div>
          </div>
        </div>

        {grade && stars != null ? (
          <>
            <div className="mt-3 text-center text-[19px] font-semibold leading-none tracking-[0.18em] text-amber-500">
              {getStarText(stars)}
            </div>
            <div className="mt-1.5 text-center">
              <span className="text-[28px] font-semibold leading-none text-slate-900">
                {stage.segscore}
              </span>
              <span className="ml-1 text-xs font-medium text-slate-500">
                分
              </span>
            </div>
            <div className="mt-3 flex flex-1 flex-col justify-center rounded-2xl border border-slate-200/70 bg-white/80 px-2 py-1.5">
              <StageScoreStatus grade={grade} stageColor={meta.color} />
              <div
                role="group"
                aria-label={`${stage.seg}统计`}
                className="mt-2 grid grid-cols-3"
              >
                <Tooltip
                  title={
                    <div className="space-y-1">
                      <div>业务团队痛点 {businessCount} 项</div>
                      <div>
                        非业务团队痛点 {problems.length - businessCount} 项
                      </div>
                    </div>
                  }
                >
                  <div
                    aria-label={`痛点：${problems.length}`}
                    className="flex flex-col items-center py-1"
                  >
                    <span
                      className={`text-[20px] font-bold leading-none ${
                        problems.length ? 'text-rose-500' : 'text-slate-400'
                      }`}
                    >
                      {problems.length}
                    </span>
                    <span className="mt-1 whitespace-nowrap text-[12px] text-slate-400">
                      痛点
                    </span>
                    <span className="sr-only">
                      业务团队 {businessCount} 项，非业务团队{' '}
                      {problems.length - businessCount} 项
                    </span>
                  </div>
                </Tooltip>
                {[
                  {
                    label: '指标',
                    value: observations.length,
                    color: 'text-slate-900',
                    description: '本步骤展示的指标数，跨维度重复指标合并',
                  },
                  {
                    label: '建议',
                    value: recommendations.length,
                    color: 'text-emerald-600',
                    description: '本步骤痛点中实际提供的建议动作条目数',
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    aria-label={`${stat.label}：${stat.value}`}
                    title={stat.description}
                    className="flex flex-col items-center py-1"
                  >
                    <span
                      className={`text-[20px] font-bold leading-none ${stat.color}`}
                    >
                      {stat.value}
                    </span>
                    <span className="mt-1 whitespace-nowrap text-[12px] text-slate-400">
                      {stat.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <UnevaluatedStepContent />
        )}
      </div>
    </div>
  );
};

/** 左侧旅程段菜单（对齐 Issue 体验路径总览 IssueStageDirectory 交互/UI） */
const JourneyDirectory: React.FC<{
  stages: CiJourneyStage[];
  activeKey: string;
  unsegCount: number;
  onSelect: (key: string) => void;
}> = ({ stages, activeKey, unsegCount, onSelect }) => (
  <Card
    bordered={false}
    className="w-full rounded-3xl border border-slate-200 bg-white/90 shadow-[0_20px_48px_rgba(15,23,42,0.08)]"
    bodyStyle={{ padding: 16 }}
  >
    <h2 className="mb-4 text-base font-semibold text-slate-800">旅程名称</h2>
    <nav aria-label="旅程名称" className="flex flex-col gap-3">
      {stages.map((stage, index) => {
        const active = stage.seg === activeKey;
        const probn = stageProblemCount(stage);
        return (
          <button
            key={stage.seg}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(stage.seg)}
            className={`w-full rounded-2xl border text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 ${
              active
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200/80 bg-white/90 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center gap-3 px-4 py-3">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ${
                  active
                    ? 'bg-white/[0.12] text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`block truncate text-sm font-semibold ${
                    active ? 'text-white' : 'text-slate-800'
                  }`}
                >
                  {stage.seg}
                </span>
                <span
                  className={`mt-0.5 block truncate text-xs ${
                    active ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {segMeta(stage.seg).code} ·{' '}
                  {isCiScore(stage.segscore)
                    ? `${stage.segscore} 分`
                    : '未评估'}
                </span>
              </span>
              {probn > 0 ? (
                <span
                  className={`flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-100 text-rose-600'
                  }`}
                >
                  {probn}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
      {/* 跨段/未映射 —— 只在有未归段问题时展示 */}
      {unsegCount > 0 ? (
        <>
          <div className="border-t border-slate-200" />
          <button
            type="button"
            aria-pressed={activeKey === '__unseg'}
            onClick={() => onSelect('__unseg')}
            className={`w-full rounded-2xl border text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 ${
              activeKey === '__unseg'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200/80 bg-white/90 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center gap-3 px-4 py-3">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ${
                  activeKey === '__unseg'
                    ? 'bg-white/[0.12] text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                ✚
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`block truncate text-sm font-semibold ${
                    activeKey === '__unseg' ? 'text-white' : 'text-slate-800'
                  }`}
                >
                  跨段/未映射
                </span>
              </span>
              <span
                className={`flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                  activeKey === '__unseg'
                    ? 'bg-white/20 text-white'
                    : 'bg-rose-100 text-rose-600'
                }`}
              >
                {unsegCount}
              </span>
            </span>
          </button>
        </>
      ) : null}
    </nav>
  </Card>
);

const neutralPainTagClass = 'border-slate-200 bg-slate-50 text-slate-600';
const responsiblePartyTagClasses = new Map([
  ['业务团队', 'border-sky-200 bg-sky-50 text-sky-700'],
  ['开发者', 'border-emerald-200 bg-emerald-50 text-emerald-700'],
  ['平台', 'border-violet-200 bg-violet-50 text-violet-700'],
  ['待确认', neutralPainTagClass],
  ['—', neutralPainTagClass],
]);

/** 段内单个问题卡（对齐 Issue StagePainCard：可展开、rose 主题、内嵌 run×PR 表） */
const StageProblem: React.FC<{
  problem: CiJourneyProblem;
  responsibleParty: string;
  defaultOpen: boolean;
  /** 外部跳转定位时临时高亮 */
  highlighted?: boolean;
}> = ({ problem, responsibleParty, defaultOpen, highlighted }) => {
  const repositoryUrl = useCiRepositoryUrl();
  const { impact } = problem;
  const runs = problem.runs ?? [];
  const [openOverride, setOpen] = useState<boolean>();
  const open = openOverride ?? defaultOpen;
  const toggleOpen = () => setOpen(!open);
  useEffect(() => {
    if (highlighted) setOpen(true);
  }, [highlighted]);
  const [runsOpen, setRunsOpen] = useState(false);
  const [failureDetail, setFailureDetail] = useState<{
    runLabel: string;
    message: string;
  } | null>(null);
  const partyTagClass =
    responsiblePartyTagClasses.get(responsibleParty) ??
    'border-teal-200 bg-teal-50 text-teal-700';
  const metadataTagClass =
    'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium';
  const impactTags = [
    impact?.runs == null ? '影响 Run 数未知' : `影响 ${impact.runs} Run`,
    impact?.prs == null ? '影响 PR 数未知' : `影响 ${impact.prs} PR`,
  ];
  return (
    <div
      data-prob-key={problemKey(problem)}
      className={`scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_4px_16px_rgba(15,23,42,0.06)] transition-shadow ${
        highlighted ? 'ring-2 ring-blue-400' : ''
      }`}
    >
      <div className="flex w-full items-start justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50">
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          className="min-w-0 flex-1 text-left"
        >
          <span
            className={`block text-sm font-medium leading-6 text-slate-900 ${
              open ? '' : 'line-clamp-2'
            }`}
          >
            {problem.title}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`${metadataTagClass} ${partyTagClass}`}>
              责任方：{responsibleParty}
            </span>
            <SeverityBadge severity={problem.pri} />
            {impactTags.map((label) => (
              <span
                key={label}
                className={`${metadataTagClass} ${neutralPainTagClass}`}
              >
                {label}
              </span>
            ))}
          </span>
        </button>
        <div className="flex shrink-0 items-start gap-2 pt-0.5">
          <CiPainTrackingButton problem={problem} />
          <button
            type="button"
            onClick={toggleOpen}
            aria-label={open ? '收起痛点详情' : '展开痛点详情'}
            aria-expanded={open}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white hover:text-slate-600"
          >
            <DownOutlined
              className={`text-xs transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {open ? (
        <div className="border-t border-slate-200 px-4 py-4">
          <CiPainDetails problem={problem} />

          {runs.length ? (
            <div className="mt-3">
              <button
                type="button"
                aria-expanded={runsOpen}
                onClick={() => setRunsOpen((value) => !value)}
                className="flex w-full items-center gap-2 rounded-lg bg-slate-50 px-3.5 py-2.5 text-left text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100"
              >
                <span>关联执行记录</span>
                <span className="font-normal text-slate-400">
                  共 {runs.length} 条
                </span>
                <DownOutlined
                  className={`ml-auto text-xs text-slate-400 transition-transform ${
                    runsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {runsOpen ? (
                <div className="mt-2 max-w-full overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full min-w-[680px] table-fixed border-collapse text-sm [&_td]:overflow-hidden">
                    <thead className="bg-slate-50/80">
                      <tr className="text-slate-500">
                        <th className="w-28 border-b border-slate-200 px-3 py-2 text-left font-semibold">
                          run
                        </th>
                        <th className="w-24 border-b border-slate-200 px-3 py-2 text-left font-semibold">
                          PR
                        </th>
                        <th className="w-44 whitespace-nowrap border-b border-slate-200 px-3 py-2 text-left font-semibold">
                          触发时间
                        </th>
                        <th className="w-[24%] border-b border-slate-200 px-3 py-2 text-left font-semibold">
                          失败任务
                        </th>
                        <th className="border-b border-slate-200 px-3 py-2 text-left font-semibold">
                          失败信息 / 说明
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {runs.map((run, index) => {
                        const id = runFieldText(run.id);
                        const pr = runFieldText(run.pr);
                        const runHref = runURL(repositoryUrl, id);
                        const prHref = prURL(repositoryUrl, pr);
                        const runLabel = formatRunLabel({
                          n: Number.isFinite(run.n) ? run.n : null,
                          id,
                        });
                        const prLabel = pr || '—';
                        const triggeredAt = runFieldText(run.t);
                        const triggerTime = /^\d{4}-\d{2}-\d{2}[T ]/.test(
                          triggeredAt
                        )
                          ? formatGeneratedAt(triggeredAt)
                          : triggeredAt || '—';
                        const job = runFieldText(run.job) || '—';
                        const message = runFieldText(run.msg)
                          ? String(run.msg)
                          : null;
                        return (
                          <tr key={index} className="align-top text-slate-600">
                            <td className="border-b border-slate-100 px-3 py-2">
                              {runHref ? (
                                <a
                                  href={runHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={runLabel}
                                  className="block truncate text-blue-600 hover:underline"
                                >
                                  {runLabel}
                                </a>
                              ) : (
                                <span
                                  className="block truncate"
                                  title={runLabel}
                                >
                                  {runLabel}
                                </span>
                              )}
                            </td>
                            <td className="border-b border-slate-100 px-3 py-2">
                              {prHref ? (
                                <a
                                  href={prHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={prLabel}
                                  className="block truncate text-blue-600 hover:underline"
                                >
                                  {prLabel}
                                </a>
                              ) : (
                                <span
                                  className="block truncate"
                                  title={prLabel}
                                >
                                  {prLabel}
                                </span>
                              )}
                            </td>
                            <td className="border-b border-slate-100 px-3 py-2 tabular-nums">
                              <span
                                className="block truncate"
                                title={triggeredAt || undefined}
                              >
                                {triggerTime}
                              </span>
                            </td>
                            <td className="border-b border-slate-100 px-3 py-2">
                              <span className="block truncate" title={job}>
                                {job}
                              </span>
                            </td>
                            <td className="border-b border-slate-100 px-3 py-2 text-slate-500">
                              {message ? (
                                <button
                                  type="button"
                                  aria-label={`查看执行记录 ${runLabel} 的失败信息`}
                                  aria-haspopup="dialog"
                                  onClick={() =>
                                    setFailureDetail({ runLabel, message })
                                  }
                                  className="flex w-full items-center gap-2 rounded-lg text-left hover:text-blue-600 focus-visible:outline-blue-500"
                                >
                                  <span className="min-w-0 flex-1 truncate">
                                    {message}
                                  </span>
                                  <span className="shrink-0 text-xs font-medium text-blue-600">
                                    详情
                                  </span>
                                </button>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">未提供关联执行记录。</p>
          )}
          <Modal
            open={failureDetail !== null}
            title="失败信息 / 说明"
            width="80vw"
            footer={null}
            styles={{ body: { padding: 0 } }}
            onCancel={() => setFailureDetail(null)}
            destroyOnHidden
          >
            {failureDetail ? (
              <div className="max-h-[70vh] overflow-y-auto px-5 py-4">
                <p className="mb-2 text-xs font-medium text-slate-500">
                  执行记录 {failureDetail.runLabel}
                </p>
                <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 px-3 py-2.5 font-mono text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere]">
                  {failureDetail.message}
                </pre>
              </div>
            ) : null}
          </Modal>
        </div>
      ) : null}
    </div>
  );
};

type PainPartyFilter = {
  value: PainPartyGroup | null;
  onChange: (value: PainPartyGroup | null) => void;
};

const partyFilters = [
  {
    value: 'business',
    label: '业务团队痛点',
    style: 'bg-rose-50 text-rose-700',
    border: 'border-rose-200',
    selectedBorder: 'border-rose-500',
  },
  {
    value: 'other',
    label: '非业务团队痛点',
    style: 'bg-blue-50 text-blue-700',
    border: 'border-blue-200',
    selectedBorder: 'border-blue-500',
  },
] as const;

const StagePainSection: React.FC<{
  problems: CiJourneyProblem[];
  partyFilter: PainPartyFilter;
  highlightKey?: string | null;
  emptyText: string;
}> = ({ problems, partyFilter, highlightKey, emptyText }) => {
  const getResponsibleParty = useCiResponsibleParty();
  const categorized = problems.map((problem, index) => {
    const responsibleParty = getResponsibleParty(problem);
    return {
      problem,
      key: `${trackingProblemKey(problem)}-${index}`,
      responsibleParty,
      group: painPartyGroup(responsibleParty),
    };
  });
  const businessCount = categorized.filter(
    ({ group }) => group === 'business'
  ).length;
  const visibleProblems = categorized.filter(
    ({ group }) => !partyFilter.value || group === partyFilter.value
  );

  return (
    <section aria-label="痛点" className="border-t border-slate-200 pt-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h4 className="text-base font-semibold text-slate-900">痛点</h4>
          <div
            role="group"
            aria-label="按责任方筛选痛点"
            className="flex flex-wrap items-center gap-2"
          >
            {partyFilters.map(
              ({ value, label, style, border, selectedBorder }) => {
                const selected = value === partyFilter.value;
                const count =
                  value === 'business'
                    ? businessCount
                    : problems.length - businessCount;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      partyFilter.onChange(selected ? null : value)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${style} ${
                      selected ? selectedBorder : border
                    }`}
                  >
                    {label} <span className="tabular-nums">{count}</span>
                    {selected && (
                      <CloseOutlined aria-hidden className="text-[10px]" />
                    )}
                  </button>
                );
              }
            )}
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-600">
          {visibleProblems.length} 项
        </span>
      </div>
      {visibleProblems.length ? (
        <div className="mt-4 flex flex-col gap-4">
          {visibleProblems.map(({ problem, key, responsibleParty }) => (
            <StageProblem
              key={key}
              problem={problem}
              responsibleParty={responsibleParty}
              defaultOpen={visibleProblems.length === 1}
              highlighted={highlightKey === problemKey(problem)}
            />
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-500">
          {problems.length ? '当前筛选下暂无痛点。' : emptyText}
        </p>
      )}
    </section>
  );
};

/**
 * 右侧旅程段详情面板（对齐 Issue 体验路径总览详情卡：头部 icon + 标题 + 简介 + 徽章行；
 * 主体=关键指标和段内问题）。
 */
const StageDetailPanel: React.FC<{
  stage: CiJourneyStage;
  weekly?: boolean;
  partyFilter: PainPartyFilter;
  highlightKey?: string | null;
}> = ({ stage, weekly, partyFilter, highlightKey }) => {
  const meta = segMeta(stage.seg);
  const problems = getStageProblems(stage);
  const observations = getStageObservations(stage);

  return (
    <div className=">lg:h-full overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_18px_42px_rgba(15,23,42,0.06)]">
      {/* 头部：icon + 标题 + 简介 + 徽章行 */}
      <div className=">md:px-5 border-b border-slate-100 bg-[linear-gradient(180deg,#fbfdff_0%,#f8fbff_100%)] px-4 py-4">
        <div className="flex items-start gap-4">
          <span
            className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl text-xl"
            style={{ color: meta.color, background: `${meta.color}12` }}
          >
            {meta.icon}
          </span>
          <div className="min-w-0">
            <div className="text-lg font-semibold text-slate-900">
              <span className="uppercase tracking-[0.12em]">{meta.code}</span>{' '}
              {stage.seg}
            </div>
            {stage.description?.trim() ? (
              <p className="mt-1 text-sm leading-6 text-slate-500">
                {stage.description}
              </p>
            ) : null}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-300 bg-[linear-gradient(180deg,#fdf4ff_0%,#fae8ff_100%)] px-3.5 py-1.5 text-sm font-semibold text-fuchsia-700">
            <span>步骤得分</span>
            <span className="text-base leading-none text-fuchsia-900">
              {isCiScore(stage.segscore) ? stage.segscore : '未评估'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-semibold text-sky-700">
            指标 <b className="text-base leading-none">{observations.length}</b>
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold ${
              problems.length
                ? 'border-rose-200 bg-rose-50 text-rose-600'
                : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            <span>痛点</span>
            <span className="text-base font-bold tabular-nums leading-none">
              {problems.length}
            </span>
          </span>
        </div>
      </div>

      {/* 主体 */}
      <div className=">md:p-5 space-y-6 p-4">
        <section aria-label="指标">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-semibold text-slate-900">关键指标</h4>
            <span
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600"
              title="对应卡片“指标”：本步骤展示的指标数"
            >
              指标 {observations.length}
            </span>
          </div>
          {observations.length ? (
            <ul className=">lg:grid-cols-3 >2xl:grid-cols-4 mt-3 grid grid-cols-2 gap-3 pb-1 sm:grid-cols-1">
              {observations.map((observation) => {
                const metric = getCiMetricDefinition(observation.name);
                const side = metric?.side ?? observation.side;
                const note =
                  (metric?.name === '平台失败率' ||
                    metric?.name === '阶段失败率') &&
                  /[起次]$/.test(observation.value)
                    ? weekly
                      ? '本条周报展示的是失败次数。'
                      : '本条日报展示的是失败次数。'
                    : undefined;
                return (
                  <CiMetricPopover
                    key={JSON.stringify([observation.name, observation.value])}
                    label={observation.name}
                    weekly={weekly}
                    note={observation.detail ?? note}
                  >
                    <li
                      tabIndex={metric ? 0 : undefined}
                      className={`flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_10px_20px_rgba(15,23,42,0.04)] ${
                        metric
                          ? 'cursor-help hover:border-sky-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500'
                          : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 break-words text-[13px] font-medium leading-5 text-slate-600">
                          {metric?.name ?? observation.name}
                        </div>
                        <div className="flex shrink-0 flex-wrap justify-end gap-1">
                          {side && (
                            <span
                              className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                side === '业务侧'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-sky-50 text-sky-700'
                              }`}
                            >
                              {side}
                            </span>
                          )}
                          {observation.dimensions.map((dimension) => (
                            <span
                              key={dimension}
                              className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium leading-4 text-slate-600"
                            >
                              {dimension}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div
                        className={
                          observation.value === '本期暂无数据'
                            ? 'mt-2 text-sm text-slate-500'
                            : 'mt-2 break-words text-[22px] font-bold tabular-nums leading-none tracking-tight text-slate-900'
                        }
                      >
                        {observation.value}
                      </div>
                      {metric ? (
                        <p className="mt-auto truncate pt-2 text-xs leading-5 text-slate-500">
                          {observation.detail ?? metric.description}
                        </p>
                      ) : null}
                    </li>
                  </CiMetricPopover>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-500">本步骤暂无阶段指标。</p>
          )}
        </section>

        <StagePainSection
          problems={problems}
          partyFilter={partyFilter}
          highlightKey={highlightKey}
          emptyText="该步骤当日暂无痛点。"
        />
      </div>
    </div>
  );
};

/** 跨段/未映射问题详情面板（无四维表、无趋势，仅展示问题列表） */
const UnsegDetailPanel: React.FC<{
  problems: CiJourneyProblem[];
  partyFilter: PainPartyFilter;
  highlightKey?: string | null;
}> = ({ problems, partyFilter, highlightKey }) => (
  <div className=">lg:h-full overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_18px_42px_rgba(15,23,42,0.06)]">
    <div className=">md:px-5 border-b border-slate-100 bg-[linear-gradient(180deg,#fbfdff_0%,#f8fbff_100%)] px-4 py-4">
      <div className="flex items-start gap-4">
        <span className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-xl text-indigo-600">
          ✚
        </span>
        <div className="min-w-0">
          <div className="text-lg font-semibold text-slate-900">
            跨段/未映射
          </div>
          <p className="mt-0.5 text-sm leading-6 text-slate-500">
            跨步骤或暂未定位到具体步骤的问题。
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-sm font-semibold text-rose-600">
          <span>问题</span>
          <span className="text-base leading-none">{problems.length}</span>
        </span>
      </div>
    </div>
    <div className=">md:p-5 space-y-6 p-4">
      <StagePainSection
        problems={problems}
        partyFilter={partyFilter}
        highlightKey={highlightKey}
        emptyText="当日无跨段/未映射问题。"
      />
    </div>
  </div>
);

/**
 * 开发者旅程全景图：主轴=当日已评估的旅程段（借鉴社区入门体验旅程全景图样式），
 * 每卡=段综合分 + 星级 + 状态词 + 段三宫格。详情区为主从式布局（对齐 Issue 体验路径总览）：
 * 左=旅程段菜单，右=段详情（关键指标 / 段内问题）；顶部卡片与左菜单双向联动。
 * 内容参考 v2 设计稿；日观测板 / 周复盘切换已隐藏，默认只展示日观测板。
 */
const CiJourneyPanorama: React.FC<CiJourneyPanoramaProps> = ({
  journey,
  repo,
  day,
  weekly,
  focus,
  scoring,
  weeklyStages,
  currentScoring = true,
}) => {
  const board = journey.boards[day];
  const hasStageMetrics =
    weeklyStages || board?.stages.some((stage) => stage.observations);
  const useStageMapping =
    hasStageMetrics || weekly || day >= metricWeek.week_start;
  const reportStages = (board?.stages ?? []).map((stage) =>
    useStageMapping
      ? {
          ...stage,
          weeklyMetrics: reportStageMetrics(stage, weeklyStages?.[stage.seg]),
        }
      : stage
  );
  const stages = reportStages.filter(
    (stage): stage is EvaluatedStage =>
      currentScoring && isCiScore(stage.segscore)
  );
  const detailStages = !currentScoring
    ? reportStages.map((stage) => ({ ...stage, segscore: null }))
    : hasStageMetrics
    ? reportStages
    : scoring
    ? reportStages.filter(
        (stage) => isCiScore(stage.segscore) || scoring.stages[stage.seg]
      )
    : stages;
  const showWeeklyStages =
    hasStageMetrics ||
    (weekly &&
      currentScoring &&
      detailStages.some(
        (stage) => stage.seg === '构建准备' && stage.segscore == null
      ));
  const cards = showWeeklyStages ? detailStages : stages;
  const unsegProblems = board?.unsegProblems ?? [];
  const defaultKey =
    stages.find((s) => stageProblemCount(s) > 0)?.seg ??
    stages.find((stage) => isHighRisk(stageGrade(stage.segscore).level))?.seg ??
    stages[0]?.seg ??
    detailStages.find((stage) => stageProblemCount(stage) > 0)?.seg ??
    detailStages[0]?.seg ??
    (unsegProblems.length > 0 ? '__unseg' : '');
  const [selectedKey, setSelectedKey] = useState<string>(defaultKey);
  const activeKey =
    (selectedKey === '__unseg' && unsegProblems.length > 0) ||
    detailStages.some((stage) => stage.seg === selectedKey)
      ? selectedKey
      : defaultKey;
  const [detailExpanded, setDetailExpanded] = useState(true);
  const [partyGroup, setPartyGroup] = useState<PainPartyGroup | null>(
    'business'
  );
  const partyFilter: PainPartyFilter = {
    value: partyGroup,
    onChange: setPartyGroup,
  };
  const getResponsibleParty = useCiResponsibleParty();
  const detailId = useId();
  const selectStage = (key: string) => {
    setSelectedKey(key);
    setDetailExpanded(true);
  };
  // 外部跳转定位时临时高亮的问题 key
  const [highlightKey, setHighlightKey] = useState<string | null>(null);

  useEffect(() => {
    setSelectedKey(defaultKey);
    setDetailExpanded(true);
    setPartyGroup('business');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, day]);

  // 响应报告概览问题行的跳转请求：切段 → 等详情渲染后滚动到同一问题 → 短暂高亮
  useEffect(() => {
    if (!focus) return;
    const focusedStage = detailStages.find((stage) => stage.seg === focus.seg);
    if (focus.seg === '__unseg' ? unsegProblems.length === 0 : !focusedStage)
      return;
    const focusProblems = focusedStage
      ? getStageProblems(focusedStage)
      : unsegProblems;
    setSelectedKey(focus.seg);
    setDetailExpanded(true);
    setHighlightKey(focus.probKey);
    const focusedProblem = focusProblems.find(
      (problem) => problemKey(problem) === focus.probKey
    );
    if (focusedProblem)
      setPartyGroup(painPartyGroup(getResponsibleParty(focusedProblem)));
    const scrollTimer = window.setTimeout(() => {
      document
        .querySelector(`[data-prob-key="${CSS.escape(focus.probKey)}"]`)
        // block:'start' 让问题标题落在页面顶部（配合 scroll-mt 留出间距）；
        // center 对高卡会把标题顶出视口
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    const clearTimer = window.setTimeout(() => setHighlightKey(null), 2600);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);

  const activeStage = detailStages.find((stage) => stage.seg === activeKey);

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <h2 className="text-base font-semibold text-slate-900">
            开发者旅程全景图
          </h2>
        </div>
      </div>

      <div className=">md:px-6 rounded-[28px] border border-slate-200 bg-white px-4 py-5 shadow-[0_18px_42px_rgba(15,23,42,0.06)]">
        <div className="flex items-center gap-4">
          <div className="h-px flex-1 bg-slate-200" />
          <div className="text-center">
            <div className="text-lg font-semibold text-slate-900">
              {journey.projectName}
            </div>
          </div>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        {cards.length === 0 ? (
          <p className="mt-6 px-2 pb-2 pt-1 text-center text-sm text-slate-500">
            当日暂无已评估的旅程步骤。
          </p>
        ) : (
          <div className="mt-6 overflow-x-auto pb-2 pt-1 [scrollbar-width:thin]">
            <div
              role="group"
              aria-label={showWeeklyStages ? '旅程步骤' : '已评估的旅程步骤'}
              className="flex w-max min-w-full items-stretch justify-center gap-1 px-2"
            >
              {cards.map((stage, index) => (
                <React.Fragment key={stage.seg}>
                  <StageCard
                    stage={stage}
                    active={activeKey === stage.seg}
                    onClick={() => selectStage(stage.seg)}
                  />
                  {index < cards.length - 1 ? (
                    <span
                      className="flex flex-none items-center px-1 text-slate-300"
                      aria-hidden="true"
                    >
                      <ArrowRightOutlined className="text-base" />
                    </span>
                  ) : null}
                </React.Fragment>
              ))}
            </div>
          </div>
        )}

        {/* 分隔条与社区入门报告一致；详情保留左目录、右内容布局。 */}
        <div className="mt-6" hidden={!activeKey}>
          <button
            type="button"
            aria-expanded={detailExpanded}
            aria-controls={detailId}
            onClick={() => setDetailExpanded((value) => !value)}
            className="group flex w-full items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
          >
            <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
            <span
              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors duration-150 ${
                detailExpanded
                  ? 'border-slate-300 bg-white text-slate-700 shadow-sm'
                  : 'border-slate-200 bg-slate-100 text-slate-500'
              }`}
            >
              <span className="font-semibold">
                {activeKey === '__unseg'
                  ? '跨段/未映射'
                  : activeStage?.seg ?? '旅程详情'}
              </span>
              <span className="text-slate-400">· 任务总结与痛点</span>
              <svg
                className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 ${
                  detailExpanded ? '' : '-rotate-90'
                }`}
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M4 6l4 4 4-4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
          </button>

          <div
            id={detailId}
            role="region"
            aria-label="旅程步骤详情"
            hidden={!detailExpanded}
            className="mt-4"
          >
            <div className=">lg:flex-row flex flex-col gap-4">
              <div className=">lg:w-[240px] >lg:flex-none">
                <div className=">lg:sticky >lg:top-5">
                  <JourneyDirectory
                    stages={detailStages}
                    activeKey={activeKey}
                    unsegCount={unsegProblems.length}
                    onSelect={selectStage}
                  />
                </div>
              </div>

              <div className="min-w-0 flex-1">
                {activeKey === '__unseg' ? (
                  <UnsegDetailPanel
                    problems={unsegProblems}
                    partyFilter={partyFilter}
                    highlightKey={highlightKey}
                  />
                ) : activeStage ? (
                  <StageDetailPanel
                    stage={activeStage}
                    weekly={weekly}
                    partyFilter={partyFilter}
                    highlightKey={highlightKey}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CiJourneyPanorama;
