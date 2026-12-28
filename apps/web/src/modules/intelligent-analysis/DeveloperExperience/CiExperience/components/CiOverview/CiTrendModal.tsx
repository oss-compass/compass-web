import React from 'react';
import { Modal, Typography } from 'antd';
import { addDays, format, parseISO } from 'date-fns';
import { ScoreTrendChart } from '../../../../UserJourney/OverviewDashboard/ScoreTrendChart';
import type { CiTrendItem } from './communityMetrics';

const { Title } = Typography;

type CiTrendModalProps = {
  open: boolean;
  trend: CiTrendItem | null;
  days: string[];
  weekly: boolean;
  onClose: () => void;
};

const CiTrendModal: React.FC<CiTrendModalProps> = ({
  open,
  trend,
  days,
  weekly,
  onClose,
}) => {
  const points = days.map((day, index) => ({
    key: day,
    date: weekly
      ? `${day} ~ ${format(addDays(parseISO(day), 6), 'yyyy-MM-dd')}`
      : day,
    label: index % Math.ceil(days.length / 8) === 0 ? day.slice(5) : '',
    score: trend?.values[index] ?? null,
  }));

  return (
    <Modal
      open={open}
      title={null}
      footer={null}
      onCancel={onClose}
      width={820}
      destroyOnClose
    >
      {trend ? (
        <>
          <div className="mb-1 flex items-baseline gap-3">
            <Title level={5} style={{ margin: 0 }}>
              {trend.title}
            </Title>
            <span
              className="text-sm font-semibold"
              style={{ color: trend.color }}
            >
              最新{' '}
              {trend.last != null
                ? Number.isInteger(trend.last)
                  ? trend.last
                  : trend.last.toFixed(1)
                : '—'}
              {trend.unit}
            </span>
          </div>
          <ScoreTrendChart
            points={points}
            height={340}
            axisTitle={trend.unit === '分' ? '评分' : '仓库数'}
            tooltipLabel={trend.title}
            valueType={trend.unit === '分' ? 'score' : 'count'}
            integerScale
            fitContainerHeight
            renderTooltipHeader={(point) => <span>{point.date}</span>}
          />
        </>
      ) : null}
    </Modal>
  );
};

export default CiTrendModal;
