import React from 'react';
import NoSsr from '@common/components/NoSsr';
import RepoManagementPage from '@modules/intelligent-analysis/UserJourney/RepoManagementPage';

export { getServerSideProps } from '../issue-contribution/repo-management';

const CiRepoManagementPage: React.FC = () => (
  <NoSsr>
    <div className="flex h-screen flex-1 bg-[#eef2fa]">
      <div className="w-full">
        <RepoManagementPage reportType="ci" />
      </div>
    </div>
  </NoSsr>
);

export default CiRepoManagementPage;
