import React from 'react';
import NoSsr from '@common/components/NoSsr';
import RepoManagementPage from '@modules/intelligent-analysis/UserJourney/RepoManagementPage';

const OrgCommunityExperienceRepoManagement: React.FC = () => {
  return (
    <NoSsr>
      <div className="flex h-screen flex-1 bg-[#eef2fa]">
        <div className="w-full">
          <RepoManagementPage />
        </div>
      </div>
    </NoSsr>
  );
};

export default OrgCommunityExperienceRepoManagement;
