import React from 'react';
import { Alert, Button, Empty, Modal, Select, Skeleton } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { fetchIssueReportData } from '../../data';
import type { IssueOverviewRepo } from '../../types';
import IssueScoreOverview, { IssueScoreExport } from '../IssueScoreOverview';

type Props = {
  org?: string;
  name: string;
  repos: IssueOverviewRepo[];
  onClose: () => void;
};

const IssueReportIssuesModal: React.FC<Props> = ({
  org,
  name,
  repos,
  onClose,
}) => {
  const [selected, setSelected] = React.useState(
    () =>
      repos.find((repo) => (repo.reportIssueCount ?? repo.nTotal) > 0) ??
      repos[0]
  );
  const { community, period } = selected;
  const reportQuery = useQuery({
    queryKey: ['issue-overview-report-issues', org, community, period],
    queryFn: async ({ signal }) => {
      const { report } = await fetchIssueReportData(
        { org, community, period },
        signal
      );
      if (report?.community !== community || report.period !== period) {
        throw new Error('未找到对应仓库和周期的报告');
      }
      return report.data.report_context;
    },
    cacheTime: 0,
    retry: false,
  });
  const context = reportQuery.data;
  const rows = context?.issue_score_rows;
  const hasTable =
    !!rows?.length && context.stages.some((stage) => !stage.is_lens);
  return (
    <Modal
      open
      title={
        <div className="flex items-center gap-2 pr-9">
          <span className="shrink-0">{name} · 涉及 Issues</span>
          {repos.length > 1 ? (
            <Select
              aria-label="选择仓库报告"
              className="!h-8 min-w-0 max-w-md flex-1 text-sm font-normal [&_.ant-select-selection-item]:!text-slate-700 [&_.ant-select-selector]:!rounded-2xl [&_.ant-select-selector]:!border-slate-200 [&_.ant-select-selector]:!bg-slate-50 [&_.ant-select-selector]:!px-3"
              showSearch
              optionFilterProp="label"
              value={community}
              options={repos.map((repo) => ({
                value: repo.community,
                label: `${repo.community} · ${
                  repo.periodLabel || repo.period
                }（${repo.reportIssueCount ?? repo.nTotal}）`,
                repo,
              }))}
              onChange={(_, option) => {
                if (!Array.isArray(option)) setSelected(option.repo);
              }}
            />
          ) : (
            <span className="min-w-0 truncate text-sm font-normal text-slate-500">
              {community} · {selected.periodLabel || period}
            </span>
          )}
          {hasTable && (
            <IssueScoreExport
              rows={rows}
              pains={context.top_pains}
              reportContext={{ community, period }}
            />
          )}
        </div>
      }
      onCancel={onClose}
      footer={null}
      width="min(96vw, 1560px)"
      centered
      styles={{ body: { maxHeight: '80vh', overflowY: 'auto' } }}
    >
      {reportQuery.isLoading ? (
        <Skeleton active className="mt-4" />
      ) : reportQuery.isError ? (
        <Alert
          className="mt-4"
          type="error"
          message="报告加载失败，请重试"
          action={
            <Button size="small" onClick={() => reportQuery.refetch()}>
              重试
            </Button>
          }
        />
      ) : hasTable ? (
        <IssueScoreOverview
          tableOnly
          key={community}
          reportContext={{ community, period }}
          stages={context.stages}
          issueScoreRows={rows}
          pains={context.top_pains}
        />
      ) : (
        <Empty description="当前报告暂无 Issue 得分数据" />
      )}
    </Modal>
  );
};

export default IssueReportIssuesModal;
