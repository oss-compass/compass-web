import Document, { Head, Html, Main, NextScript } from 'next/document';
import { issueReportInitialScript } from '@modules/intelligent-analysis/DeveloperExperience/IssueContribution/reportRequest';
import { isStandaloneExperiencePath } from '@common/utils/communityExperienceRoutes';

export default class CompassDocument extends Document {
  render() {
    const { page, props } = this.props.__NEXT_DATA__;
    const { experienceType, org } = props.pageProps ?? {};
    const communityExperience = isStandaloneExperiencePath(page);

    return (
      <Html lang={communityExperience ? 'zh' : undefined}>
        <Head>
          {communityExperience && experienceType === 'issue-contribution' ? (
            <script
              dangerouslySetInnerHTML={{
                __html: issueReportInitialScript(org),
              }}
            />
          ) : null}
        </Head>
        <body>
          <Main />
          <NextScript />
        </body>
      </Html>
    );
  }
}
