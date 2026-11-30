import React from 'react';
import ExperienceScoreRulePopoverTrigger from '../../../UserJourney/components/ExperienceScoreRulePopoverTrigger';
import ScoreRuleTable from '../../../UserJourney/components/ScoreRuleTable';
import { CI_SCORING_VERSION, ciScoringVersionLabel } from '../scoreVersion';

const bands = [
  ['0 个', '极致体验', '95–100'],
  ['1 个', '轻微影响', '80–94'],
  ['2 个', '显著影响', '60–79'],
  ['3 个及以上', '关键卡点', '1–59'],
  ['阶段完全阻塞', '完全阻塞', '0'],
];

const stageMetrics = [
  ['触发确认', '触发失败率、确认时延、无确认回帖率'],
  ['构建准备至真机验证', '阶段失败率、阶段耗时'],
  ['结果反馈', '代码失败首次反馈耗时、失败告知覆盖率'],
  ['修复重试', '重复执行机时占比、重试再失败率、修复耗时'],
];

const grades = [
  ['A', '90–100'],
  ['B', '75–89'],
  ['C', '60–74'],
  ['D', '40–59'],
  ['F', '0–39'],
];

type CiScoreRuleProps = {
  version: string;
  scope: 'overview' | 'report';
  legacyRules?: string | null;
};

export const CiScoreRulePanel: React.FC<CiScoreRuleProps> = ({
  version,
  scope,
  legacyRules,
}) => (
  <div className="w-full space-y-6 text-[13px] leading-6 text-slate-700">
    <div>
      <div className="text-sm font-semibold text-slate-900">
        社区工程体验报告得分说明
      </div>
      <p className="mt-2 text-slate-600">{ciScoringVersionLabel(version)}</p>
    </div>
    {version === CI_SCORING_VERSION ? (
      <>
        <section className="space-y-4">
          <h3 className="text-[13px] font-semibold text-slate-900">
            一、阶段得分计算
          </h3>
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-700">
              1.1 按有效痛点数确定分数区间
            </h4>
            <ScoreRuleTable headers={['有效痛点数', '阶段等级', '分数区间']}>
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
              在同一仓库、流水线和观测日内，每个归段痛点计一次。待确认和有效痛点计入，已判无效和未映射到单一阶段的痛点跳过。
            </p>
          </div>
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-700">
              1.2 用指标均分计算档内得分
            </h4>
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              在分数区间内按有效指标均分线性计算。整个阶段有证据完全阻塞时为 0
              分。未执行或无有效指标时显示未评估。
            </p>
            <pre className="overflow-x-auto rounded-xl bg-slate-900 px-4 py-3 text-xs leading-5 text-slate-100">
              阶段分 = 四舍五入(区间下限 + 区间宽度 × 有效指标均分 ÷ 100)
            </pre>
          </div>
        </section>
        <section className="space-y-3">
          <h3 className="text-[13px] font-semibold text-slate-900">
            二、阶段指标说明
          </h3>
          <p>
            日报按阶段提供 0–100
            分的指标得分，各有效指标等权。比例类按达标比例或失败比例换算，耗时类按各指标的历史基线换算。
          </p>
          <ScoreRuleTable headers={['适用阶段', '参与计分的指标']}>
            {stageMetrics.map(([stage, metrics]) => (
              <tr key={stage}>
                <td className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-800">
                  {stage}
                </td>
                <td className="px-4 py-2.5">{metrics}</td>
              </tr>
            ))}
          </ScoreRuleTable>
          <p>历史日报回算采用可核实的指标记录，缺测项跳过。</p>
        </section>
        <section className="space-y-3">
          <h3 className="text-[13px] font-semibold text-slate-900">
            三、综合得分计算
          </h3>
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            各有分阶段等权平均。0
            分参与平均，未评估阶段不占分母。报告上传时计算得分，管理员可按观测日重算。
          </p>
          <pre className="overflow-x-auto rounded-xl bg-slate-900 px-4 py-3 text-xs leading-5 text-slate-100">
            综合分 = 四舍五入(有效阶段分之和 ÷ 有效阶段数)
          </pre>
        </section>
        <section className="space-y-3">
          <h3 className="text-[13px] font-semibold text-slate-900">
            四、最终等级
          </h3>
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
          <h3 className="text-[13px] font-semibold text-slate-900">
            五、计算示例
          </h3>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p>一个阶段有 1 个有效痛点，指标均分为 50，区间为 80–94。</p>
            <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 text-xs leading-5 text-slate-100">
              阶段分 = 四舍五入(80 + (94 − 80) × 50 ÷ 100) = 87
            </pre>
          </div>
        </section>
      </>
    ) : legacyRules ? (
      <p className="whitespace-pre-wrap">{legacyRules}</p>
    ) : version === 'score-v0.9.0-20261123' ? (
      <p>
        综合分为九个旅程阶段中有分的阶段业务子分的等权均值。历史报告按业务可控项计分。
      </p>
    ) : version === 'score-v0.7.2-20260825' ? (
      <p>
        综合分为稳定性、效率、交互体验、成本四个仓库维度分的等权均值。阶段分由当时的阶段维度明细计算。
      </p>
    ) : (
      <p>该历史报告保留上传时的得分，源数据未提供完整的计算规则。</p>
    )}
    {scope === 'overview' ? (
      <p>
        总览按所选评分口径统计，取各仓最新完整日报的有效分数。不同评分口径分别计算均分、分布和排名。
      </p>
    ) : null}
  </div>
);

export const CiScoreRuleTrigger: React.FC<CiScoreRuleProps> = (props) => (
  <ExperienceScoreRulePopoverTrigger>
    <CiScoreRulePanel {...props} />
  </ExperienceScoreRulePopoverTrigger>
);
