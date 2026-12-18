import React from 'react';
import ExperienceScoreRulePopoverTrigger from '../../../UserJourney/components/ExperienceScoreRulePopoverTrigger';
import ScoreRuleTable from '../../../UserJourney/components/ScoreRuleTable';
import { weeklyMetrics, scoreScale } from '../weeklyMetrics';
import { Tooltip } from 'antd';
import { CI_SCORING_VERSION, ciScoringVersionLabel } from '../scoreVersion';
import {
  ciMetricPeriodText,
  getCiMetricCalculation,
  getCiMetricDefinition,
} from '../metricDescriptions';

const bands = [
  ['0 个', '极致体验', '95–100'],
  ['1 个', '轻微影响', '80–94'],
  ['2 个', '显著影响', '60–79'],
  ['3 个及以上', '关键卡点', '1–59'],
  ['阶段完全阻塞', '完全阻塞', '0'],
];

const inverseRate = '100 − 比例百分数';
const durationBaseline = '按下方耗时基线换算';
const executionStages = '构建准备、静态检查、编译、测试验证';
const feedbackAndRepair = '反馈与修复';

const businessMetrics = weeklyMetrics.filter(
  (metric) => metric.side === '业务侧'
);

const stageMetrics = [
  ['触发确认', '触发失败率（含启动失败）', inverseRate],
  ['触发确认', '确认时延中位', durationBaseline],
  ['触发确认', '无确认回帖率', inverseRate],
  [executionStages, '阶段失败率', inverseRate],
  [executionStages, '阶段耗时中位', durationBaseline],
  ['触发确认及执行阶段', '平台及待定失败率', inverseRate],
  [feedbackAndRepair, '首次失败反馈时延', durationBaseline],
  [feedbackAndRepair, '失败告知覆盖率', '覆盖率百分数'],
  [feedbackAndRepair, '重复执行机时占比', inverseRate],
  [feedbackAndRepair, '重试再失败率(滚动 7 日)', inverseRate],
  [feedbackAndRepair, '失败修复时长（近 7 日中位数）', durationBaseline],
].map(([stage, label, scoreRule]) => ({
  stage,
  label,
  scoreRule,
  metric: getCiMetricDefinition(label),
}));

const grades = [
  ['A', '90–100'],
  ['B', '75–89'],
  ['C', '60–74'],
  ['D', '40–59'],
  ['F', '0–39'],
];

type CiScoreRuleProps = {
  weekly?: boolean;
  showHeading?: boolean;
};

export const CiScoreRulePanel: React.FC<CiScoreRuleProps> = ({
  weekly = false,
  showHeading = true,
}) => (
  <div className="w-full space-y-6 text-[13px] leading-6 text-slate-700">
    {showHeading && (
      <div>
        <div className="text-sm font-semibold text-slate-900">
          社区工程体验报告得分说明
        </div>
        <p className="mt-2 text-slate-600">
          {ciScoringVersionLabel(CI_SCORING_VERSION)}
        </p>
      </div>
    )}
    <section className="space-y-4">
      <h3 className="text-[13px] font-semibold text-slate-900">
        一、阶段得分计算
      </h3>
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-slate-700">
          1.1 按业务团队有效痛点数确定分数区间
        </h4>
        <ScoreRuleTable
          headers={['业务团队有效痛点数', '阶段等级', '分数区间']}
        >
          {bands.map(([count, label, band]) => (
            <tr key={count}>
              <td className="whitespace-nowrap px-4 py-2.5">{count}</td>
              <td className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-800">
                {label}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-semibold text-slate-900">
                {band}
              </td>
            </tr>
          ))}
        </ScoreRuleTable>
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          {weekly
            ? '在同一仓库、流水线和观测周内，每个归段痛点计一次。待确认和有效痛点计入，已判无效和未映射到单一阶段的痛点跳过。'
            : '在同一仓库、流水线和观测日内，每个归段痛点计一次。待确认和有效痛点计入，已判无效和未映射到单一阶段的痛点跳过。'}
        </p>
        <p>
          痛点计分仅统计责任方为业务团队的痛点。平台、基础设施团队、开发者及未明确责任方的痛点均不计入阶段痛点数。周报以当前观测周生效的人工责任方为准。
        </p>
      </div>
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-slate-700">
          1.2 用指标均分计算档内得分
        </h4>
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          在分数区间内按有效指标均分线性计算。整个阶段有证据完全阻塞时为 0
          分。已执行但没有任何业务侧有效指标分时（如构建准备只有平台侧指标、指标全部缺测），不按未评估处理，直接取所在区间上限，只按有效痛点数定分。阶段未执行时显示未评估。
        </p>
        <pre className="overflow-x-auto rounded-xl bg-slate-900 px-4 py-3 text-xs leading-5 text-slate-100">
          阶段分 = 四舍五入(区间下限 + 区间宽度 × 有效指标均分 ÷ 100)
          {
            '\n无业务侧有效指标分：阶段分 = 区间上限（0 个痛点 100、1 个 94、2 个 79、3 个及以上 59）'
          }
        </pre>
      </div>
    </section>
    <section className="space-y-3">
      <h3 className="text-[13px] font-semibold text-slate-900">
        二、阶段指标说明
      </h3>
      {weekly ? (
        <>
          <p className="rounded-xl bg-blue-50 px-4 py-3 text-blue-900">
            综合体验评分只计入业务侧（项目侧）指标和业务团队有效痛点。平台/基建侧指标仅供诊断，不参与阶段指标均分和综合体验评分。
          </p>
          <p>
            构建准备只有平台侧指标（含阶段耗时），不参与指标均分。静态检查、编译、测试验证分别展示代码检查、代码验证、功能验证的
            P50
            耗时，计分统一使用门禁与构建效率的端到端得分。测试验证还计入业务侧
            Flaky 率和测试异常崩溃/超时率，反馈与修复只计入业务侧 Flaky 率。
          </p>
          <p>{scoreScale}</p>
          <ScoreRuleTable
            headers={[
              '适用阶段',
              '指标',
              '指标描述',
              '计算方式',
              '评分阈值与样本要求',
            ]}
          >
            {businessMetrics.map((metric) => (
              <tr key={metric.name} className="align-top">
                <td className="min-w-[8rem] px-4 py-2.5">
                  {metric.stages.join('、')}
                </td>
                <th
                  scope="row"
                  className="min-w-[9rem] px-4 py-2.5 font-medium text-slate-800"
                >
                  {metric.name}
                </th>
                <td className="min-w-[11rem] px-4 py-2.5">
                  {metric.description}
                </td>
                <td className="min-w-[11rem] px-4 py-2.5">
                  {metric.calculation}
                </td>
                <td className="min-w-[11rem] px-4 py-2.5">{metric.scale}</td>
              </tr>
            ))}
          </ScoreRuleTable>
          <p>
            同一阶段的有效业务指标等权。缺测或样本不足的指标跳过计分，0
            分参与计算。
          </p>
        </>
      ) : (
        <>
          <p>
            日报按阶段提供 0–100 分的指标得分，各有效指标等权。比例百分数按
            0–100 取值，例如失败率为 5% 时，指标得分为 95。
          </p>
          <ScoreRuleTable
            headers={['适用阶段', '指标', '指标描述', '计算方式', '指标得分']}
          >
            {stageMetrics.map(({ stage, label, scoreRule, metric }) =>
              metric ? (
                <tr key={label} className="align-top">
                  <td className="min-w-[7rem] px-4 py-2.5">{stage}</td>
                  <th
                    scope="row"
                    className="min-w-[9rem] px-4 py-2.5 font-medium text-slate-800"
                  >
                    {label}
                  </th>
                  <td className="min-w-[10rem] px-4 py-2.5">
                    {ciMetricPeriodText(metric.description, weekly)}
                  </td>
                  <td className="min-w-[12rem] whitespace-pre-line px-4 py-2.5">
                    {ciMetricPeriodText(getCiMetricCalculation(metric), weekly)}
                  </td>
                  <td className="min-w-[8rem] px-4 py-2.5">{scoreRule}</td>
                </tr>
              ) : null
            )}
          </ScoreRuleTable>
          <p>
            报告只列实际适用的阶段。触发确认在触发失败率与平台及待定失败率中选一项，执行阶段在阶段失败率与平台及待定失败率中选一项。
          </p>
          <p>
            <strong>耗时基线</strong>
            取同一指标此前最多 28
            个观测日的中位数。用报告日的指标值除以该基线，比值 0.8、1、2、2.5
            分别对应 100、80、20、0 分，中间按线性插值计算。比值低于 0.8 得 100
            分，高于 2.5 得 0 分。
          </p>
          <p>分母为零、缺少有效基线或没有样本时，该指标记为缺测，跳过计分。</p>
        </>
      )}
    </section>
    <section className="space-y-3">
      <h3 className="text-[13px] font-semibold text-slate-900">
        三、综合得分计算
      </h3>
      <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        各有分阶段等权平均。0 分参与平均，未评估阶段不占分母。
        {weekly
          ? '周报发布时根据整周指标和业务团队痛点计算得分，痛点有效性或责任方变化时重新计算。'
          : '报告上传时计算得分，管理员可按观测日重算。'}
      </p>
      <pre className="overflow-x-auto rounded-xl bg-slate-900 px-4 py-3 text-xs leading-5 text-slate-100">
        综合分 = 四舍五入(有效阶段分之和 ÷ 有效阶段数)
      </pre>
    </section>
    <section className="space-y-3">
      <h3 className="text-[13px] font-semibold text-slate-900">四、最终等级</h3>
      <ScoreRuleTable headers={['等级', '分数范围']}>
        {grades.map(([grade, range]) => (
          <tr key={grade}>
            <td className="px-4 py-2.5 font-semibold text-slate-900">
              {grade}
            </td>
            <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900">
              {range}
            </td>
          </tr>
        ))}
      </ScoreRuleTable>
    </section>
    <section className="space-y-3">
      <h3 className="text-[13px] font-semibold text-slate-900">五、计算示例</h3>
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <p>一个阶段有 1 个业务团队有效痛点，指标均分为 50，区间为 80–94。</p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 text-xs leading-5 text-slate-100">
          阶段分 = 四舍五入(80 + (94 − 80) × 50 ÷ 100) = 87
        </pre>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <p>
          构建准备只有平台侧指标，没有业务侧有效指标分，且有 0
          个业务团队有效痛点，区间为 95–100。
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 text-xs leading-5 text-slate-100">
          阶段分 = 区间上限 100（0 个痛点）
        </pre>
      </div>
    </section>
    <p>
      总览取各仓最新完整{weekly ? '周报' : '日报'}的 v2
      有效分数，用于计算均分、分布和排名。
    </p>
  </div>
);

export const CiScoreRuleTrigger: React.FC<{ weekly?: boolean }> = ({
  weekly,
}) => (
  <ExperienceScoreRulePopoverTrigger>
    <CiScoreRulePanel weekly={weekly} showHeading={false} />
  </ExperienceScoreRulePopoverTrigger>
);

export const CiBusinessScoreBadge: React.FC = () => (
  <Tooltip title="新版周报只统计业务团队痛点和业务侧指标，平台/基建侧指标不计分">
    <span className="inline-flex shrink-0 items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium leading-4 text-blue-700">
      业务侧评分
    </span>
  </Tooltip>
);
