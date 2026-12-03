import React from 'react';
import { SearchOutlined } from '@ant-design/icons';
import { Input, Segmented, Select, Typography } from 'antd';

export const overviewToolbarActionClassName =
  'inline-flex items-center rounded-full border border-[rgba(var(--overview-slateBorder-rgb),0.8)] bg-[linear-gradient(180deg,var(--overview-white)_0%,var(--overview-slateSoft)_100%)] px-3 py-1.5 text-sm font-semibold text-[var(--overview-slateDark)] shadow-[0_2px_6px_rgba(var(--overview-text-rgb),0.06)] transition-colors hover:bg-[var(--overview-slateSoft)]';

export const overviewToolbarActionLinkClassName = `${overviewToolbarActionClassName} !text-[var(--overview-slateDark)] !no-underline focus-visible:!outline focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-[var(--overview-blue)]`;

export const overviewToolbarLabels = {
  repo: { label: '仓库', accessibleLabel: '筛选仓库', placeholder: '全部仓库' },
  team: { label: '团队', accessibleLabel: '筛选团队', placeholder: '全部团队' },
};

export const OverviewToolbarSelect = ({
  label,
  accessibleLabel = label,
  placeholder,
  options,
  value,
  onChange,
}: {
  label: string;
  accessibleLabel?: string;
  placeholder: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) => (
  <div className="flex max-w-full items-center">
    <span className="inline-flex h-8 items-center whitespace-nowrap rounded-l-2xl border border-r-0 border-[rgba(var(--overview-slateBorder-rgb),0.8)] bg-[var(--overview-slateSoft)] px-2.5 text-xs font-medium text-[var(--overview-slate)] shadow-[0_2px_6px_rgba(var(--overview-text-rgb),0.06)]">
      {label}
    </span>
    <Select
      aria-label={accessibleLabel}
      placeholder={placeholder}
      options={options}
      value={value || undefined}
      onChange={(selected) => onChange(selected ?? '')}
      showSearch
      optionFilterProp="label"
      allowClear
      style={{ height: 32 }}
      className="min-w-[140px] [&_.ant-select-arrow]:text-[var(--overview-slate)] [&_.ant-select-selection-item]:!flex [&_.ant-select-selection-item]:!items-center [&_.ant-select-selection-item]:!text-sm [&_.ant-select-selection-item]:!font-semibold [&_.ant-select-selection-item]:!text-[var(--overview-text)] [&_.ant-select-selector]:!rounded-l-none [&_.ant-select-selector]:!rounded-r-2xl [&_.ant-select-selector]:!border [&_.ant-select-selector]:!border-l-0 [&_.ant-select-selector]:!border-[rgba(var(--overview-slateBorder-rgb),0.8)] [&_.ant-select-selector]:!bg-[linear-gradient(180deg,var(--overview-white)_0%,var(--overview-slateSoft)_100%)] [&_.ant-select-selector]:!px-3 [&_.ant-select-selector]:!shadow-[0_2px_6px_rgba(var(--overview-text-rgb),0.06)]"
      popupMatchSelectWidth={false}
      popupClassName="overview-select-dropdown"
      getPopupContainer={(node) => node.parentElement ?? node}
    />
  </div>
);

export const OverviewToolbarSearch = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) => (
  <Input
    aria-label="搜索仓库或团队"
    placeholder="搜索仓库或团队"
    value={value}
    onChange={(event) => onChange(event.target.value)}
    maxLength={100}
    allowClear
    prefix={<SearchOutlined className="text-[var(--overview-slate)]" />}
    className="!h-8 !w-56 max-w-full !border-[rgba(var(--overview-slateBorder-rgb),0.8)] !bg-[linear-gradient(180deg,var(--overview-white)_0%,var(--overview-slateSoft)_100%)] !px-3 !text-sm !shadow-[0_2px_6px_rgba(var(--overview-text-rgb),0.06)] [&.ant-input-affix-wrapper]:!rounded-2xl [&_.ant-input]:!bg-transparent"
  />
);

/** 总览的仓库对比卡外观与页签统一，仓库数据和业务操作由各模块提供。 */
const OverviewRepoComparison: React.FC<{
  title?: string;
  view: 'team' | 'repo';
  onViewChange: (view: 'team' | 'repo') => void;
  filters?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}> = ({
  title = '各仓库对比',
  view,
  onViewChange,
  filters,
  actions,
  children,
}) => (
  <>
    <Typography.Title level={4} className="oj-section-title">
      {title}
    </Typography.Title>
    <div className="section-card">
      <div className="tab-bar progress-toolbar-row">
        <Segmented
          className="overview-segmented"
          value={view}
          onChange={(value) => onViewChange(value as 'team' | 'repo')}
          options={[
            { label: '责任团队', value: 'team' },
            { label: '仓库', value: 'repo' },
          ]}
        />
        <div className="team-filter flex max-w-full flex-wrap items-center gap-2">
          {filters && (
            <div
              className="overview-filter-group max-w-full flex-wrap"
              role="group"
              aria-label="搜索工具栏"
            >
              {filters}
            </div>
          )}
          {actions && (
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          )}
        </div>
      </div>
      {children}
    </div>
  </>
);
export default OverviewRepoComparison;
