import React, { useId, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Collapse,
  Form,
  Input,
  Radio,
  type InputRef,
} from 'antd';
import PainModalSection from './PainModalSection';
import { type TrackingAction, type TrackingStatus } from './model';

const RequiredFieldLabel: React.FC<{
  children: string;
  htmlFor?: string;
  id?: string;
}> = ({ children, htmlFor, id }) => {
  const Tag = htmlFor ? 'label' : 'span';
  return (
    <Tag
      id={id}
      htmlFor={htmlFor}
      className="block shrink-0 text-sm font-medium text-slate-700"
    >
      {children}
      <span className="ml-1 text-rose-600" aria-hidden="true">
        *
      </span>
    </Tag>
  );
};

export const OperatorField: React.FC<{
  inputRef: React.RefObject<InputRef>;
  value: string;
  error: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
}> = ({ inputRef, value, error, disabled, onChange, onBlur }) => {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="min-w-0 max-w-xs space-y-2">
      <RequiredFieldLabel htmlFor={id}>提交人</RequiredFieldLabel>
      <Input
        ref={inputRef}
        id={id}
        aria-label="提交人"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        required
        status={error ? 'error' : undefined}
        value={value}
        placeholder="请输入姓名"
        maxLength={20}
        autoComplete="off"
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
      {error && (
        <div id={errorId} role="alert" className="mt-1.5 text-xs text-rose-600">
          {error}
        </div>
      )}
    </div>
  );
};

type ValidityFormValues = {
  valid: boolean;
  reason?: string;
};

const ValidityDecision: React.FC<{
  valid?: boolean;
  disabled: boolean;
  labelId: string;
}> = ({ valid, disabled, labelId }) => (
  <div className="max-w-2xl">
    <div role="radiogroup" aria-labelledby={labelId} aria-required="true">
      <Form.Item
        name="valid"
        noStyle
        preserve={false}
        rules={[{ required: true }]}
      >
        <Radio.Group name={labelId} disabled={disabled}>
          <Radio value={true}>是</Radio>
          <Radio value={false}>否</Radio>
        </Radio.Group>
      </Form.Item>
    </div>
    {valid === false && (
      <Form.Item
        className="!mb-0 mt-3"
        name="reason"
        label="判断依据"
        rules={[
          { required: true, whitespace: true, message: '请填写判断依据' },
        ]}
        preserve={false}
      >
        <Input.TextArea
          aria-label="无效问题判断依据"
          rows={3}
          maxLength={500}
          showCount
          disabled={disabled}
          placeholder="请填写判为非有效问题的依据"
        />
      </Form.Item>
    )}
  </div>
);

type DecisionActions = {
  status: TrackingStatus;
  reason: string;
  saving: boolean;
  onReasonChange: (value: string) => void;
  onAction: (action: TrackingAction, reason?: string) => void;
};

const SavedValidityDecision: React.FC<
  DecisionActions & {
    labelId: string;
    operatorReady: boolean;
  }
> = ({
  status,
  reason,
  saving,
  labelId,
  operatorReady,
  onReasonChange,
  onAction,
}) => {
  const currentValid = status !== 'invalid';
  const [draft, setDraft] = useState<boolean | null>(null);
  const editing = draft !== null;
  const selected = draft ?? currentValid;
  const reasonRequired = currentValid && draft === false;
  const actionsDisabled = saving || !operatorReady;
  return (
    <div className="space-y-2">
      <div
        role="group"
        aria-labelledby={labelId}
        className="flex flex-wrap gap-x-4"
      >
        <Checkbox
          checked={selected}
          disabled={!editing || saving}
          onChange={() => setDraft(true)}
        >
          是
        </Checkbox>
        <Checkbox
          checked={!selected}
          disabled={!editing || saving}
          onChange={() => setDraft(false)}
        >
          否
        </Checkbox>
      </div>
      {editing ? (
        <div className="max-w-2xl space-y-3">
          <label className="block text-sm font-medium text-slate-700">
            {reasonRequired ? '判为非有效问题的依据' : '操作说明（选填）'}
            <Input.TextArea
              aria-label={reasonRequired ? '无效问题判断依据' : '操作说明'}
              value={reason}
              required={reasonRequired}
              showCount={reasonRequired}
              maxLength={500}
              rows={2}
              disabled={saving}
              onChange={(event) => onReasonChange(event.target.value)}
              className="mt-2"
              placeholder={
                reasonRequired ? '请填写改判依据' : '可填写调整判定的原因'
              }
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="primary"
              loading={saving}
              disabled={
                actionsDisabled ||
                selected === currentValid ||
                (reasonRequired && !reason.trim())
              }
              onClick={() =>
                onAction(selected ? 'restore_valid' : 'mark_invalid', reason)
              }
            >
              保存判定
            </Button>
            <Button
              disabled={saving}
              onClick={() => {
                setDraft(null);
                onReasonChange('');
              }}
            >
              取消调整
            </Button>
            <Button
              type="text"
              disabled={actionsDisabled}
              className="!text-slate-500"
              onClick={() => onAction('reset', reason)}
            >
              回退待确认
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="link"
          className="!px-0"
          disabled={saving}
          onClick={() => {
            onReasonChange('');
            setDraft(currentValid);
          }}
        >
          调整问题判定
        </Button>
      )}
    </div>
  );
};

const RepairForm: React.FC<{
  saving: boolean;
  error: string;
  onSubmit: (url: string) => void;
}> = ({ saving, error, onSubmit }) => (
  <PainModalSection title="提交修复">
    <Form layout="vertical" onFinish={({ url }) => onSubmit(url.trim())}>
      <Form.Item
        name="url"
        label="修复 PR 链接"
        rules={[
          { required: true, whitespace: true, message: '请输入修复 PR 链接' },
          {
            pattern:
              /^https?:\/\/[\w.-]+(?::\d+)?\/(?:[^/?#\s]+\/){2,}(?:pulls?|merge_requests)\/[1-9]\d*\/?(?:[?#]\S*)?$/i,
            message: '请输入有效的修复 PR 链接',
            transform: (value: string) => value?.trim(),
          },
        ]}
      >
        <Input
          aria-label="修复 PR 链接"
          placeholder="https://gitcode.com/org/repo/pull/123"
          disabled={saving}
          maxLength={2048}
        />
      </Form.Item>
      {error && <Alert type="error" showIcon message={error} />}
      <Button type="primary" htmlType="submit" loading={saving}>
        提交修复 PR
      </Button>
    </Form>
  </PainModalSection>
);

const PainHandlingPanel: React.FC<
  DecisionActions & {
    ready: boolean;
    operatorReady: boolean;
    onSubmitPr: (url: string) => void;
    operatorField: React.ReactNode;
    runReview: React.ReactNode;
    error: string;
  }
> = ({
  ready,
  operatorReady,
  operatorField,
  runReview,
  error,
  onSubmitPr,
  ...actions
}) => {
  const [form] = Form.useForm<ValidityFormValues>();
  const valid = Form.useWatch('valid', form);
  const validityLabelId = useId();
  if (!ready && !runReview) return null;
  const awaitingDecision = actions.status === 'pending';
  const canDecide = ready && operatorReady && !actions.saving;
  const awaitingFix = ready && actions.status === 'pending_fix';
  const review = (
    <PainModalSection
      title="问题审核"
      completed={ready && actions.status === 'confirmed'}
    >
      <Form
        form={form}
        layout="vertical"
        aria-label="问题审核表单"
        noValidate
        className="space-y-4"
        onFinish={({ valid, reason }: ValidityFormValues) => {
          if (!awaitingDecision || !canDecide) return;
          if (valid === true) actions.onAction('confirm');
          if (valid === false) actions.onAction('mark_invalid', reason);
        }}
      >
        <div className="space-y-2">
          {operatorField}
          {!operatorReady && ready && (
            <p className="text-xs text-slate-500">请先填写提交人。</p>
          )}
        </div>
        {runReview && (
          <Collapse
            ghost
            size="small"
            expandIconPosition="end"
            className="ci-optional-reviews"
            items={[
              {
                key: 'reviews',
                label: (
                  <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    判据审核
                    <span className="rounded-full bg-blue-50 px-2 text-xs font-normal leading-5 text-blue-700">
                      可选
                    </span>
                  </span>
                ),
                children: runReview,
              },
            ]}
          />
        )}
        {(ready || error) && (
          <div className="space-y-2 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <RequiredFieldLabel id={validityLabelId}>
                是否为有效问题
              </RequiredFieldLabel>
            </div>
            {ready && awaitingDecision && (
              <ValidityDecision
                valid={valid}
                disabled={!canDecide}
                labelId={validityLabelId}
              />
            )}
            {ready && !awaitingDecision && (
              <SavedValidityDecision
                key={actions.status === 'invalid' ? 'invalid' : 'valid'}
                {...actions}
                labelId={validityLabelId}
                operatorReady={operatorReady}
              />
            )}
            {!awaitingFix && error && (
              <Alert type="error" showIcon message={error} />
            )}
            {ready && awaitingDecision && (
              <Button
                type="primary"
                htmlType="submit"
                className="disabled:!cursor-not-allowed disabled:!border-slate-200 disabled:!bg-slate-100 disabled:!text-slate-500"
                autoInsertSpace={false}
                disabled={!canDecide || valid === undefined}
                loading={actions.saving}
              >
                提交
              </Button>
            )}
          </div>
        )}
      </Form>
    </PainModalSection>
  );
  if (!awaitingFix) return review;
  return (
    <>
      <RepairForm saving={actions.saving} error={error} onSubmit={onSubmitPr} />
      <details>
        <summary className="cursor-pointer text-sm text-slate-600">
          查看或调整问题审核
        </summary>
        {review}
      </details>
    </>
  );
};

export default PainHandlingPanel;
