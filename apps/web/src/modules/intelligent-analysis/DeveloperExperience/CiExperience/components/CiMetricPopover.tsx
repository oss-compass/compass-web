import React from 'react';
import { Popover } from 'antd';
import {
  ciMetricCommonRules,
  ciMetricPeriodText,
  getCiMetricCalculation,
  getCiMetricDefinition,
} from '../metricDescriptions';

const CiMetricPopover: React.FC<{
  label: string;
  note?: string;
  weekly?: boolean;
  children: React.ReactElement;
}> = ({ label, note, weekly = false, children }) => {
  const metric = getCiMetricDefinition(label);
  if (!metric && !note) return children;

  return (
    <Popover
      title={metric?.name ?? label}
      trigger={['hover', 'focus']}
      placement="top"
      content={
        <div className="w-[min(360px,calc(100vw-48px))] space-y-2 break-words text-sm leading-6">
          {metric ? (
            <dl className="space-y-2">
              <div>
                <dt className="font-semibold text-slate-800">指标描述</dt>
                <dd className="text-slate-600">
                  {ciMetricPeriodText(metric.description, weekly)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-800">计算方式</dt>
                <dd className="whitespace-pre-line text-slate-600">
                  {ciMetricPeriodText(getCiMetricCalculation(metric), weekly)}
                </dd>
              </div>
            </dl>
          ) : null}
          {note ? <p className="text-slate-600">{note}</p> : null}
          {metric?.category ? (
            <p className="border-t border-slate-100 pt-2 text-xs leading-5 text-slate-500">
              {ciMetricPeriodText(ciMetricCommonRules.join(''), weekly)}
            </p>
          ) : null}
        </div>
      }
    >
      {children}
    </Popover>
  );
};

export default CiMetricPopover;
