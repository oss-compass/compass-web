# 社区工程报告源 JSON 上传契约

适用于社区工程总览、单仓日报与周报、上传审核和日报评分刷新。新产出的报告统一使用 **痛点 V2 + CI 评分输入 V1**。同一文件可包含多个仓库，每个仓库可上传多个日报、多个周报，或混合上传。

通过 `POST {API_BASE}/user-journey/ci-experience/ci-data/upload-all` 上传 UTF-8 JSON，multipart 字段为 `files`，鉴权使用 `X-Admin-Token`。上传结果在文件的 `reviews[]` 中返回，包含各仓日报批次和各周报的结果。审核通过后发布。补传应提供对应周期的整份报告，**同仓同日或同仓同周整份替换**。日报按仓库暂存，周报按仓库和周起始日暂存，两者独立。

## 1. 文件与日报

| 路径                                           | 类型            | 填写要求                                                                                                                                         |
| ---------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `_meta.pain_schema_version`                    | 整数            | 固定 `2`，启用下文的痛点结构。                                                                                                                   |
| `_meta.ci_scoring_input_version`               | 整数            | 固定 `1`，声明使用阶段独立指标分。                                                                                                               |
| `_meta.generated_at`                           | ISO 8601 字符串 | 建议提供，含时区。表示源报告生成时间，入库时间由后端记录。                                                                                       |
| `_meta.dict_version`、`_meta.rulebook_version` | 字符串          | 有实际指标字典或判据版本时提供。文件级判据版本适用于共用该版本的报告。                                                                           |
| `<仓库键>`                                     | 对象            | 与平台已登记的报告键一致。报告键也是历史数据和痛点追踪的身份。例如既有报告键为 `opsnn` 时，`name` 可填 `ops-nn`，不要擅自把外层键改成 `ops-nn`。 |
| `<仓库键>.name`                                | 非空字符串      | 仓库短名，例如 `ops-nn`。用于仓库展示和生成链接。                                                                                                |
| `<仓库键>.workflow`                            | 非空字符串      | 流水线标识，保持与已发布报告一致。用于评分判断、报告校验及痛点追踪。                                                                             |
| `<仓库键>.days`                                | 非空字符串数组  | 上传日报时必填，使用 `YYYY-MM-DD`，去重并升序。缺报日期不造空日。仅上传周报时可省略。                                                            |
| `<仓库键>.boards`                              | 对象            | 上传日报时必填，以日期为键，和 `days` 一一对应。仅上传周报时可省略。                                                                             |
| `<仓库键>.weekly_reports`                      | 对象            | 上传周报时提供，以周一起始日期为键，可填写一个或多个观测周。仅上传日报时可省略。                                                                 |
| `boards[日期].report_status`                   | 枚举            | 必填。`finalized` 已定稿，`partial` 进行中。进行中不参与评分，不能覆盖已发布的定稿。                                                             |
| `boards[日期].journey`                         | 数组            | 必填。按旅程顺序提交该日报涉及的阶段，规则见下文。                                                                                               |
| `boards[日期].problems`                        | 数组            | 必填。无痛点传 `[]`。每个痛点只写一次，后端按阶段派生旅程明细。                                                                                  |
| `boards[日期].dims`                            | 数组            | 有仓库观测值时提供维度、名称和指标值，见第 3 节。                                                                                                |
| `boards[日期].scores.dims`                     | 对象            | 有仓库维度分、独立仓库指标分时提供，见第 3 节。由后端写入综合分和等级。                                                                          |
| `boards[日期].common`                          | 对象            | 当天有跨仓共性快照时提供，见第 5 节。                                                                                                            |
| `boards[日期].rulebook_version`                | 字符串          | 各日期使用不同判据版本时按日填写。                                                                                                               |
| `boards[日期].tracking_workflow`               | 字符串          | 仅用于明确保留某历史日的追踪流水线，例如在流水线标识切换后补传旧日。同一流水线的新日报用仓库级 `workflow` 即可。                                 |

定稿日可以全部阶段未评估，综合分为 `null`。总览仍按完整日和可用评分判定各项统计样本，不能把未评估写成零分。仓库所属团队、仓库地址、上下线状态来自平台仓库登记，报告生成方不用上传这些字段。

## 2. 旅程阶段和评分输入

阶段标准顺序为触发确认、构建准备、静态检查、编译、单元测试、系统测试、真机验证、结果反馈、修复重试。不要用流水线内部任务名替代阶段标准名。同一日报内每个阶段只出现一次。

| 阶段字段                                     | 类型       | 填写要求                                                                                                                                                                    |
| -------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `seg`                                        | 标准阶段名 | 必填。与 `problems[].seg` 或 `seg_cross[]` 对齐。                                                                                                                           |
| `scoring_input.state`                        | 枚举       | 必填。`evaluated` 有可用评估输入，`not_evaluated` 未执行、未采集或不适用，`blocked` 整个阶段有证据完全阻塞。                                                                |
| `scoring_input.metrics`                      | 对象数组   | 必填。每项为 `{"metric_id":"阶段允许的指标 ID","score":数值或 null}`。同阶段内 ID 唯一。未评估可传 `[]`，缺测指标传 `null` 或省略整项。                                     |
| `scoring_input.block_reason`                 | 非空字符串 | `blocked` 时必填，说明实测阻塞依据。可关联的证据和执行记录同时写入相应痛点。                                                                                                |
| `cells.<维度键>.name`、`cells.<维度键>.disp` | 字符串     | 阶段有真实观测时提供。分别为指标名称和已经格式化的实测值，如 `"阶段失败率（全车道）"`、`"5%"`。用于全景图的指标计数、阶段详情和指标说明。只发实际观测的维度，零值照常上传。 |
| `cells.<维度键>.fallback`                    | 布尔值     | 新日报省略仓库级回退格。保留旧回退格时必须保留 `true`，前端据此跳过它。                                                                                                     |
| `parallel`                                   | 布尔值     | 并行阶段填 `true`，用于全景图。普通阶段可省略。                                                                                                                             |
| `description`                                | 字符串     | 阶段说明有仓库特定内容时提供。省略时报告页使用标准说明。                                                                                                                    |

`score` 是 **0–100 的数值**（含边界，可有小数）或 `null`，不接收字符串、布尔值。输入是独立指标分，生成方先从真实观测和历史基线计算指标分，再交给后端按有效归段痛点数定档并计算阶段分、综合分及等级。缺失分母、有效样本或基线时不造分。后端评分刷新仍使用这组独立输入；仅更新痛点判定不需要重新上传指标。

| 适用阶段           | `metric_id`                     | 计算口径                                                                                                                    |
| ------------------ | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 触发确认           | `trigger_failure_rate`          | 触发或启动失败 Run 数 ÷ 适用 Run 数，指标分为 100 减该比例百分数。                                                          |
| 触发确认           | `confirmation_duration`         | 仅统计 30 分钟内收到成功确认的触发评论，取确认耗时中位数，再按历史耗时基线换算。                                            |
| 触发确认           | `missing_confirmation_rate`     | 30 分钟内未收到成功确认的触发评论数 ÷ 触发评论总数，指标分为 100 减该比例百分数。                                           |
| 构建准备至真机验证 | `run_failure_rate`              | 本阶段全车道失败 Run 数 ÷ 触达该阶段的 Run 数，指标分为 100 减该比例百分数。                                                |
| 构建准备至真机验证 | `stage_duration`                | 各 Run 在本阶段的耗时当日中位数。多个任务并行时取最慢任务耗时，再按历史耗时基线换算。                                       |
| 触发确认及执行阶段 | `platform_pending_failure_rate` | 平台原因或原因待定的失败 Run 数 ÷ 对应的适用触发 Run 数或阶段触达 Run 数，指标分为 100 减该比例百分数。                     |
| 结果反馈           | `code_failure_ttff`             | 代码失败 Run 从开始运行到首个失败步骤结束的耗时中位数，再按历史耗时基线换算。                                               |
| 结果反馈           | `failure_notification_coverage` | 结束后 24 小时内对应 PR 已打失败标签的失败执行数 ÷ 关联 PR 的失败执行数，直接使用覆盖率百分数。                             |
| 修复重试           | `repeat_run_machine_time_ratio` | 按 PR 和提交分组，第 2 次及以后的执行机时之和 ÷ 当日总机时，指标分为 100 减该比例百分数。机时仅含实际运行时间。             |
| 修复重试           | `retry_failure_rate`            | 近 7 日内，同一 PR 的下一次完结运行仍失败的失败次数 ÷ 同一 PR 内有下一次完结运行的失败总次数，指标分为 100 减该比例百分数。 |
| 修复重试           | `failure_repair_duration`       | 截至当天的 7 天内，按 PR 计算首次失败结束至之后首次成功结束的用时，取中位数，再按历史耗时基线换算。                         |

同一触发确认阶段的 `trigger_failure_rate` 与 `platform_pending_failure_rate` 二选一。同一执行阶段的 `run_failure_rate` 与 `platform_pending_failure_rate` 二选一。未采集失败率的阶段可省略对应指标。历史耗时基线取同一指标此前最多 28 个观测日的中位数。报告日指标值与基线的比值在 0.8、1、2、2.5 时分别得 100、80、20、0 分，区间内线性插值，两端取 100 或 0。比如本阶段失败率为 5%，对应指标分为 95。

## 3. 报告概览观测值与总览指标排行

维度键统一使用 `stability`（稳定性）、`efficiency`（效率）、`interaction`（交互体验）、`cost`（成本）。

| 路径                                    | 填写要求                                                                                                                                                                            |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dims[].key`、`dims[].name`             | 维度键及中文名称。用于总览分组和报告上下文。                                                                                                                                        |
| `dims[].vals`                           | 该维度已观测的指标，使用 `[指标名称, {"v":"显示值"}]`。建议报告顶部两项统一用名称 **平台失败率**、**整体按时完成率**，值传 `"5%"` 这种百分比字符串。有实测值时请保留，包括 `"0%"`。 |
| `dims[].s`                              | 可选。若继续提供后端报告上下文的原始维度风险状态，填 `red`、`yellow` 或 `green`。                                                                                                   |
| `scores.dims.<维度键>.metrics`          | `{实际指标名称: 0–100 数值或 null}`。总览 TOP5/BOTTOM5 直接读取此处；有实际指标分时要继续上报。显示名称应与指标口径保持稳定。                                                       |
| `scores.dims.<维度键>.score`、`weights` | 有现成的仓库维度分或真实权重时保留。维度分是数值或 `null`，权重是按指标名索引的数值对象。用于报告上下文和审核预览。不要用旧的权重或维度分替代阶段评分输入。                         |

报告顶部的「平台失败率」为平台原因造成的失败次数占已判定失败原因的失败次数的比例。「整体按时完成率」为 30 分钟内完成的执行占当日已完成执行的比例，成功和失败计入，取消排除。这两项显示实际百分比。阶段 `scoring_input.metrics` 是另一条独立计分输入。

旧格式 `metrics.<维度键>[].label/cur` 仍可提供报告顶部这两项，且读取优先级高于 `dims[].vals`。切换时先将旧表里这两项实际展示的值迁入 `dims[].vals`，再省略重复指标表。两个来源已有不同值时，核实同日、同口径后以真实值为准。若有明确的旧指标表调用方，再保留其需要的独有观测值、基线和说明。真实观测不要标为示例，未知时省略观测行，避免把未知填成 `"0%"`。

## 4. 痛点、证据与执行记录

| `problems[]` 字段                      | 类型及填写要求                                                                                                                                                                                                                     |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kb`、`title`                          | 必填非空字符串。分别为问题类型键、标题。`[dimkey,kb,title]` 识别同一痛点，影响去重、跨日状态匹配、有效性和评分。相同问题保持稳定，同日禁止重复。                                                                                   |
| `dimkey`、`pri`                        | 必填。维度键见上节。严重等级填 `P0`、`P1` 或 `P2`，显示名和颜色由页面处理。                                                                                                                                                        |
| `seg`、`seg_cross`                     | `seg` 必填标准阶段名或 `null`，映射不到单个阶段时填 `null`。有已知的跨段范围再填 `seg_cross` 标准阶段名数组。所引用的阶段必须存在于当日旅程。只有 `seg` 指定的主阶段会计入定档，`seg_cross` 用于总览定位，不会在其他阶段重复计分。 |
| `responsible_party`                    | 必填非空字符串。填写报告归因的责任方，待判可填 `"待确认"`。人工维护值在页面优先显示。                                                                                                                                              |
| `responsible_person`                   | 可选。确有责任人信息时保留，痛点处理列表仍会读取。                                                                                                                                                                                 |
| `owner`、`cls`、`mech`、`sig`          | 可选。已有的原报告归因、分类、机理和审核签名按实保留。用于痛点处理详情、报告分类上下文或判据审核证据。                                                                                                                             |
| `impact_runs`、`impact_prs`            | 必填非负整数或 `null`。分别填真实受影响 Run 和 PR 的去重总数，均不得小于关联记录中相应 ID 的去重数量。`null` 为未知，`0` 为已知零，不用证据列表长度代替总量。                                                                      |
| `root_cause`                           | 必填对象。`status` 取 `known`（已核）、`partial`（部分已核）、`guide`（指引）、`pending`（待核）。`summary` 为必填的非空分析。待核部分可填非空 `hypothesis`，已核不填此字段。                                                      |
| `evidence`                             | 必填数组。每项必填非空 `text`。已知时可提供 `run_id`、`step`、`line`。关联 Run 必须出现在本痛点的 `runs`；行号为正整数。已核或部分已核的根因至少提供一条证据。没有证据时用 `[]`，根因状态应与事实一致。                            |
| `runs`                                 | 必填数组。未关联执行记录用 `[]`。每项结构见下表。                                                                                                                                                                                  |
| `recommendations`                      | 必填非空数组。每项提供非空 `action`，已知执行方可用非空 `executor`。多条分别写。                                                                                                                                                   |
| `is_common_issue`、`common_issue_type` | 可选。有共性标记时使用布尔值和非空类型名。非空类型也会被视为共性，影响共性问题筛选/统计。跨仓分组另用第 5 节快照。                                                                                                                 |
| `rule_id`、`rulebook_version`          | 可选。能关联实际判据时提供精确 ID 和版本。保留卡片及执行级的真实关联，避免审核歧义。                                                                                                                                               |
| `problem_id`                           | 可选。已有稳定值时原样延续，参与执行审核实例定位。不要为存量审核记录重新生成。                                                                                                                                                     |

| `runs[]` 字段                 | 类型及填写要求                                                                                                                     |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `id`                          | 必填真实 Run ID 字符串，用于执行链接、证据关联和审核定位。不可包含空白、斜杠、`?` 或 `#`。                                         |
| `n`、`pr`                     | 必填键。`n` 为正整数执行编号，`pr` 为不带 `#` 的正整数字符串。未知填 `null`。                                                      |
| `t`、`stage`、`job`           | 必填键。触发时间推荐 ISO 8601 含时区。步骤和任务使用数据源里的真实名称。未知项填 `null`。步骤和任务还参与执行审核定位。            |
| `msg`                         | 必填键。上传完整、脱敏的相关失败信息，保留换行。页面列表预览一行，点开后读取同一字段全文。未知填 `null`，不传 `"—"` 或截断的摘要。 |
| `rule_id`、`rulebook_version` | 可选。该执行使用特定判据时填其真实 ID 和版本，优先于兜底的卡片或日报关联。默认版本相同时可在相应公共层声明。                       |

证据 `run_id/step/line`、执行的 `id/pr` 足以构造当前页面的链接。对已存在执行审核的日报，补传前仍需参照第 6 节的审核兼容说明。

## 5. 跨仓共性问题快照

有跨仓聚合结果的定稿日，使用 `boards[日期].common`。已观测且没有符合条件的共性项时传同结构的 `"problems": []`，未做跨仓观测时省略 `common`。同日多个仓库携带快照时必须使用同一份完整结果，后端每天只选一个版本，不合并各仓的片段。

| 路径                          | 保留字段                                                                                                                                                                                                                                |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `common`                      | `schema` 固定 `"pain-metrics-2.common/1"`，`date` 为对应的日报日期，`problems` 为数组。                                                                                                                                                 |
| `common.problems[]`           | 必填 `id`、`name`、`pri`、`runs`、`prs`。有值时保留 `segments`（阶段名数组）、`responsibility`（责任归类）、`chronic`（布尔值）、`representative_cause`（代表性原因）。同一问题跨日沿用稳定分组标识，现有的末尾日期后缀规则可继续沿用。 |
| `common.problems[].by_repo[]` | 每个成员提供 `repo`、`runs`、`prs`。成员仓名用可匹配平台报告的仓库键或短名。有需要展示的步骤和原因时提供 `cards[]`，卡片仅需 `step`、`cause`。                                                                                          |

`runs` 和 `prs` 使用实际非负整数。快照组及各成员分别记录真实影响数。成员仓库因下线被过滤时，后端用剩余成员的影响数重算展示。

## 6. 旧字段删减和补传边界

| 旧字段或结构                                                                                                                                           | 新产出如何处理                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `_meta.dates/repos/source`、`boards[日期].date/wf`                                                                                                     | 新报告由外层仓库键、`days`、日期键和 `workflow` 表明身份，无需重复。旧 `_meta.caliber` 用于识别旧评分口径，显式提供新评分输入后可省略。                                                                                                                      |
| `board.scores.total/grade/caliber`、`journey[].segscore`                                                                                               | 可选，保留源报告的旧综合分、旧等级、旧评分口径和旧阶段分供对照。上传仍需提供新版 `scoring_input`。发布时后端把这组旧值存入 `board.legacy_scores`，并把相应正式分数字段写成新版结果。建议同时提供旧口径 `scores.caliber`。                                    |
| `scores.total_old`、`journey[].segscore_old` 及已有旧业务评分与解释（如 `biz_score/biz_why/biz_explain/biz_kinds/biz_rule/biz_segs/ceiling`）          | 可按需随源数据保留，供对照或排查。新版阶段分与综合分的计算均不使用这些值。仍有实际仓库指标分时，继续提供 `scores.dims`。                                                                                                                                     |
| `scores.scoring_version`、`board.scoring/legacy_scores/score_history/scoring_input_origin`                                                             | 由后端维护，生成方无需上传。旧分按上面的源字段提供，由后端生成 `legacy_scores`。                                                                                                                                                                             |
| `board.scores.n_runs/not_counted/platform_failures_excluded/thin_sample/feedback_algo`、新日报中的 `scores.note/low_confidence`、`board.scoring_rules` | 新评分规则弹窗和阶段得分不依赖旧计算痕迹及旧说明。旧报告上下文字段在旧报告上保留。若上下文消费者仍使用 `low_confidence` 传达实际质量标记，新报告可继续按实提供。                                                                                             |
| `board.default_dim/diag/matrices/journey_extra/longterm/rolling7d/staticcheck`、`dims[].mscores/score/note/probn/spark/toppri/word`                    | 新版总览、旅程和报告概览无此依赖。滚动指标仍按实际窗口计算，结果进入 `scoring_input` 或相应观测字段。                                                                                                                                                        |
| `journey[].trend/hotspots/pgroup/stages`、`cells.*.word/owner/probn/score`                                                                             | 新版阶段图按后端阶段分定档，阶段详情读真实观测。旧阶段分迁移可能依赖 `cells.*.score/probn`，新报告在确认已提供完整 `scoring_input` 后省略。                                                                                                                  |
| `weekly`、`board.meta/journey_note`、`journey[].stats/bare`                                                                                            | 当前页面使用评分投影和日报痛点数据。旧全量或兼容总览接口仍返回部分周汇总、元数据和阶段映射，旧评分迁移也会读取计数。新报告可省略这些兼容字段。确有旧消费者时保留其所需子集，尤其是 `weekly.dimcmp/matrices.cost/probs`、`meta` 和 `bare`。                   |
| `problems[].dim/impact/root`、`journey[].problems`                                                                                                     | V2 直接用 `dimkey`、`impact_runs/impact_prs`、`root_cause/evidence/recommendations` 和日报 `problems`。后端自动派生兼容读结构及旅程内痛点，源文件无需双写。                                                                                                  |
| `problems[].kind/lane/id/members/owner_basis/prs/reruns/seg_hint/sig_share/criteria_hits/criteria_snapshot_version/log_lines/stages`                   | 当前痛点追踪用 `dimkey/kb/title`，阶段归属用 `seg/seg_cross`，执行审核用真实判据引用及证据。新日报可省略这些旧派生项，真实证据保留在 `evidence` 和 `runs[].msg`。旧 `id` 不要机械迁为 `problem_id`。                                                         |
| `runs[].criteria/criteria_used/fusion/log_lines/quotes/slice_id/step/seg/run_url/pr_url`                                                               | 新日期用标准 Run 字段、真实判据引用和完整脱敏 `msg`。必要的已核内容写入 `evidence[]`。执行审核后端会对整个 Run 对象及证据计算版本，因此**已存在执行审核的日期不要为了删字段而补传**。确需补传时保留原审核涉及的 Run 对象和证据，或接受内容变更触发重新审核。 |
| `common.counts/other_dates_checked/owners_filter/repos_covered/repos_requested/single_repo_mechanisms` 及快照组冗余摘要                                | 新快照按第 5 节字段输出。成员和卡片的影响数、步骤和原因仍按该节保留，其他调试明细留在生成端。                                                                                                                                                                |

这份契约用于后续生成与必要的补传。不要批量改写已发布历史日报。仍依赖自动恢复评分的流水线，应先切换到显式 `scoring_input`。之后可按需保留旧分供对照，并精简旧观测兼容字段。现有上传入口继续接受旧格式。

## 7. 周报数据

周报使用 `<仓库键>.weekly_reports["YYYY-MM-DD"]`。键是周一日期，`week_end` 是同一周的周日日期，起止日均包含。周界按北京时间统计。例 `2026-11-30` 至 `2026-12-06`。周报应在周度观测定稿后上传，`report_status` 固定为 `finalized`。

| 周报字段                                           | 填写要求                                                                                                    |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `week_end`                                         | 必填，必须是周一起始日加 6 天。                                                                             |
| `report_status`                                    | 必填，固定 `finalized`。                                                                                    |
| `journey`                                          | 必填，沿用日报阶段名和指标 ID。每个阶段必须显式携带 `scoring_input`，阶段观测的 `cells` 填周度实测值。      |
| `problems`                                         | 必填，沿用痛点 V2。影响量按整周去重，证据与关联 Run 指向真实记录。同一问题在同一周只写一次。无痛点传 `[]`。 |
| `dims`、`scores.dims`                              | 有周度观测值、维度分或独立指标分时提供，结构与日报相同。                                                    |
| `rulebook_version`                                 | 可选，传本周实际使用的判据版本。                                                                            |
| `scores.total/grade/caliber`、`journey[].segscore` | 可选，旧口径的周度分可保留，发布时进入 `legacy_scores` 供参考。                                             |

报告生成方按整周观测样本统计指标并提交独立指标分。比例指标使用整周合计的分子和分母，耗时分位数按整周样本直接统计。耗时分换算使用同口径历史周度基线，沿用第 2 节的比值映射，缺有效基线时填 `null`。后端按本周的痛点和独立指标分计算阶段分与综合分，不对七天的日报分取平均。周报中的痛点和关联执行记录供查看，痛点处理和执行判据审核仍在各自所属日报操作。周报可独立发布，日报总览和日报评分刷新继续基于日报。

同仓同周再次上传会替换上一份待审版本，旧审核版本不能继续通过。新版本审核通过后整份替换已发布周报。不同周和日报各自保存。周报的上传结果项返回 `original_type: "weekly"`、`repo`、`week` 与审核信息。

报告日期下拉同时显示可用日报和周报。读接口为 `GET /ci-data/report?repo=<仓库键>&week=<周一日期>`，日报仍用 `day`，两个参数不可同时传。响应的 `available_weeks` 和 `selected_week` 提供 `week_start/week_end`，周报正文中 `selected_day` 和 `boards` 使用同一个周一日期作为索引。只上传周报时，可以省略 `days` 和 `boards`。文件中既有的 `weekly` 是旧周汇总结构，周报使用独立的 `weekly_reports`。

文件级版本声明适用于该文件的所有仓库和周期。混合文件中的日报痛点也使用 V2。仍使用旧格式的日报可作为另一个 JSON 文件放在同一次 multipart 请求中。

## 8. 完整 JSON 样例

下面是虚构数据，演示同一仓库上传两份日报和一份完整周报。第一份日报已定稿，编译阶段有 1 个有效痛点，指标均分 90，新版阶段分和综合分均为 93。旧综合分 82 和旧编译分 80 可在 `legacy_scores` 对照。第二份日报仍在进行中。周报使用该周的独立数据。

```json
{
  "_meta": {
    "pain_schema_version": 2,
    "ci_scoring_input_version": 1,
    "generated_at": "2026-12-07T09:00:00+08:00",
    "dict_version": "ci-metrics-1",
    "rulebook_version": "example-rulebook-1"
  },
  "opsnn": {
    "name": "ops-nn",
    "workflow": "PR-pipeline_ops-nn",
    "days": ["2026-11-30", "2026-12-01"],
    "boards": {
      "2026-11-30": {
        "report_status": "finalized",
        "dims": [
          {
            "key": "stability",
            "name": "稳定性",
            "vals": [["平台失败率", { "v": "5%" }]]
          },
          {
            "key": "efficiency",
            "name": "效率",
            "vals": [["整体按时完成率", { "v": "92%" }]]
          }
        ],
        "scores": {
          "caliber": "score-v0.9.0-20261123",
          "total": 82,
          "grade": "B",
          "dims": {
            "stability": { "metrics": { "平台失败率": 95 } },
            "efficiency": { "metrics": { "整体按时完成率": 92 } }
          }
        },
        "journey": [
          {
            "seg": "编译",
            "segscore": 80,
            "scoring_input": {
              "state": "evaluated",
              "metrics": [
                { "metric_id": "run_failure_rate", "score": 95 },
                { "metric_id": "stage_duration", "score": 85 }
              ]
            },
            "cells": {
              "stability": { "name": "阶段失败率（全车道）", "disp": "5%" },
              "efficiency": { "name": "阶段耗时中位", "disp": "3.2 min" }
            }
          }
        ],
        "problems": [
          {
            "kb": "compile_missing_header",
            "title": "编译任务缺少声明所需的头文件",
            "seg": "编译",
            "pri": "P1",
            "responsible_party": "业务团队",
            "dimkey": "stability",
            "impact_runs": 1,
            "impact_prs": 1,
            "root_cause": {
              "status": "known",
              "summary": "编译目标引用了新增类型，源文件未包含声明该类型的头文件。"
            },
            "evidence": [
              {
                "text": "编译日志显示 example.cpp 中的 ExampleType 未声明。",
                "run_id": "12345678",
                "step": "compile",
                "line": 215
              }
            ],
            "runs": [
              {
                "id": "12345678",
                "n": 140,
                "pr": "233",
                "t": "2026-11-30T10:25:30+08:00",
                "stage": "compile",
                "job": "build-target",
                "msg": "example.cpp:42: error: 'ExampleType' was not declared\nCompilation terminated.",
                "rule_id": "code/compile/missing_header"
              }
            ],
            "recommendations": [
              {
                "action": "在编译目标中显式引入声明所需的头文件。",
                "executor": "业务团队"
              },
              { "action": "在相同编译配置下重新运行目标任务，确认问题已修复。" }
            ]
          }
        ],
        "common": {
          "schema": "pain-metrics-2.common/1",
          "date": "2026-11-30",
          "problems": [
            {
              "id": "compile_missing_header-2026-11-30",
              "name": "编译目标缺少头文件",
              "pri": "P1",
              "segments": ["编译"],
              "responsibility": "业务团队",
              "chronic": false,
              "runs": 2,
              "prs": 2,
              "representative_cause": "源文件没有引用声明所需的头文件。",
              "by_repo": [
                {
                  "repo": "ops-nn",
                  "runs": 1,
                  "prs": 1,
                  "cards": [
                    { "step": "compile", "cause": "新增类型缺少声明。" }
                  ]
                },
                { "repo": "ge", "runs": 1, "prs": 1 }
              ]
            }
          ]
        }
      },
      "2026-12-01": {
        "report_status": "partial",
        "journey": [
          {
            "seg": "编译",
            "scoring_input": { "state": "not_evaluated", "metrics": [] }
          }
        ],
        "problems": []
      }
    },
    "weekly_reports": {
      "2026-11-30": {
        "week_end": "2026-12-06",
        "report_status": "finalized",
        "dims": [
          {
            "key": "efficiency",
            "name": "效率",
            "vals": [["整体按时完成率", { "v": "94%" }]]
          }
        ],
        "journey": [
          {
            "seg": "编译",
            "scoring_input": {
              "state": "evaluated",
              "metrics": [
                { "metric_id": "run_failure_rate", "score": 98 },
                { "metric_id": "stage_duration", "score": 88 }
              ]
            },
            "cells": {
              "stability": { "name": "阶段失败率（全车道）", "disp": "2%" },
              "efficiency": { "name": "阶段耗时中位", "disp": "3.0 min" }
            }
          }
        ],
        "problems": []
      }
    }
  }
}
```

## 核对依据

- 上传审核、日期完整性、派生旅程和同日替换 [审核服务](../services/ci_report_review_service.py)、[数据集服务](../services/ci_dataset_service.py)。
- V2 字段验证、评分输入校验及刷新 [痛点契约](../services/ci_pain_contract.py)、[评分输入](../services/ci_scoring_input.py)、[评分计算](../services/ci_experience_scoring.py)、[评分刷新](../services/ci_scoring_refresh.py)。
- 后端观测值、跨仓共性快照及执行审核 [报告上下文](../services/ci_report_context_service.py)、[共性问题投影](../services/ci_common_issue_service.py)、[执行判据审核](../services/ci_run_rule_review_service.py)。
- 前端页面实际读取项 [报告概览观测值](../../compass-web/apps/web/src/modules/intelligent-analysis/DeveloperExperience/CiExperience/components/CiReport/overviewMetrics.ts)、[阶段观测](../../compass-web/apps/web/src/modules/intelligent-analysis/DeveloperExperience/CiExperience/components/CiReport/journeySummary.ts)、[总览指标排行](../../compass-web/apps/web/src/modules/intelligent-analysis/DeveloperExperience/CiExperience/components/CiOverview/communityMetrics.ts)。
