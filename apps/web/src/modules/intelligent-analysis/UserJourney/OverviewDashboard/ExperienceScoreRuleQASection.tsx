import React, { useId, useState } from 'react';
import { Typography } from 'antd';
import { RightOutlined } from '@ant-design/icons';
import dynamic from 'next/dynamic';

const { Title } = Typography;
const ExperienceScoreRulePanel = dynamic(
  () => import('../components/ExperienceScoreRulePanel')
);

const ExperienceScoreRuleQASection: React.FC<React.PropsWithChildren> = ({
  children,
}) => {
  const [expanded, setExpanded] = useState(false);
  const titleId = useId();

  return (
    <>
      <Title id={titleId} level={4} className="oj-section-title">
        QA
      </Title>
      <section className="section-card oj-qa-section" aria-labelledby={titleId}>
        <div
          className="oj-qa-question-row"
          onClick={() => setExpanded((v) => !v)}
          role="button"
          tabIndex={0}
          aria-expanded={expanded}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setExpanded((v) => !v);
            }
          }}
        >
          <RightOutlined
            className={`oj-qa-expand-icon${expanded ? ' is-expanded' : ''}`}
          />
          <span className="oj-qa-q-label">Q</span>
          <span className="oj-qa-question">综合体验评分如何计算？</span>
        </div>

        {expanded && (
          <div className="oj-qa-answer">
            <div className="oj-qa-a-label-row">
              <span className="oj-qa-a-label">A</span>
            </div>
            <div className="oj-qa-answer-body">
              {children ?? <ExperienceScoreRulePanel />}
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default ExperienceScoreRuleQASection;
