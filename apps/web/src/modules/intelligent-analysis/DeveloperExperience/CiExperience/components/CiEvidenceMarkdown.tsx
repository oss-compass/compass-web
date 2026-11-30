import React from 'react';
import ReactMarkdown from 'react-markdown';
import { formatProblemEvidenceLocation } from '../helpers';
import type { CiProblemEvidence } from '../types';

const CiEvidenceMarkdown: React.FC<{ evidence: CiProblemEvidence }> = ({
  evidence,
}) => {
  const location = formatProblemEvidenceLocation(evidence);
  const text = typeof evidence === 'string' ? evidence : evidence.text;
  return (
    <div className="min-w-0 [overflow-wrap:anywhere] [&>span+p]:inline [&_a]:text-blue-600 [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_ul]:list-disc [&_ul]:pl-5">
      {location ? <span>{location}：</span> : null}
      <ReactMarkdown>{text}</ReactMarkdown>
    </div>
  );
};

export default CiEvidenceMarkdown;
