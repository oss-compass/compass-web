import fs from 'fs/promises';
import path from 'path';

import type {
  RustLeaderboardChartItem,
  RustLeaderboardType,
  RustOrganizationRow,
  RustOverviewResponse,
  RustRegionRow,
} from '../types';

type RustDatasetCacheValue = {
  developers: RustRegionRow[];
  projects: RustRegionRow[];
  organizations: RustOrganizationRow[];
  metrics: RustOverviewResponse['metrics'];
  availableRegions: string[];
};

type RustLeaderboardQuery = {
  q?: string;
  regions?: string[];
  page?: number;
  pageSize?: number;
};

export type RustDataset = 'global' | 'creatio';

const rustDatasetPromises = new Map<
  RustDataset,
  Promise<RustDatasetCacheValue>
>();

function getCsvFileNames(dataset: RustDataset): {
  developers: string;
  organizations: string;
  projects: string;
} {
  if (dataset === 'creatio') {
    return {
      developers: '开发者_crate.csv',
      organizations: '开发者组织_crate.csv',
      projects: '项目_crate.csv',
    };
  }
  return {
    developers: '开发者.csv',
    organizations: '开发者组织.csv',
    projects: '项目.csv',
  };
}

function normalizeText(value: unknown): string {
  return String(value ?? '').trim();
}

function normalizeCountry(value: unknown): string {
  const text = normalizeText(value);
  if (!text) return '未知';

  const lower = text.toLowerCase();
  if (
    lower === 'unknown' ||
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'none' ||
    lower === 'n/a' ||
    lower === 'na'
  ) {
    return '未知';
  }

  return text;
}

function normalizeShare(value: unknown): string {
  return normalizeText(value) || '0.00%';
}

function parseInteger(value: unknown): number {
  const numeric = Number(
    String(value ?? '')
      .replace(/,/g, '')
      .trim()
  );
  return Number.isFinite(numeric) ? Math.round(numeric) : 0;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const normalizedText = text.replace(/^\uFEFF/, '');

  for (let index = 0; index < normalizedText.length; index += 1) {
    const char = normalizedText[index];
    const nextChar = normalizedText[index + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentCell += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === ',' && !inQuotes) {
      currentRow.push(currentCell);
      currentCell = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        index += 1;
      }
      currentRow.push(currentCell);
      if (currentRow.some((cell) => cell.trim().length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      continue;
    }

    currentCell += char;
  }

  currentRow.push(currentCell);
  if (currentRow.some((cell) => cell.trim().length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function toRecords(text: string): Record<string, string>[] {
  const rows = parseCsv(text);
  if (rows.length === 0) return [];

  const [headerRow, ...bodyRows] = rows;
  const headers = headerRow.map((header) => normalizeText(header));

  return bodyRows
    .filter((row) => row.some((cell) => normalizeText(cell).length > 0))
    .map((row) => {
      const record: Record<string, string> = {};
      headers.forEach((header, index) => {
        record[header] = normalizeText(row[index]);
      });
      return record;
    });
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export async function resolveRustDataDir(): Promise<string> {
  const candidates = [
    path.resolve(
      process.cwd(),
      'src',
      'modules',
      'intelligent-analysis',
      'Rust',
      'data_2026'
    ),
    path.resolve(
      process.cwd(),
      'apps',
      'web',
      'src',
      'modules',
      'intelligent-analysis',
      'Rust',
      'data_2026'
    ),
  ];

  for (const candidate of candidates) {
    if (await fileExists(candidate)) {
      return candidate;
    }
  }

  return candidates[0];
}

async function readCsvRecords(fileName: string) {
  const dataDir = await resolveRustDataDir();
  const filePath = path.join(dataDir, fileName);
  const content = await fs.readFile(filePath, 'utf8');
  return toRecords(content);
}

function buildRegionRows(
  records: Record<string, string>[],
  countKey: '开发者数量' | '项目数量'
): RustRegionRow[] {
  return records
    .map((record, index) => ({
      key: `${normalizeCountry(record.国家)}-${index + 1}`,
      排名: parseInteger(record.排名) || index + 1,
      国家: normalizeCountry(record.国家),
      数量: parseInteger(record[countKey]),
      占比: normalizeShare(record.占比),
    }))
    .sort((left, right) => left.排名 - right.排名);
}

function buildOrganizationRows(
  records: Record<string, string>[]
): RustOrganizationRow[] {
  const isUnknownOrganization = (value: string) => {
    const normalized = normalizeText(value).toLowerCase();
    return (
      !normalized ||
      normalized === 'unknown' ||
      normalized === '未知' ||
      normalized === '未知组织'
    );
  };

  const rows = records
    .map((record, index) => ({
      key: `${normalizeText(record.组织) || '未知组织'}-${index + 1}`,
      排名: parseInteger(record.排名) || index + 1,
      组织: normalizeText(record.组织) || '未知组织',
      所属国家: normalizeCountry(record.所属国家),
      开发者数量: parseInteger(record.开发者数量),
      占比: normalizeShare(record.占比),
    }))
    .sort((left, right) => {
      const leftUnknown =
        isUnknownOrganization(left.组织) &&
        normalizeCountry(left.所属国家) === '未知';
      const rightUnknown =
        isUnknownOrganization(right.组织) &&
        normalizeCountry(right.所属国家) === '未知';

      if (leftUnknown && !rightUnknown) return 1;
      if (!leftUnknown && rightUnknown) return -1;

      return left.排名 - right.排名;
    });

  return rows.map((row, index) => ({
    ...row,
    排名: index + 1,
  }));
}

function buildMetrics(input: {
  developers: RustRegionRow[];
  projects: RustRegionRow[];
  organizations: RustOrganizationRow[];
}): RustOverviewResponse['metrics'] {
  const countriesCount = new Set(
    [...input.developers, ...input.projects].map((item) => item.国家)
  ).size;

  return {
    developersTotal: input.developers.reduce((sum, item) => sum + item.数量, 0),
    projectsTotal: input.projects.reduce((sum, item) => sum + item.数量, 0),
    organizationsTotal: input.organizations.length,
    countriesCount,
  };
}

function getAvailableRegions(input: RustDatasetCacheValue) {
  return Array.from(
    new Set([
      ...input.developers.map((item) => item.国家),
      ...input.projects.map((item) => item.国家),
      ...input.organizations.map((item) => item.所属国家),
    ])
  );
}

async function createRustDatasetCache(
  dataset: RustDataset
): Promise<RustDatasetCacheValue> {
  const fileNames = getCsvFileNames(dataset);
  const [developerRecords, organizationRecords, projectRecords] =
    await Promise.all([
      readCsvRecords(fileNames.developers),
      readCsvRecords(fileNames.organizations),
      readCsvRecords(fileNames.projects),
    ]);

  const developers = buildRegionRows(developerRecords, '开发者数量');
  const projects = buildRegionRows(projectRecords, '项目数量');
  const organizations = buildOrganizationRows(organizationRecords);

  const cacheValue: RustDatasetCacheValue = {
    developers,
    projects,
    organizations,
    metrics: buildMetrics({ developers, projects, organizations }),
    availableRegions: [],
  };

  cacheValue.availableRegions = getAvailableRegions(cacheValue);

  return cacheValue;
}

async function getRustDatasetCache(
  dataset: RustDataset = 'global'
): Promise<RustDatasetCacheValue> {
  if (!rustDatasetPromises.has(dataset)) {
    rustDatasetPromises.set(dataset, createRustDatasetCache(dataset));
  }

  return rustDatasetPromises.get(dataset)!;
}

function normalizeLeaderboardType(value: unknown): RustLeaderboardType | null {
  const type = normalizeText(value);
  if (
    type === 'developers' ||
    type === 'organizations' ||
    type === 'projects'
  ) {
    return type;
  }
  return null;
}

function filterByRegions<T>(
  rows: T[],
  regions: string[],
  getRegion: (row: T) => string
): T[] {
  if (!Array.isArray(regions) || regions.length === 0) {
    return rows;
  }

  const regionSet = new Set(regions.map((region) => normalizeCountry(region)));
  return rows.filter((row) => regionSet.has(normalizeCountry(getRegion(row))));
}

function filterByKeyword(
  type: RustLeaderboardType,
  rows: Array<RustRegionRow | RustOrganizationRow>,
  keyword: string
) {
  if (!keyword) {
    return rows;
  }

  const normalizedKeyword = keyword.toLowerCase();

  return rows.filter((row) => {
    if (type === 'organizations') {
      const organizationRow = row as RustOrganizationRow;
      return [
        organizationRow.组织,
        organizationRow.所属国家,
        String(organizationRow.排名),
      ].some((field) => field.toLowerCase().includes(normalizedKeyword));
    }

    const regionRow = row as RustRegionRow;
    return [regionRow.国家, String(regionRow.排名)].some((field) =>
      field.toLowerCase().includes(normalizedKeyword)
    );
  });
}

function getLeaderboardRowName(
  type: RustLeaderboardType,
  row: RustRegionRow | RustOrganizationRow
): string {
  if (type === 'organizations') {
    return (row as RustOrganizationRow).组织;
  }

  return (row as RustRegionRow).国家;
}

function getLeaderboardRowValue(
  type: RustLeaderboardType,
  row: RustRegionRow | RustOrganizationRow
): number {
  if (type === 'organizations') {
    return (row as RustOrganizationRow).开发者数量;
  }

  return (row as RustRegionRow).数量;
}

function parseSharePercent(share: string): number {
  return parseFloat(share.replace('%', '').trim()) || 0;
}

function isUnknownName(name: string): boolean {
  const n = name.toLowerCase().trim();
  return !n || n === 'unknown' || n === '未知' || n === '未知组织';
}

function buildLeaderboardChartItems(
  type: RustLeaderboardType,
  rows: Array<RustRegionRow | RustOrganizationRow>
): RustLeaderboardChartItem[] {
  // 组织榜：饼图排除 unknown 组织
  const validRows =
    type === 'organizations'
      ? rows.filter((row) => !isUnknownName((row as RustOrganizationRow).组织))
      : rows;

  const topRows = validRows.slice(0, 10);
  const otherRows = validRows.slice(10);

  const otherValue = otherRows.reduce(
    (sum, row) => sum + getLeaderboardRowValue(type, row),
    0
  );
  // Other 的占比：直接累加 11 名之后各行的原始占比（不含 unknown）
  const otherShare = otherRows.reduce(
    (sum, row) => sum + parseSharePercent(row.占比),
    0
  );

  const chartItems = topRows.map((row, index) => ({
    key: `${type}-${index + 1}`,
    name: getLeaderboardRowName(type, row),
    value: getLeaderboardRowValue(type, row),
    share: parseSharePercent(row.占比),
  }));

  chartItems.push({
    key: `${type}-other`,
    name: 'Other',
    value: otherValue,
    share: otherShare,
  });

  return chartItems;
}

export async function getRustOverviewData(
  dataset: RustDataset = 'global'
): Promise<RustOverviewResponse> {
  const cache = await getRustDatasetCache(dataset);

  return {
    metrics: cache.metrics,
    distributions: {
      developers: cache.developers,
      projects: cache.projects,
    },
  };
}

export async function getRustLeaderboardPage(
  type: RustLeaderboardType,
  query: RustLeaderboardQuery,
  dataset: RustDataset = 'global'
) {
  const cache = await getRustDatasetCache(dataset);
  const page = Math.max(1, Number(query.page || 1));
  const pageSize = Math.max(1, Number(query.pageSize || 10));
  const keyword = normalizeText(query.q).toLowerCase();
  const regions = (query.regions || []).map((region) =>
    normalizeCountry(region)
  );

  let sourceRows: Array<RustRegionRow | RustOrganizationRow> = [];

  if (type === 'developers') {
    sourceRows = filterByRegions(cache.developers, regions, (row) => row.国家);
  } else if (type === 'projects') {
    sourceRows = filterByRegions(cache.projects, regions, (row) => row.国家);
  } else {
    sourceRows = filterByRegions(
      cache.organizations,
      regions,
      (row) => row.所属国家
    );
  }

  const filteredRows = filterByKeyword(type, sourceRows, keyword);
  const chartItems = buildLeaderboardChartItems(type, filteredRows);
  const total = filteredRows.length;
  const start = (page - 1) * pageSize;
  const end = start + pageSize;
  const items = filteredRows.slice(start, end);

  return {
    type,
    page,
    pageSize,
    total,
    items,
    chartItems,
  };
}

export function parseRegionList(value: unknown): string[] {
  if (!value) return [];
  return (
    String(value)
      .split(',')
      .map((region) => normalizeText(region))
      // 先剔除空项：normalizeCountry 会把空串归一成「未知」，
      // 若放在归一之后过滤，空项就会变成一次真实的「未知」地区筛选。
      .filter(Boolean)
      .map((region) => normalizeCountry(region))
  );
}

export function isRustLeaderboardType(
  value: unknown
): value is RustLeaderboardType {
  return normalizeLeaderboardType(value) !== null;
}
