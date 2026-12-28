import type {
  CiBoard,
  CiDimKey,
  CiProblem,
  CiProblemEvidence,
  CiRepoData,
  CiRepoKey,
  CiRootStatus,
  CiRun,
  CiStatus,
  CiVal,
} from './types';

export const isCiScore = (score: unknown): score is number =>
  typeof score === 'number' &&
  Number.isFinite(score) &&
  score >= 0 &&
  score <= 100;

export const CI_STAGE_ORDER = [
  '触发确认',
  '构建准备',
  '静态检查',
  '编译',
  '单元测试',
  '系统测试',
  '真机验证',
  '测试验证',
  '结果反馈',
  '修复重试',
  '反馈与修复',
];

export const getProblemRecommendations = (problem: CiProblem) => {
  if (Array.isArray(problem.recommendations))
    return problem.recommendations.filter(
      (item) => typeof item?.action === 'string' && item.action.trim()
    );
  const action = problem.root?.action?.trim();
  return action ? [{ action, executor: problem.root.dest?.trim() }] : [];
};

export const formatProblemEvidenceLocation = (
  evidence: CiProblemEvidence
): string => {
  if (typeof evidence === 'string') return '';
  return [
    evidence.run_id ? `Run ${evidence.run_id}` : '',
    evidence.step?.trim(),
    evidence.line != null && evidence.line !== '' ? `L${evidence.line}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
};

/** 仓库身份来自后端目录，支持新增仓库与后端提供的名称别名。 */
export const parseRepoKey = (
  value: string | string[] | undefined,
  catalog: Array<{ repo: string; name?: string; slug?: string }> = []
): CiRepoKey | null => {
  const raw = (Array.isArray(value) ? value[0] : value)?.trim().toLowerCase();
  if (!raw) return null;
  return (
    catalog.find((entry) =>
      [entry.repo, entry.name, entry.slug].some(
        (alias) => alias?.toLowerCase() === raw
      )
    )?.repo ?? null
  );
};

export const formatRunLabel = ({ n, id }: Pick<CiRun, 'n' | 'id'>) =>
  n != null ? `#${n}` : id || '—';

/** 证据链接以 API 仓库 URL 为基础；来源缺失时不构造猜测地址。 */
export const runURL = (repositoryUrl: string | undefined, id: string | null) =>
  repositoryUrl && id && !['-', '—'].includes(id) && /^[^/\s?#]+$/.test(id)
    ? `${repositoryUrl.replace(/\/$/, '')}/actions/runs/${encodeURIComponent(
        id
      )}`
    : undefined;
export const prURL = (
  repositoryUrl: string | undefined,
  n: string | number | null
) =>
  repositoryUrl && n != null && /^[1-9][0-9]*$/.test(String(n))
    ? `${repositoryUrl.replace(/\/$/, '')}/merge_requests/${encodeURIComponent(
        n
      )}`
    : undefined;

/**
 * CANN 已知仓库注册表，供静态汇总顺序和 slug 归一化使用。
 *
 * `key` 是页面状态与 query 内部使用的仓库键；`slug` 是 GitCode 项目名，即
 * https://gitcode.com/cann/<slug> —— 二者并不总是相同（如 ascdevkit → asc-devkit）；
 * `label` 是选择器/看板对外展示名。
 *
 * run/PR 外链使用 API 返回的仓库 URL；动态仓库目录决定选择器选项。
 */
export const CI_REPOS: ReadonlyArray<{
  key: CiRepoKey;
  slug: string;
  label: string;
}> = [
  { key: 'runtime', slug: 'runtime', label: 'runtime' },
  { key: 'opsnn', slug: 'ops-nn', label: 'ops-nn' },
  { key: 'opscv', slug: 'ops-cv', label: 'ops-cv' },
  { key: 'graphaf', slug: 'graph-autofusion', label: 'graph-autofusion' },
  { key: 'opstransformer', slug: 'ops-transformer', label: 'ops-transformer' },
  { key: 'hcomm', slug: 'hcomm', label: 'hcomm' },
  { key: 'pypto', slug: 'pypto', label: 'pypto' },
  { key: 'ascdevkit', slug: 'asc-devkit', label: 'asc-devkit' },
  { key: 'hccl', slug: 'hccl', label: 'hccl' },
  { key: 'hixl', slug: 'hixl', label: 'hixl' },
  { key: 'ptoisa', slug: 'ptoisa', label: 'ptoisa' },
  { key: 'oamtools', slug: 'oam-tools', label: 'oam-tools' },
  { key: 'amct', slug: 'amct', label: 'amct' },
  { key: 'opbase', slug: 'opbase', label: 'opbase' },
  { key: 'pyasc', slug: 'pyasc', label: 'pyasc' },
  { key: 'metadef', slug: 'metadef', label: 'metadef' },
  { key: 'asctools', slug: 'asc-tools', label: 'asc-tools' },
];

/**
 * repo key → 已知 GitCode 项目名。
 * 命中注册表返回 slug；未登记的 key 原样返回，保证 URL 可读且不会抛错。
 */
export const repoSlug = (repo: CiRepoKey): string =>
  CI_REPOS.find((r) => r.key === repo)?.slug ?? repo;

/**
 * 归一化 query 中的 repo 值：仓库键与 GitCode slug 均可（大小写不敏感），
 * 如 opsnn / ops-nn、ascdevkit / asc-devkit、opstransformer / ops-transformer。
 * 未知值回退 runtime，与详细看板默认仓一致。
 */
export const normalizeRepoKey = (
  value: string | string[] | undefined
): CiRepoKey => {
  const raw = (Array.isArray(value) ? value[0] : value)?.trim().toLowerCase();
  if (!raw) {
    return 'runtime';
  }
  const hit = CI_REPOS.find(
    (r) => r.key.toLowerCase() === raw || r.slug.toLowerCase() === raw
  );
  return hit ? hit.key : 'runtime';
};

/**
 * query 保留后端仓库键，以支持注册表之外的新仓库。
 */
export const repoKeyToQuery = (repo: CiRepoKey): string => repo;

/** 维度中文名 */
export const DIM_NAME: Record<CiDimKey, string> = {
  stability: '稳定性',
  efficiency: '效率',
  interaction: '交互体验',
  cost: '成本',
};

export const DIM_KEYS: CiDimKey[] = [
  'stability',
  'efficiency',
  'interaction',
  'cost',
];

/** 根因状态标签 */
export const ROOT_STATUS_LABEL: Record<CiRootStatus, string> = {
  known: '根因已核',
  partial: '部分已核（含推测）',
  guide: '分析指引',
  pending: '待人工判读',
};

/** 数值单元格式化：null → —；带 demo 返回 isDemo 标记供渲染层挂徽标 */
export const fmt = (
  x: CiVal | string | number | null | undefined
): { text: string; demo: boolean } => {
  if (x == null) {
    return { text: '—', demo: false };
  }
  if (typeof x === 'object') {
    return { text: x.v, demo: Boolean(x.demo) };
  }
  return { text: String(x), demo: false };
};

/** 秒 → 人类可读（≥120s 用 min，否则 s） */
export const mmss = (s: number | null | undefined): string => {
  if (s == null) {
    return '—';
  }
  return s >= 120 ? `${(s / 60).toFixed(1)} min` : `${s} s`;
};

/** 状态点填充色（维度卡状态圆点） */
export const statusDotClass: Record<CiStatus, string> = {
  red: 'bg-rose-500',
  yellow: 'bg-amber-500',
  green: 'bg-emerald-500',
};

/** 状态词文字色 */
export const statusWordClass: Record<CiStatus, string> = {
  red: 'text-rose-600',
  yellow: 'text-amber-600',
  green: 'text-emerald-600',
};

/** 根因状态徽章色 */
export const rootStatusBadgeClass: Record<CiRootStatus, string> = {
  known: 'border border-emerald-200 bg-emerald-50 text-emerald-700',
  partial: 'border border-amber-200 bg-amber-50 text-amber-700',
  guide: 'border border-sky-200 bg-sky-50 text-sky-700',
  pending: 'border border-rose-200 bg-rose-50 text-rose-700',
};

/** 周报优先使用已审核的身份，兼容旧看板和旅程数据。 */
export const problemKey = (p: {
  kb: string;
  title: string;
  tracking_key?: string;
}) => p.tracking_key || `${p.kb}::${p.title}`;

// ============ 共享计算 helpers（移植 dashboard.js 数学层，供总览与报告共用） ============

/** 从 CiVal/字符串/数字解析数字（取首个数字，去千分位逗号） */
export const num = (
  x: CiVal | string | number | null | undefined
): number | null => {
  if (x == null) {
    return null;
  }
  const raw = typeof x === 'object' ? x.v : x;
  const m = String(raw)
    .replace(/,/g, '')
    .match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
};

/** 中位数（忽略 null） */
export const median = (a: (number | null)[]): number | null => {
  const v = a
    .filter((x): x is number => x != null)
    .slice()
    .sort((p, q) => p - q);
  if (!v.length) {
    return null;
  }
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/** 求和（null 视作 0） */
export const sum = (a: (number | null)[]): number =>
  a.reduce<number>((p, q) => p + (q || 0), 0);

/** 首个非零值 */
export const firstNZ = (a: (number | null)[]): number | null =>
  a.find((v): v is number => v != null && v !== 0) ?? null;

/** 末个非零值 */
export const lastNZ = (a: (number | null)[]): number | null =>
  [...a].reverse().find((v): v is number => v != null && v !== 0) ?? null;

/** 数值格式化（整数直出，否则一位小数） */
export const fixed = (x: number | null | undefined): string =>
  x == null ? '—' : Number.isInteger(x) ? String(x) : x.toFixed(1);

export type CiDelta = {
  cls: 'good' | 'bad' | 'flat';
  arrow: string;
  word: string;
  txt: string;
};

/** 变化判读：按「越低越好/越高越好」给出 改善/恶化/持平（社区管理者视角） */
export const delta = (
  first: number | null,
  last: number | null,
  lowerBetter: boolean
): CiDelta => {
  if (first == null || last == null || first === last) {
    return { cls: 'flat', arrow: '→', word: '持平', txt: '' };
  }
  const up = last > first;
  const worse = lowerBetter ? up : !up;
  const pct =
    first !== 0 ? Math.round(((last - first) / Math.abs(first)) * 100) : null;
  return {
    cls: worse ? 'bad' : 'good',
    arrow: up ? '▲' : '▼',
    word: worse ? '恶化' : '改善',
    txt:
      (up ? '+' : '') + (pct != null ? `${pct}%` : (last - first).toFixed(1)),
  };
};

const dimOf = (b: CiBoard, k: CiDimKey) =>
  (b.dims || []).find((d) => d.key === k);

/** 按维度卡 vals 标签子串取数 */
export const pick = (b: CiBoard, k: CiDimKey, label: string): number | null => {
  const d = dimOf(b, k);
  const f = (d?.vals || []).find((v) => v[0].indexOf(label) >= 0);
  return f ? num(f[1]) : null;
};

/** 按 board.meta 标签子串取数 */
export const metaNum = (b: CiBoard, label: string): number | null => {
  const f = (b.meta || []).find((m) => m[0].indexOf(label) >= 0);
  return f ? num(f[1]) : null;
};

export type CiDaySeries = {
  days: string[];
  finish: (number | null)[];
  plat: (number | null)[];
  waste: (number | null)[];
  dur: (number | null)[];
  block: (number | null)[];
  hours: (number | null)[];
};

/** 全窗逐日序列（仓库级，与 grain 无关；对应 dashboard daySeries） */
export const daySeries = (d: CiRepoData): CiDaySeries => {
  const { days } = d;
  return {
    days,
    finish: days.map((dt) => metaNum(d.boards[dt], '完结失败率')),
    plat: days.map((dt) =>
      pick(d.boards[dt], 'stability', 'Action 平台失败率')
    ),
    waste: days.map((dt) => pick(d.boards[dt], 'cost', '无效机时')),
    dur: days.map((dt) => pick(d.boards[dt], 'efficiency', '流水线时长 中位')),
    block: days.map((dt) => pick(d.boards[dt], 'interaction', 'CI 阻塞 PR')),
    hours: days.map((dt) => pick(d.boards[dt], 'cost', '机时 (全部池)')),
  };
};

/** 平台能力就绪（与 PlatformObservability 的 5/12 一致） */
export const CI_CAP_OK = 5;
export const CI_CAP_TOTAL = 12;
