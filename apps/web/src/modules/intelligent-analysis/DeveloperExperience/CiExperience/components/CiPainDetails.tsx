import React from 'react';
import { getProblemRecommendations } from '../helpers';
import type { CiProblem } from '../types';
import CiEvidenceMarkdown from './CiEvidenceMarkdown';

const sectionClass = 'text-sm leading-relaxed text-slate-600';
const headingClass = 'font-semibold text-slate-700';

const CiPainDetails: React.FC<{ problem: CiProblem }> = ({ problem }) => {
  const { root } = problem;
  const recommendations = getProblemRecommendations(problem);

  return (
    <>
      <section aria-label="根因分析" className={sectionClass}>
        <h5 className={headingClass}>根因分析</h5>
        <p className="mt-1 whitespace-pre-wrap">
          {root?.cause || '未提供根因分析。'}
        </p>
        {root?.guess ? (
          <p className="mt-2">
            <b className={headingClass}>推测(未核)</b>：{root.guess}
          </p>
        ) : null}
      </section>

      <section aria-label="已核证据" className={`mt-3 ${sectionClass}`}>
        <h5 className={headingClass}>已核证据</h5>
        {root?.evidence?.length ? (
          <ul className="mt-1 list-disc pl-5">
            {root.evidence.map((evidence, index) => (
              <li key={index}>
                <CiEvidenceMarkdown evidence={evidence} />
              </li>
            ))}
          </ul>
        ) : (
          <p>未提供已核证据。</p>
        )}
      </section>

      <section aria-label="建议" className={`mt-3 ${sectionClass}`}>
        <h5 className={headingClass}>建议</h5>
        {recommendations.length ? (
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            {recommendations.map(({ action, executor }, index) => (
              <li key={index}>
                <span className="whitespace-pre-wrap break-words">
                  {action}
                </span>
                {executor ? (
                  <span className="ml-2 text-xs text-slate-500">
                    执行方：{executor}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <p>未提供建议。</p>
        )}
      </section>
    </>
  );
};

export default CiPainDetails;
