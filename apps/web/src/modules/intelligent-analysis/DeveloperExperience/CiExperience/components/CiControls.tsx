import React from 'react';
import type { CiRepoKey } from '../types';
import type { CiCatalogEntry, CiReportWeek } from '../api';
import LabeledReportSelect from '../../components/LabeledReportSelect';

type CiControlsProps = {
  repo: CiRepoKey;
  catalog: CiCatalogEntry[];
  onRepoChange: (repo: CiRepoKey) => void;
  day: string;
  days: string[];
  weeks?: CiReportWeek[];
  onDayChange: (day: string) => void;
};

const CiControls: React.FC<CiControlsProps> = ({
  repo,
  catalog,
  onRepoChange,
  day,
  days,
  weeks = [],
  onDayChange,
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
      label="日期"
      value={day}
      onChange={onDayChange}
      options={[
        ...[...weeks]
          .sort((a, b) => b.week_start.localeCompare(a.week_start))
          .map(({ week_start, week_end }) => ({
            value: `week:${week_start}`,
            label: `周报 ${week_start} 至 ${week_end}`,
          })),
        ...[...days]
          .sort((a, b) => b.localeCompare(a))
          .map((d) => ({ value: d, label: d })),
      ]}
      minWidth={day.startsWith('week:') ? 245 : 130}
    />
  </div>
);

export default CiControls;
