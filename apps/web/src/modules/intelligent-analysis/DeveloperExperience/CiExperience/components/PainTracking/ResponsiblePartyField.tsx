import React, { useId, useState } from 'react';
import { DownOutlined } from '@ant-design/icons';
import { Alert, Button, Popover, Radio } from 'antd';
import { RESPONSIBLE_PARTIES, type ResponsibleParty } from './model';

const ResponsiblePartyField: React.FC<{
  current: string;
  disabled: boolean;
  operatorReady: boolean;
  error: string;
  clearError: () => void;
  onSave: (party: ResponsibleParty) => Promise<boolean>;
}> = ({ current, disabled, operatorReady, error, clearError, onSave }) => {
  const [open, setOpen] = useState(false);
  const labelId = useId();

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="flex flex-wrap items-center gap-2 text-sm leading-6"
    >
      <span id={labelId} className="text-slate-500">
        责任方
      </span>
      <Popover
        trigger="click"
        placement="bottomLeft"
        arrow={false}
        title="选择责任方"
        open={open}
        destroyOnHidden
        onOpenChange={(next) => {
          if (!disabled) {
            if (next) clearError();
            setOpen(next);
          }
        }}
        content={
          <div className="w-40 space-y-2">
            <div role="radiogroup" aria-label="新责任方">
              <Radio.Group
                className="!flex flex-col gap-1"
                disabled={disabled}
                options={RESPONSIBLE_PARTIES.map((party) => ({
                  className: `!m-0 rounded-md px-2 py-1.5 hover:bg-slate-50 ${
                    party === current ? 'bg-blue-50' : ''
                  }`,
                  label: party,
                  value: party,
                }))}
                value={current}
                onChange={async (event) => {
                  clearError();
                  const saved = await onSave(event.target.value);
                  if (saved || !operatorReady) setOpen(false);
                }}
              />
            </div>
            {error && <Alert type="error" showIcon message={error} />}
          </div>
        }
      >
        <Button
          aria-label={`更改责任方，当前为${current}`}
          className="!inline-flex !h-8 min-w-[132px] max-w-full !items-center !justify-between !gap-3 !px-3"
          size="small"
          autoInsertSpace={false}
          disabled={disabled}
          aria-expanded={open}
        >
          <span className="truncate font-medium">{current}</span>
          <DownOutlined
            aria-hidden="true"
            className={`text-xs text-slate-500 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </Button>
      </Popover>
    </div>
  );
};

export default ResponsiblePartyField;
