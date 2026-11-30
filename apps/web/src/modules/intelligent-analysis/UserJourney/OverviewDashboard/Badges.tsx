import React from 'react';
import { Tag, type TagProps } from 'antd';
import { SEVERITY_CFG, STATUS_CFG } from './constants';
import type { IssueBucket } from './types';
import { getSeverityLabel, normalizeSeverity } from './utils';

export const SeverityBadge: React.FC<{
  severity: string;
  count?: number;
  onClose?: TagProps['onClose'];
}> = ({ severity, count, onClose }) => {
  const normalizedSeverity = normalizeSeverity(severity);
  const cfg = normalizedSeverity ? SEVERITY_CFG[normalizedSeverity] : null;
  const label = cfg?.label ?? getSeverityLabel(severity);
  if (label === '--') {
    return <span className="text-slate-400">--</span>;
  }
  const colors = cfg ?? SEVERITY_CFG.P3_MINOR;
  return (
    <Tag
      className="whitespace-nowrap"
      closable={Boolean(onClose)}
      onClose={onClose}
      style={{
        marginInlineEnd: 0,
        borderRadius: 8,
        padding: '2px 8px',
        fontSize: 11,
        lineHeight: '18px',
        fontWeight: 600,
        background: colors.tagBg,
        color: colors.tagColor,
        borderColor: colors.tagBorder,
      }}
    >
      {label}
      {count == null ? null : ` · ${count}`}
    </Tag>
  );
};

export const StatusBadge: React.FC<{ status: IssueBucket }> = ({ status }) => {
  const cfg = STATUS_CFG[status];
  return (
    <Tag
      className="overview-ant-tag"
      style={{
        background: cfg.tagBg,
        color: cfg.tagColor,
        borderColor: cfg.tagBorder,
      }}
    >
      {cfg.label}
    </Tag>
  );
};
