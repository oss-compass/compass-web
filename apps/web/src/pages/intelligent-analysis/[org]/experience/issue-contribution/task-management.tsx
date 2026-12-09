import React from 'react';
import NoSsr from '@common/components/NoSsr';
import TaskManagementPage from '@modules/intelligent-analysis/DeveloperExperience/IssueContribution/TaskManagementPage';

const OrgIssueTaskManagementPage: React.FC = () => (
  <NoSsr>
    <div className="flex h-screen flex-1 bg-[#eef2fa]">
      <div className="w-full">
        <TaskManagementPage />
      </div>
    </div>
  </NoSsr>
);

export default OrgIssueTaskManagementPage;
