import React from 'react';
import type { CiRepoKey } from '../types';
import type { CiCatalogEntry } from '../api';
import LabeledReportSelect, {
  type ReportSelectOption,
} from '../../components/LabeledReportSelect';

export type CiReportPeriod = 'day' | 'week';

type CiControlsProps = {
  repo: CiRepoKey;
  catalog: CiCatalogEntry[];
  onRepoChange: (repo: CiRepoKey) => void;
  period: CiReportPeriod;
  onPeriodChange: (period: CiReportPeriod) => void;
  date?: string;
  dates: ReportSelectOption[];
  onDateChange: (date: string) => void;
};

const periodOptions: { value: CiReportPeriod; label: string }[] = [
  { value: 'week', label: '周' },
  { value: 'day', label: '日' },
];

const CiControls: React.FC<CiControlsProps> = ({
  repo,
  catalog,
  onRepoChange,
  period,
  onPeriodChange,
  date,
  dates,
  onDateChange,
}) => (
  <div className="flex flex-wrap items-center gap-2">
    <LabeledReportSelect
      label="组织"
      value={catalog.find((entry) => entry.repo === repo)?.org}
      options={Array.from(new Set(catalog.map((entry) => entry.org)))
        .filter(Boolean)
        .map((org) => ({ value: org, label: org }))}
      minWidth={110}
    />
    <LabeledReportSelect
      label="仓库"
      value={repo}
      onChange={(value) => onRepoChange(value as CiRepoKey)}
      options={catalog.map((entry) => ({
        value: entry.repo,
        label: entry.name,
      }))}
      minWidth={130}
    />
    <LabeledReportSelect
      label="周期"
      value={period}
      options={periodOptions}
      onChange={(value) => {
        if (value === 'week' || value === 'day') onPeriodChange(value);
      }}
      minWidth={62}
    />
    <LabeledReportSelect
      label="日期"
      value={date}
      onChange={onDateChange}
      options={dates}
      placeholder={dates.length ? '请选择' : '暂无可用日期'}
      minWidth={period === 'week' ? 215 : 130}
    />
  </div>
);

export default CiControls;
