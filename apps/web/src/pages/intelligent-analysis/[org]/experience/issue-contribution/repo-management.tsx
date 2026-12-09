import React from 'react';
import NoSsr from '@common/components/NoSsr';
import RepoManagementPage from '@modules/intelligent-analysis/UserJourney/RepoManagementPage';

const OrgIssueRepoManagementPage: React.FC = () => (
  <NoSsr>
    <div className="flex h-screen flex-1 bg-[#eef2fa]">
      <div className="w-full">
        <RepoManagementPage reportType="issue" />
      </div>
    </div>
  </NoSsr>
);

export default OrgIssueRepoManagementPage;
