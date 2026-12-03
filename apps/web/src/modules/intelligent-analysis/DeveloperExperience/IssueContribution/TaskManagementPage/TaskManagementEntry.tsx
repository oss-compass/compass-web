import React from 'react';
import Link from 'next/link';
import { buildIssueTaskManagementHref } from '../../routes';
import { overviewToolbarActionLinkClassName } from '@modules/intelligent-analysis/UserJourney/OverviewDashboard/OverviewRepoComparison';

const TaskManagementEntry: React.FC<{ org?: string }> = ({ org }) => {
  return (
    <Link
      href={buildIssueTaskManagementHref({ org })}
      className={overviewToolbarActionLinkClassName}
    >
      任务管理
    </Link>
  );
};
export default TaskManagementEntry;
