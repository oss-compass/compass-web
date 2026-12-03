import Link from 'next/link';
import { overviewToolbarActionLinkClassName } from './OverviewRepoComparison';

const RepoManagementEntry = ({ href }: { href: string }) => (
  <Link href={href} className={overviewToolbarActionLinkClassName}>
    仓库管理
  </Link>
);

export default RepoManagementEntry;
