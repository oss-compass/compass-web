import React from 'react';
import { useSnapshot } from 'valtio';
import classnames from 'classnames';
import { useTranslation } from 'react-i18next';
import { formState, actions } from '../state';
import { getRemainingWeight } from '../utils';
import { FormItemLabel, MetricName, MetricThresholdRanges } from '../Misc';
import SliderRange from './SliderRange';
import { countDecimalPlaces } from '@common/utils/number';

const FormMetric = () => {
  const { t } = useTranslation();
  const snapshot = useSnapshot(formState);
  const headCell =
    'bg-smoke text-steel border-r border-silver pl-3 text-left text-sm font-normal h-7';
  const bodyCell = 'px-2 border-r border-silver';

  if (snapshot.metricSet.length <= 0) return null;

  const weightValues = snapshot.metricSet.map((i) => i.weight);

  return (
    <div className="mb-6">
      <FormItemLabel>{t('lab:weight_threshold_settings.label')}</FormItemLabel>
      <div>
        <table className="w-full table-fixed">
          <thead>
            <tr className="border-silver border-b border-l border-t">
              <th className={classnames(headCell, 'w-3/12 md:w-1/4')}>
                {t('lab:weight_threshold_settings.metrics')}
              </th>
              <th className={classnames(headCell, 'w-1/2 md:w-1/4')}>
                {t('lab:weight_threshold_settings.weight_percentage')}
              </th>
              <th className={classnames(headCell, 'w-3/12 md:w-1/2')}>
                {t('lab:weight_threshold_settings.threshold')}
              </th>
            </tr>
          </thead>
          <tbody>
            {snapshot.metricSet.map((item, index) => {
              // The last item can reclaim from earlier weights; other items
              // can only use the budget left by preceding weights.
              const maxWeight =
                index === snapshot.metricSet.length - 1
                  ? 100
                  : getRemainingWeight(index, weightValues);

              return (
                <tr
                  key={item.ident}
                  className={'border-silver h-10 border-b border-l'}
                >
                  <td className={classnames(bodyCell, 'w-3/12')}>
                    <MetricName ident={item.ident} category={item.category} />
                  </td>
                  <td className={classnames(bodyCell, 'w-1/2')}>
                    <div className="flex items-center">
                      <input
                        className="w-16 border pl-1 outline-0"
                        type="number"
                        value={item.weight}
                        max={maxWeight}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          if (!Number.isFinite(value)) return;
                          if (countDecimalPlaces(value) > 2) return;
                          if (value > 100 || value < 0) return;
                          actions.adjustMetricWeightHandle(
                            Math.min(value, maxWeight),
                            index
                          );
                        }}
                      />
                      <div className="flex-1 px-6 md:hidden">
                        <SliderRange
                          value={item.weight}
                          index={index}
                          values={weightValues}
                        />
                      </div>
                    </div>
                  </td>
                  <td className={classnames(bodyCell, ' w-3/12 ')}>
                    <div className="flex items-center">
                      <input
                        className="w-16 border pl-1 outline-0"
                        type="number"
                        value={item.threshold}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          if (countDecimalPlaces(value) > 2) return;
                          if (value < 0 || value > item.defaultThreshold) {
                            return;
                          }
                          actions.adjustThresholdHandle(value, index);
                        }}
                      />
                      <span className="text-steel ml-2 text-xs">
                        <MetricThresholdRanges
                          threshold={item.defaultThreshold}
                        />
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default FormMetric;
